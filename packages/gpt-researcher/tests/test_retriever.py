"""Offline regression tests: mock HTTP only, not the requests module."""

from unittest.mock import Mock

import pytest
import requests

from gpt_researcher_sciverse import SciverseSearch

EXPECTED_FIELDS = [
    "unique_id",
    "doc_id",
    "doi",
    "title",
    "abstract",
    "access_oa_url",
]


@pytest.fixture(autouse=True)
def environment(monkeypatch):
    monkeypatch.setenv("SCIVERSE_API_TOKEN", "test-token")
    monkeypatch.delenv("SCIVERSE_MODE", raising=False)
    monkeypatch.delenv("SCIVERSE_BASE_URL", raising=False)


@pytest.fixture
def http(monkeypatch):
    post = Mock()
    monkeypatch.setattr(requests, "post", post)
    return post


def response(data=None, error=None):
    result = Mock()
    result.json.return_value = data
    result.json.side_effect = error
    return result


def item(**kwargs):
    return {
        "unique_id": "paper:sha_a",
        "doc_id": "sha_a",
        "title": "Paper",
        "chunk": "Relevant passage",
        **kwargs,
    }


def test_second_positional_argument_is_domains(http):
    http.return_value = response({"items": []})
    assert SciverseSearch("q", ["example.org"]).search() == []
    assert http.call_count == 1


def test_invalid_json_returns_empty(http):
    http.return_value = response(error=ValueError("Invalid JSON"))
    assert SciverseSearch("q").search() == []


@pytest.mark.parametrize(
    "bad_item",
    [
        None,
        "bad",
        {"doc_id": [], "chunk": "x", "doi": []},
        {"doc_id": "x", "chunk": {"bad": "text"}, "doi": "10.1/x"},
    ],
)
def test_malformed_item_does_not_discard_valid_item(http, bad_item):
    http.return_value = response({"items": [bad_item, item(doi="10.1/a")]})
    results = SciverseSearch("q").search()
    assert http.call_count == 1
    assert len(results) == 1
    assert results[0]["href"] == "https://doi.org/10.1/a"


def test_maps_passage_and_abstract_in_single_request(http):
    http.return_value = response(
        {
            "items": [
                item(
                    abstract="Abstract text",
                    doi="10.1/a",
                    access_oa_url=["https://example.org/p.pdf"],
                    source="https://example.org/fallback",
                )
            ]
        }
    )
    results = SciverseSearch("q").search(5)
    assert http.call_count == 1
    assert http.call_args.args[0] == "https://api.sciverse.space/search"
    assert results == [
        {
            "title": "Paper",
            "href": "https://example.org/p.pdf",
            "url": "https://example.org/p.pdf",
            "body": "Relevant passage",
            "raw_content": (
                "Title: Paper\n\nAbstract: Abstract text\n\nPassage from full text: Relevant passage"
            ),
        }
    ]


def test_metadata_only_item_uses_abstract_and_doi(http):
    http.return_value = response(
        {
            "items": [
                {
                    "unique_id": "paper:10.1000/xyz",
                    "title": "Meta Paper",
                    "abstract": "Metadata abstract only",
                    "doi": "10.1000/xyz",
                }
            ]
        }
    )
    results = SciverseSearch("q", mode="quality").search(5)
    assert http.call_count == 1
    assert results == [
        {
            "title": "Meta Paper",
            "href": "https://doi.org/10.1000/xyz",
            "url": "https://doi.org/10.1000/xyz",
            "body": "Metadata abstract only",
            "raw_content": "Title: Meta Paper\n\nAbstract: Metadata abstract only",
        }
    ]


def test_source_url_fallback_and_missing_url_skip(http):
    http.return_value = response(
        {
            "items": [
                item(),
                item(doc_id=None, source="https://example.org/a"),
            ]
        }
    )
    assert [r["href"] for r in SciverseSearch("q").search()] == ["https://example.org/a"]
    assert http.call_count == 1


@pytest.mark.parametrize(
    "mode,params",
    [
        ("fast", {"mode": "agentic", "retrieval": "es"}),
        ("balanced", {"mode": "agentic", "retrieval": "hybrid"}),
        ("quality", {"mode": "rrf", "retrieval": "hybrid", "sub_queries": 3}),
    ],
)
def test_modes_and_attribution(http, mode, params):
    http.return_value = response({"items": []})
    SciverseSearch("q", mode=mode).search(5)
    assert http.call_count == 1
    call = http.call_args
    assert call.args[0] == "https://api.sciverse.space/search"
    assert call.kwargs["json"] == {
        "query": "q",
        "page_size": 5,
        "response_profile": "standard",
        "fields": EXPECTED_FIELDS,
        **params,
    }
    assert call.kwargs["headers"]["Authorization"] == "Bearer test-token"
    assert call.kwargs["headers"]["X-Sciverse-Source"] == "oss_gptresearcher"
    assert call.kwargs["timeout"] > 0


@pytest.mark.parametrize("data", [None, [], {"items": None}, {"items": 42}])
def test_bad_search_envelope(http, data):
    http.return_value = response(data)
    assert SciverseSearch("q").search() == []


@pytest.mark.parametrize(
    "error", [requests.Timeout(), requests.HTTPError(), requests.ConnectionError()]
)
def test_http_errors(http, error):
    http.side_effect = error
    assert SciverseSearch("q").search() == []


@pytest.mark.parametrize(
    "oa,doi",
    [
        (42, "10.1/a"),
        ([None, "https://example.org/p"], None),
        ("javascript:bad", "10.1/a"),
        ("javascript:bad", "https://doi.org/10.1/a"),
    ],
)
def test_malformed_links_do_not_escape(http, oa, doi):
    http.return_value = response(
        {
            "items": [
                item(access_oa_url="javascript:alert(1)", doi="bad doi with space"),
                item(access_oa_url=oa, doi=doi),
            ]
        }
    )
    result = SciverseSearch("q").search()
    assert len(result) == 1
    assert result[0]["href"].startswith("https://")


def test_invalid_explicit_mode_is_value_error():
    with pytest.raises(ValueError):
        SciverseSearch("q", mode="invalid")


def test_environment_mode_and_explicit_override(http, monkeypatch):
    http.return_value = response({"items": []})
    monkeypatch.setenv("SCIVERSE_MODE", "quality")
    SciverseSearch("q").search()
    assert http.call_args.kwargs["json"]["mode"] == "rrf"
    assert http.call_args.kwargs["json"]["sub_queries"] == 3
    SciverseSearch("q", mode="fast").search()
    assert http.call_args.kwargs["json"]["mode"] == "agentic"
    assert http.call_args.kwargs["json"]["retrieval"] == "es"
    monkeypatch.setenv("SCIVERSE_MODE", "invalid")
    SciverseSearch("q").search()
    assert http.call_args.kwargs["json"]["mode"] == "agentic"
    assert http.call_args.kwargs["json"]["retrieval"] == "hybrid"


@pytest.mark.parametrize("token", [None, "", "   "])
def test_missing_or_empty_token(token, monkeypatch):
    if token is None:
        monkeypatch.delenv("SCIVERSE_API_TOKEN")
    else:
        monkeypatch.setenv("SCIVERSE_API_TOKEN", token)
    with pytest.raises(ValueError, match="SCIVERSE_API_TOKEN"):
        SciverseSearch("q")


@pytest.mark.parametrize("limit", [0, -1])
def test_nonpositive_limit_does_not_query(http, limit):
    assert SciverseSearch("q").search(limit) == []
    http.assert_not_called()


@pytest.mark.parametrize("query", ["", "   "])
def test_blank_query_does_not_query(http, query):
    assert SciverseSearch(query).search() == []
    http.assert_not_called()


def test_caps_page_size_and_truncates_results(http):
    http.return_value = response(
        {"items": [item(doi="10.1/a"), item(doi="10.1/b"), item(doi="10.1/c")]}
    )
    results = SciverseSearch("q").search(200)
    assert http.call_count == 1
    assert http.call_args.kwargs["json"]["page_size"] == 100
    assert len(results) == 3

    limited = SciverseSearch("q").search(2)
    assert len(limited) == 2
