"""Sciverse Agent Tools 异步 HTTP client。"""
from __future__ import annotations

import platform
import uuid
from types import TracebackType
from typing import Any

import httpx

_CHANNEL = "python-sdk"
_PLATFORM = platform.system().lower()  # "linux" | "darwin" | "windows"
_SOURCE = f"{_PLATFORM}-{_CHANNEL}"


_PASSTHROUGH = (
    "query", "page", "page_size", "fields", "collection",
    "allow_relaxation", "freshness_boost", "impact_boost", "language_affinity", "type_boost",
)
_COLLECTIONS = ("papers", "books", "authors", "sources", "patents")
_UNIFIED_MODES = frozenset({"auto", "rrf", "meta", "agentic"})
_RESPONSE_PROFILES = frozenset({"compact", "standard"})
_UNIFIED_SEARCH_FIELDS = frozenset({
    "query", "collection", "year_from", "year_to", "page_size", "page",
    "mode", "sub_queries", "response_profile", "max_snippet_chars", "exclude_ids", "indexed_in",
    "filters", "sort", "facets", "fields", "cursor",
})
_METADATA_FIELDS = frozenset((*_PASSTHROUGH, "filters", "sort", "cursor", "facets"))
_RELATION_SORTS = frozenset({"CITATION_COUNT_DESC", "CITATION_COUNT_ASC"})
_PAPER_FILTERS = ("title_contains", "abstract_contains", "authors", "year_from", "year_to", "journals", "subjects")
# 四个软加权档位共用同一枚举值域（NONE/MILD/STRONG）。
_BOOST_FIELDS = ("freshness_boost", "impact_boost", "language_affinity", "type_boost")
_BOOST_VALUES = frozenset({"NONE", "MILD", "STRONG"})
_SORT_BY_YEAR_VALUES = frozenset({"auto", "desc", "asc", "none"})

# 上游 agentic-search（Go 服务）没有 mode 字段，未知字段会被静默丢弃，
# 所以 mode 必须在 SDK 层翻译为上游真实参数 retrieval / sub_queries。
_SEMANTIC_MODE_MAP: dict[str, dict[str, Any]] = {
    "fast": {"retrieval": "es"},
    "balanced": {"retrieval": "hybrid"},
    "quality": {"retrieval": "hybrid", "sub_queries": 3},
}


def _to_unified_search_payload(kwargs: dict[str, Any]) -> dict[str, Any]:
    """将统一检索参数（含 year_from/year_to 便捷参数）校验并映射为 POST /search 请求体。"""
    unknown = kwargs.keys() - _UNIFIED_SEARCH_FIELDS
    if unknown:
        raise ValueError(f"Unknown search parameters: {', '.join(sorted(unknown))}")
    collection = kwargs.get("collection") if kwargs.get("collection") is not None else "papers"
    if not isinstance(collection, str) or collection not in _COLLECTIONS:
        raise ValueError(f"collection must be one of {_COLLECTIONS}")

    mode = kwargs.get("mode")
    if mode is not None and (not isinstance(mode, str) or mode not in _UNIFIED_MODES):
        raise ValueError(f"mode must be one of {sorted(_UNIFIED_MODES)}, got {mode!r}")

    response_profile = kwargs.get("response_profile")
    if response_profile is not None and (
        not isinstance(response_profile, str) or response_profile not in _RESPONSE_PROFILES
    ):
        raise ValueError(
            f"response_profile must be one of {sorted(_RESPONSE_PROFILES)}, got {response_profile!r}"
        )

    max_snippet_chars = kwargs.get("max_snippet_chars")
    if max_snippet_chars is not None:
        if type(max_snippet_chars) is not int or not 100 <= max_snippet_chars <= 4000:
            raise ValueError("max_snippet_chars must be an integer between 100 and 4000")

    sub_queries = kwargs.get("sub_queries")
    if sub_queries is not None:
        if collection != "papers":
            raise ValueError("sub_queries is only supported for collection papers")
        if type(sub_queries) is not int or not 0 <= sub_queries <= 5:
            raise ValueError("sub_queries must be an integer between 0 and 5")

    for year_key in ("year_from", "year_to"):
        val = kwargs.get(year_key)
        if val is None:
            continue
        if collection != "papers":
            raise ValueError(f"{year_key} is only supported for collection papers")
        if type(val) is not int:
            raise ValueError(f"{year_key} must be an integer, got {val!r}")

    for list_key in ("exclude_ids", "indexed_in", "fields"):
        val = kwargs.get(list_key)
        if val is None:
            continue
        if not isinstance(val, list) or not all(isinstance(item, str) for item in val):
            raise ValueError(f"{list_key} must be a list of strings")
    if kwargs.get("indexed_in") and collection != "papers":
        raise ValueError("indexed_in is only supported for collection papers")

    for field, allowed_keys in (
        ("filters", {"field", "operator", "value"}),
        ("sort", {"field", "order"}),
        ("facets", {"field", "size"}),
    ):
        entries = kwargs.get(field)
        if entries is None:
            continue
        if not isinstance(entries, list):
            raise ValueError(f"{field} must be an array")
        for entry in entries:
            if not isinstance(entry, dict):
                raise ValueError(f"{field} entries must be objects")
            unknown_keys = entry.keys() - allowed_keys
            if unknown_keys:
                names = ", ".join(sorted(str(key) for key in unknown_keys))
                raise ValueError(f"Unknown {field} entry parameters: {names}")
            if field == "facets":
                size = entry.get("size", 10)
                if type(size) is not int or not 1 <= size <= 50:
                    raise ValueError("facets size must be an integer between 1 and 50")

    body: dict[str, Any] = {
        "collection": collection,
        "page_size": kwargs["page_size"] if kwargs.get("page_size") is not None else 10,
        "response_profile": response_profile if response_profile is not None else "compact",
    }
    for key in (
        "query", "page", "mode", "sub_queries", "max_snippet_chars", "exclude_ids", "indexed_in",
        "sort", "facets", "fields", "cursor",
    ):
        if kwargs.get(key) is not None:
            body[key] = kwargs[key]

    filters: list[dict[str, Any]] = [dict(f) for f in (kwargs.get("filters") or [])]
    if kwargs.get("year_from") is not None:
        filters.append({
            "field": "publication_published_year",
            "operator": "FILTER_OP_GTE",
            "value": kwargs["year_from"],
        })
    if kwargs.get("year_to") is not None:
        filters.append({
            "field": "publication_published_year",
            "operator": "FILTER_OP_LTE",
            "value": kwargs["year_to"],
        })
    if filters:
        body["filters"] = filters
    return body


def _to_backend_payload(kwargs: dict[str, Any]) -> dict[str, Any]:
    """把 search_papers 高级参数映射为 platform-console MetaSearchBody 接受的
    canonical 格式（query/filters/sort/fields/page/page_size）。"""
    collection = kwargs.get("collection", "papers")
    if not isinstance(collection, str) or collection not in _COLLECTIONS:
        raise ValueError(f"collection must be one of {_COLLECTIONS}")
    if collection != "papers":
        paper_args = [key for key in _PAPER_FILTERS if kwargs.get(key) is not None]
        if kwargs.get("sort_by_year") in ("asc", "desc"):
            paper_args.append("sort_by_year")
        if paper_args:
            raise ValueError(f"{', '.join(paper_args)} only supported for collection papers")
    out: dict[str, Any] = {}
    filters: list[dict[str, Any]] = []
    sort: list[dict[str, str]] = []

    for k in _PASSTHROUGH:
        if k in kwargs and kwargs[k] is not None:
            if k == "allow_relaxation" and type(kwargs[k]) is not bool:
                raise ValueError(f"allow_relaxation must be a boolean, got {kwargs[k]!r}")
            out[k] = kwargs[k]

    # 软加权枚举校验：枚举值不合法直接报错（在打到后端前）。
    for boost_field in _BOOST_FIELDS:
        if (boost := out.get(boost_field)) is not None:
            if not isinstance(boost, str) or boost not in _BOOST_VALUES:
                raise ValueError(
                    f"{boost_field} must be one of {sorted(_BOOST_VALUES)}, got {boost!r}"
                )

    def _filter(field: str, op: str, value: Any) -> None:
        filters.append({"field": field, "operator": op, "value": value})

    if (v := kwargs.get("title_contains")) is not None:
        _filter("title", "FILTER_OP_CONTAINS", v)
    if (v := kwargs.get("abstract_contains")) is not None:
        _filter("abstract", "FILTER_OP_CONTAINS", v)
    if (v := kwargs.get("authors")) is not None and len(v) > 0:
        _filter("author", "FILTER_OP_IN", list(v))
    if (v := kwargs.get("year_from")) is not None:
        _filter("publication_published_year", "FILTER_OP_GTE", v)
    if (v := kwargs.get("year_to")) is not None:
        _filter("publication_published_year", "FILTER_OP_LTE", v)
    if (v := kwargs.get("journals")) is not None and len(v) > 0:
        _filter("publication_venue_name_unified", "FILTER_OP_IN", list(v))
    if (v := kwargs.get("subjects")) is not None and len(v) > 0:
        _filter("subjects", "FILTER_OP_IN", list(v))
    if (v := kwargs.get("filters_advanced")) is not None:
        for item in v:
            entry = dict(item)
            entry.setdefault("operator", "FILTER_OP_EQ")
            filters.append(entry)

    # sort_by_year 默认 auto：有 query（或 sort_advanced）时不加年份排序——保 BM25
    # 相关性且软加权可用（显式排序会让 query 退化为命中过滤、boost 全失效）；
    # papers 纯结构化筛选时按年份降序（后端默认序是 unique_id，实质乱序）。
    sort_by_year = kwargs.get("sort_by_year") or "auto"
    if sort_by_year not in _SORT_BY_YEAR_VALUES:
        raise ValueError(
            f"sort_by_year must be one of {sorted(_SORT_BY_YEAR_VALUES)}, got {sort_by_year!r}"
        )
    if sort_by_year == "auto":
        sort_by_year = "none" if (collection != "papers" or out.get("query") or kwargs.get("sort_advanced")) else "desc"
    if sort_by_year != "none":
        sort.append({
            "field": "publication_published_year",
            "order": "SORT_ORDER_DESC" if sort_by_year == "desc" else "SORT_ORDER_ASC",
        })

    if (sa := kwargs.get("sort_advanced")) is not None:
        for item in sa:
            if item and item.get("field"):
                sort.append({"field": item["field"], "order": item.get("order", "SORT_ORDER_DESC")})

    if filters:
        out["filters"] = filters
    if sort:
        out["sort"] = sort
    return out


class AgentToolsClient:
    """封装 Sciverse 三个对外检索接口的 Bearer-authenticated 异步 client。

    用法：
        async with AgentToolsClient(base_url=..., token=...) as c:
            r = await c.semantic_search(query="...")

    token / base_url 都可省略 —— 省略时按以下顺序 fallback：
        1. 显式参数
        2. 环境变量 SCIVERSE_API_TOKEN / SCIVERSE_BASE_URL
        3. ~/.sciverse/credentials.json（由 `sciverse auth login` 写入）
        4. base_url 默认值 https://api.sciverse.space；token 找不到则抛 ValueError
    """

    def __init__(
        self,
        *,
        base_url: str | None = None,
        token: str | None = None,
        timeout: float = 30.0,
    ) -> None:
        from sciverse.credentials import resolve_endpoint, resolve_token
        resolved_token = resolve_token(token)
        if not resolved_token:
            raise ValueError(
                "未找到 Sciverse API Token。请显式传 token、或设 SCIVERSE_API_TOKEN 环境变量、"
                "或运行 `sciverse auth login` 保存凭据到 ~/.sciverse/credentials.json。"
            )
        self._base_url = resolve_endpoint(base_url).rstrip("/")
        self._token = resolved_token
        self._client = httpx.AsyncClient(
            base_url=self._base_url,
            timeout=timeout,
            headers={"Authorization": f"Bearer {resolved_token}"},
            event_hooks={"request": [self._inject_request_id]},
        )

    @staticmethod
    async def _inject_request_id(request: httpx.Request) -> None:
        request.headers["X-Request-Id"] = str(uuid.uuid4())
        request.headers["X-Sciverse-Source"] = _SOURCE

    async def __aenter__(self) -> "AgentToolsClient":
        return self

    async def __aexit__(self, exc_type: type[BaseException] | None, exc: BaseException | None, tb: TracebackType | None) -> None:
        await self.aclose()

    async def aclose(self) -> None:
        await self._client.aclose()

    async def search(self, **kwargs: Any) -> dict[str, Any]:
        """POST /search：统一学术检索默认首选入口（双引擎智能路由 + 去重 + 回退）。

        支持 papers（默认）/ books / patents / authors / sources；
        默认注入 page_size=10 与 response_profile="compact" 节省上下文 Token；
        支持便捷参数 year_from / year_to（仅 papers，自动转为年份过滤并可透传语义通道）
        与 exclude_ids（多轮去重）。
        """
        body = _to_unified_search_payload(kwargs)
        resp = await self._client.post("/search", json=body)
        resp.raise_for_status()
        return resp.json()

    async def search_metadata(self, **kwargs: Any) -> dict[str, Any]:
        """POST /meta-search：canonical 多实体检索，默认 papers，不注入排序。

        接受 query、collection、filters、sort、fields、page、page_size、cursor、
        facets 及三个 boost 参数；字段能力以对应 collection 的 catalog 为准。
        分页默认值由服务端决定；filters / sort 原样传递，不补操作符或排序方向。
        """
        unknown = kwargs.keys() - _METADATA_FIELDS
        if unknown:
            raise ValueError(f"Unknown search_metadata parameters: {', '.join(sorted(unknown))}")
        body = {key: value for key, value in kwargs.items() if value is not None}
        body.setdefault("collection", "papers")
        if body["collection"] not in _COLLECTIONS:
            raise ValueError(f"collection must be one of {_COLLECTIONS}")
        if "allow_relaxation" in body and type(body["allow_relaxation"]) is not bool:
            raise ValueError(f"allow_relaxation must be a boolean, got {body['allow_relaxation']!r}")
        for field in _BOOST_FIELDS:
            if field in body and (not isinstance(body[field], str) or body[field] not in _BOOST_VALUES):
                raise ValueError(f"{field} must be one of {sorted(_BOOST_VALUES)}")
        for field, allowed_keys in (
            ("filters", {"field", "operator", "value"}),
            ("sort", {"field", "order"}),
            ("facets", {"field", "size"}),
        ):
            if field not in body:
                continue
            entries = body[field]
            if not isinstance(entries, list):
                raise ValueError(f"{field} must be an array")
            for entry in entries:
                if not isinstance(entry, dict):
                    raise ValueError(f"{field} entries must be objects")
                unknown_keys = entry.keys() - allowed_keys
                if unknown_keys:
                    names = ", ".join(sorted(str(key) for key in unknown_keys))
                    raise ValueError(f"Unknown {field} entry parameters: {names}")
                if field == "facets":
                    size = entry.get("size", 10)
                    if type(size) is not int or not 1 <= size <= 50:
                        raise ValueError("facets size must be an integer between 1 and 50")
        resp = await self._client.post("/meta-search", json=body)
        resp.raise_for_status()
        return resp.json()

    async def search_papers(self, **kwargs: Any) -> dict[str, Any]:
        """对应 POST /meta-search。

        参数会被转换为后端 canonical 格式。Agent 友好参数：
        - query, page, page_size, fields  （透传）
        - title_contains, abstract_contains  → filter CONTAINS
        - authors  → filter author IN
        - year_from, year_to  → filter publication_published_year GTE/LTE
        - journals  → filter publication_venue_name_unified IN
        - subjects  → filter subjects IN
        - filters_advanced  → 直接拼到 filters 列表
        - sort_by_year  → 按年份排序（auto/desc/asc/none，默认 auto）。auto = 有 query
          时不排序（保 BM25 相关性与软加权）、papers 纯结构化筛选时年份降序。
          非 papers 不自动按年份排序，且不接受论文便捷筛选及显式 asc/desc。
          勿用 query+desc 求「相关且新」——那会退化为命中过滤，应改用 freshness_boost。
        - freshness_boost  → 模糊搜索新鲜度加权（NONE/MILD/STRONG，默认 NONE）。
          仅 query 非空时生效；传排序时被忽略（硬排优先）。
          MILD: 近 10 年加权，适合日常查文献；STRONG: 近 3 年，适合跟踪研究方向。
        - impact_boost  → 模糊搜索影响力加权（NONE/MILD/STRONG，默认 NONE）。
          高被引文献在保留相关性的前提下上浮；有界、零被引中性。
        - language_affinity  → 模糊搜索语言亲和加权（NONE/MILD/STRONG，默认 NONE）。
          非 query 语言的结果降序（不排除）；目标语言由服务端从 query 文本判定；
          语言未知的文献中性不降权。要硬排除某语言用 filters_advanced 的 language 字段。
        三个 boost 可叠加（均为乘法因子）；任一生效时为浅翻页（无 next_cursor）。
        """
        body = _to_backend_payload(kwargs)
        resp = await self._client.post("/meta-search", json=body)
        resp.raise_for_status()
        return resp.json()

    async def list_paper_relations(
        self,
        *,
        unique_id: str,
        relation: str,
        page: int = 1,
        page_size: int = 25,
        sort: str | None = None,
        id_types: list[str] | None = None,
    ) -> dict[str, Any]:
        """对应 POST /meta-paper-relations。分页查某论文的引用关系列表。

        relation：CITATIONS（被引：谁引用了我）/ REFERENCES（参考文献：我引用了谁）/
        RELATED_WORKS（相关工作）。CITATIONS 与 REFERENCES 方向相反。
        sort：可选 CITATION_COUNT_DESC / CITATION_COUNT_ASC。
        id_types：可选 id_type 白名单过滤，如 ["sciverse"]。
        unique_id 来自 search_papers / semantic_search（勿传 doc_id）。
        """
        body: dict[str, Any] = {
            "unique_id": unique_id,
            "relation": relation,
            "page": page,
            "page_size": page_size,
        }
        if sort is not None:
            if not isinstance(sort, str) or sort not in _RELATION_SORTS:
                raise ValueError(f"sort must be one of {sorted(_RELATION_SORTS)}, got {sort!r}")
            body["sort"] = sort
        if id_types is not None:
            if not isinstance(id_types, list) or not all(isinstance(item, str) for item in id_types):
                raise ValueError("id_types must be a list of strings")
            body["id_types"] = list(id_types)
        resp = await self._client.post("/meta-paper-relations", json=body)
        resp.raise_for_status()
        return resp.json()

    async def semantic_search(self, *, query: str, **kwargs: Any) -> dict[str, Any]:
        """对应 POST /agentic-search。

        mode（fast/balanced/quality）在 SDK 层翻译为上游参数：
        fast → retrieval=es；balanced → retrieval=hybrid；
        quality → retrieval=hybrid + sub_queries=3。
        显式传入的 retrieval / sub_queries 优先于 mode 映射。
        """
        body = {"query": query, **{k: v for k, v in kwargs.items() if v is not None}}
        mode = body.pop("mode", None)
        if "expand_neighbors" in body and type(body["expand_neighbors"]) is not bool:
            raise ValueError(f"expand_neighbors must be a boolean, got {body['expand_neighbors']!r}")
        if "max_chunks_per_paper" in body and (
            type(body["max_chunks_per_paper"]) is not int or body["max_chunks_per_paper"] < 0
        ):
            raise ValueError(
                f"max_chunks_per_paper must be a non-negative integer, got {body['max_chunks_per_paper']!r}"
            )
        if mode is not None:
            if mode not in _SEMANTIC_MODE_MAP:
                raise ValueError(
                    f"mode must be one of {sorted(_SEMANTIC_MODE_MAP)}, got {mode!r}"
                )
            body = {**_SEMANTIC_MODE_MAP[mode], **body}
        resp = await self._client.post("/agentic-search", json=body)
        resp.raise_for_status()
        return resp.json()

    async def list_catalog(
        self,
        *,
        include_sample_values: bool = False,
        include_field_stats: bool = False,
        collection: str | None = None,
    ) -> dict[str, Any]:
        """对应 GET /meta-catalog。

        返回字段 catalog：每个字段的名称 / 类型 / filterable / sortable / default_returned /
        描述 / 适用 FilterOperator，外加 enum-like 字段的样本值（include_sample_values=True 时）。
        collection 指定实体集合（papers 默认 / books / authors / sources / patents），各 collection 字段集不同。
        Agent 第一次接触 Sciverse 或碰到字段不确定时建议先调一次再构造 search_papers。
        """
        params: dict[str, str] = {"include_sample_values": str(include_sample_values).lower()}
        if include_field_stats:
            params["include_field_stats"] = "true"
        if collection:
            params["collection"] = collection
        resp = await self._client.get("/meta-catalog", params=params)
        resp.raise_for_status()
        return resp.json()

    async def read_content(self, *, doc_id: str, collection: str = "papers", offset: int = 0, limit: int = 4096) -> dict[str, Any]:
        """对应 GET /content，支持 papers（默认）、books 和 patents。"""
        if collection not in ("papers", "books", "patents"):
            raise ValueError("collection must be papers, books, or patents")
        params = {"doc_id": doc_id, "collection": collection, "offset": offset, "limit": limit}
        resp = await self._client.get("/content", params=params)
        resp.raise_for_status()
        return resp.json()

    async def get_resource(self, *, file_name: str) -> tuple[bytes, str]:
        """对应 GET /resource。

        取文献附属图片字节流。触发场景：read_content 返回的 Markdown 中含
        `![alt](file_name)` 图片占位时，调本接口拿图片 binary。

        返回 (bytes, mime_type)。mime_type 来自响应头 content-type，如
        "image/png" / "image/jpeg" / "application/octet-stream"。
        """
        resp = await self._client.get(
            "/resource",
            params={"file_name": file_name},
            headers={"accept": "image/*"},
        )
        resp.raise_for_status()
        mime = (resp.headers.get("content-type") or "application/octet-stream").split(";")[0].strip()
        return resp.content, mime
