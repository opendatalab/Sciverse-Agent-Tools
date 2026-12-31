---
name: sciverse
description: Use when the user needs academic paper retrieval — unified search across scientific papers, books, patents, authors and sources, finding paper chunks for RAG-style citations, paginating citations/references, or expanding original text around a known doc_id offset. Provides seven Sciverse tools (search, search_metadata, semantic_search, list_catalog, list_paper_relations, read_content, get_resource) via the sciverse-mcp-server MCP server.
---

# Sciverse — Academic Paper Retrieval

Retrieval skill for the Sciverse open platform. Exposes seven tools
for working with scientific literature: unified smart search (default),
field introspection, structured metadata search across papers, books, authors,
sources and patents, semantic chunk retrieval for RAG, citation / reference
pagination, character-range content reading, and figure / table image fetching.

## When to use

Trigger this skill when the user's request involves any of:

- Locating academic papers by structured criteria (authors, year, journal, subjects)
- Grounding an answer in paper excerpts (RAG / citations)
- Expanding the original text around a known doc_id (more text before/after a chunk)

Do NOT use this skill for general web search, news, or non-scientific content —
the supported collections are papers, books, authors, sources, and patents.

## Prerequisites

This skill is a thin wrapper around the `sciverse-mcp-server` MCP server.
Before invoking any tool, ensure the server is reachable:

1. Obtain an API token from https://sciverse.space and export it
   (or run `sciverse auth login`, which saves it to
   `~/.sciverse/credentials.json`):

   ```bash
   export SCIVERSE_API_TOKEN=sv-...
   ```

2. Install the MCP server:

   ```bash
   npm install -g sciverse-mcp-server
   ```

   When installed as a Claude Code plugin, the bundle already ships
   `.mcp.json`, so the server starts with the plugin and step 2 is
   optional — only the token has to be provided.

   Or add it to your project `.mcp.json`:

   ```json
   {
     "mcpServers": {
       "sciverse": {
         "command": "npx",
         "args": ["-y", "sciverse-mcp-server"]
       }
     }
   }
   ```

Optional: set `SCIVERSE_BASE_URL` to override the default API base URL
(for dev / self-hosted gateways; must remain on `*.sciverse.space`).

Portable fallback: run `node scripts/search.mjs '<JSON args>'` from this skill directory.
The bundled scripts require SCIVERSE_API_TOKEN and Node.js 18 or newer.

## Tools

All seven tools are exposed by the MCP server. Claude Code will surface
them automatically when this skill is active.

### search

Recommended default entry point for Sciverse academic search. Automatically routes
keywords, DOIs, arXiv IDs, exact paper titles, citation strings, boolean expressions,
and natural-language research questions between structured metadata retrieval and
semantic chunk retrieval with cross-version deduplication and safe timeout/zero-hit/
low-confidence fallback (unrecovered low-confidence semantic responses emit
route.low_confidence=true).
For collection="papers", valid filters on publication_published_year,
publication_published_date (YYYY-MM-DD), citation_count, publication_venue_type,
metadata_type, type (EQ/CONTAINS/IN), indexed_in (EQ/CONTAINS/IN), doi (EQ/IN),
language (EQ/IN), exact publication_venue_name_unified (EQ/IN),
primary_topic.field.display_name (26 disciplines, EQ/IN), and access_is_oa (EQ/IN)
pass through losslessly to semantic retrieval with authoritative hydration verification.
Supports papers (default), books, patents, authors, and sources, returning
a token-efficient compact profile (10 results) by default with multi-hop anchors
(authors, publication_published_year, publication_published_date when present,
citation_count, unique_id, doc_id, has_fulltext, offset, page_no) so you can expand
surrounding text via read_content(doc_id, offset=max(0, offset - 800)).
Do not put author names in query (query does not search the author field — use filters
on author with operator "match" and keep query empty or topic-only), and never filter
title with FILTER_OP_MATCH (search titles via query). For broad literature discovery,
combine mode="rrf" (optionally sub_queries=3), exclude_ids across turns, and
list_paper_relations for citation snowballing (if CITATIONS returns 0 for a preprint
entry, check the published version or query search_metadata with references_unique_id
FILTER_OP_CONTAINS).
Use search_metadata only for complex multi-field filtering or cursor deep pagination,
or pass mode="agentic" when passage chunks are strictly required.

### search_metadata

For general search, prefer the unified "search" tool; use search_metadata for complex multi-field filters, custom sorting, facets, or cursor deep pagination. Search metadata in one collection: papers, books, patents, authors or sources. Use list_catalog to discover authorized fields before choosing filters, sort and fields. Never put author names in query (query does not search the author field — leave query empty or topic-only and filter author with FILTER_OP_MATCH); for venue abbreviations (e.g. ACL, NeurIPS), use publication_venue_name_unified with FILTER_OP_MATCH_PHRASE rather than FILTER_OP_EQ or inspect canonical names via list_catalog. Supports keywords, allow_relaxation, cursor pagination and facets; no implicit field sorting. Returns results, total_count, next_cursor and recall with collection-specific fields. Use read_content for paper/book/patent text and semantic_search for paper semantic retrieval. Author/source IDs cannot be used to read content.

### semantic_search

For general search, prefer the unified "search" tool; use semantic_search when you
explicitly need raw passage-level chunks from papers.
Natural-language semantic search returning relevant paper chunks for
RAG-style answering.
Use when: "How does Transformer attention work?", "What are recent
methods for protein structure prediction?".
Not for: precise field filtering (use search_metadata) or fetching full
original text (use read_content).
Returns: list of chunks; each entry has chunk_id, doc_id, abstract,
chunk, score, title, offset.
Typical chain: semantic_search → pick chunk → read_content(doc_id,
offset).

### list_catalog

Returns the schema catalog for search_metadata: every field name, type,
whether it's filterable / sortable, default-return status, human
description, and applicable FilterOperators.
Use when: "Which field do I filter by DOI?", "What values can
access_oa_status take?", "What's the right enum for metadata_type?".
Not for: actually searching papers (use search_metadata / semantic_search).
Typical pattern: call once when first encountering Sciverse or facing
an ambiguous field need, then construct precise search_metadata filters
from the returned schema.
Pass include_sample_values=true to also fetch top-20 values for
enum-like fields (OpenSearch terms aggregation, 24h cached).

### list_paper_relations

Paginate the full relation list of a paper. citations/references/related_works
are unbounded arrays (up to 340k entries for a single paper) and are NOT
projectable in search_metadata, so this endpoint is the only way to read them.
Use when: "What does paper X cite?" (relation=REFERENCES), "Which papers cite
paper X?" (relation=CITATIONS), "Works related to paper X" (relation=RELATED_WORKS).
Note: CITATIONS (incoming: who cites me) and REFERENCES (outgoing: who I cite)
are opposite directions.
Typical chain: get unique_id from search / search_metadata / semantic_search, then paginate
here by relation.
Two limits (CITATIONS only; REFERENCES/RELATED_WORKS max out at 11833/20 in practice):
more than 10000 relations returns 429; page*page_size above 10000 returns 400.
In both cases switch to search_metadata with filters on
references_unique_id — it supports deep paging and arbitrary sorting.
total_count counts in-corpus matches only, so it can differ from the paper's own
citation_count by about 1%.

### read_content

Read a range of a paper, book, or patent’s original text addressed in Unicode code
points (offset/limit count characters like Python len(), not bytes).
Typically used with a doc_id and offset returned by search, semantic_search, or
search_metadata to expand context around a matched passage. When a search or
semantic_search hit provides an offset, pass offset = max(0, hit.offset - 800)
(with e.g. limit=4096) to read both before and after the matched snippet rather than
defaulting to offset=0 (introduction).
Returns: text fragment, bytes_returned (UTF-8 byte length of text, for
reference only), text_length, next_offset (code-point offset of the next fragment —
page with it, never with bytes_returned), more (boolean).
Server behaviour: limit above 524288 is silently clamped; omitting
offset returns the whole document ignoring limit — the SDKs / MCP
server send offset=0 and limit=4096 by default, so pass offset
explicitly when calling the HTTP API directly.

### get_resource

Returns the binary bytes of a paper figure / table image referenced
inside read_content's Markdown via `![alt](file_name)` placeholders.
Use when the user asks to see / display / describe a figure and
read_content output contains an image reference.
Input file_name comes from the Markdown URL part (relative path,
no `\\` or `..`).
Returns: raw image stream + image/* Content-Type. The SDK / MCP
server wraps the bytes as base64 + mimeType so Claude (multimodal)
can read the image directly.

## Bootstrap: learn the schema first

If you don't yet know which fields exist or what values they take
(e.g. "is `oa_status` a field?", "what does `metadata_type` accept?"),
call `list_catalog` once at the start of the conversation. The result
includes every field name, type, filterability, default-return status,
and — for enum-like fields — sample values. Cache the catalog in your
working memory; subsequent `search_metadata` filters become precise
instead of guessed.

```
list_catalog(include_sample_values=true)
    └─▶ fields[].name + sample_values  →  pick the right filter field
```

`search_metadata` uses canonical `filters` / `sort`; no convenience parameters.
`semantic_search` remains paper-only. `read_content` supports papers/books/patents
(default papers), offset=0 and limit=4096. Pass patents explicitly for patent text.
`get_resource` primarily fetches paper images; ZIP downloads are not supported.
MCP: set SCIVERSE_ENABLE_LEGACY_TOOLS=true and restart to restore the legacy tool list.

## Recipes

**0. Unified search (recommended default — handles keywords, DOIs, exact titles, and natural-language questions):**

```
search(query="How do solid-state electrolytes stabilize lithium metal interfaces?", year_from=2023, page_size=10)
    └─▶ compact items with cleaned snippet, has_fulltext, offset/page_no, doi/unique_id, doc_id
    └─▶ verify passage in context: read_content(doc_id, offset=max(0, hit.offset - 800), limit=4096)
    └─▶ follow-up turn: pass exclude_ids=[...seen DOIs...] to avoid duplicates
```

**0b. Broad / high-recall literature discovery (multi-hop + criteria reranking):**

```
# Decompose the request into atomic verifiable criteria first, then recall broadly:
search(query="...", mode="rrf", sub_queries=3, page_size=20, max_snippet_chars=1800)
    └─▶ follow-up reformulated search(..., exclude_ids=[...seen DOIs...], max_snippet_chars=1800)
    └─▶ snowball from top seeds: list_paper_relations(unique_id, relation="CITATIONS", sort="CITATION_COUNT_DESC")
    └─▶ expand matched evidence: read_content(doc_id, offset=max(0, hit.offset - 800), limit=4096)
    └─▶ screen & rank pooled candidates by atomic criteria fit (NOT citation_count) with grounded excerpts
```

**0c. Filter by author or venue (avoid common pitfalls):**

```
# NEVER put author names into query (query does not search the author field):
search(query="", filters=[{field: "author", operator: "match", value: "Geoffrey Hinton"}])
# Avoid exact EQ on venue abbreviations (ACL / NeurIPS / NAACL) — use match_phrase or check list_catalog:
search(query="diffusion models", filters=[{field: "publication_venue_name_unified", operator: "match_phrase", value: "Neural Information Processing Systems"}])
```

**0d. Match retrieval & output size to query intent:**

- **Known-item / specific paper** (user names a specific paper, model, dataset, or exact author+method): return **only** the verified originating paper(s) (typically 1–2, max 3); exclude derivative or citing works.
- **Structured metadata set** (author, venue, year/date cutoff, OA/field, citation graph): enforce constraints via `filters` / `list_paper_relations` and verify every hard constraint before presenting.
- **Full-text experimental needle** (specific value, biological target/assay, ablation detail): use `max_snippet_chars=1800` + `read_content(doc_id, offset=max(0, hit.offset - 800), limit=4096)` to verify in full text.
- **Broad multi-criteria survey**: recall broadly (`mode="rrf"`, `sub_queries=3`, `exclude_ids`, citation snowballing), then score candidates against each atomic criterion and rank by criteria fit (avoid sorting by `citation_count` unless seminal papers are requested).

**1. Natural-language RAG (when raw chunks are strictly required):**

```
semantic_search(query="How does Transformer attention work?", top_k=5)
    └─▶ for each hit: read_content(doc_id, offset, limit=8192)
    └─▶ cite doc_id + title in the answer
```

**2. Look up a paper by DOI / doc_id:**

```
search_metadata(filters=[
    {field: "doi", operator: "FILTER_OP_EQ", value: "10.1038/..."}
])
```

**3. Find OA papers in a year range:**

```
search_metadata(
    filters=[
        {field: "publication_published_year", operator: "FILTER_OP_GTE", value: 2024},
        {field: "access_is_oa", operator: "FILTER_OP_EQ", value: true},
        {field: "access_oa_status", operator: "FILTER_OP_IN",
         value: ["gold", "green", "hybrid"]}
    ]
)
```

**4. Filter by language / metadata_type (enum fields):**

```
# First check the enum: list_catalog(include_sample_values=true)
# Then filter precisely:
search_metadata(
    query="transformer",
    filters=[
        {field: "language", operator: "FILTER_OP_EQ", value: "en"},
        {field: "metadata_type", operator: "FILTER_OP_EQ", value: "paper"}
    ]
)
```

**5. Scoped semantic search (constrained corpus):**

```
semantic_search(
    query="attention",
    filters={"author": ["Hinton"],
             "publication_published_year": {"gte": 2020},
             "primary_topic_field": "Computer Science",
             "access_is_oa": "true"}
)
    # filters apply at recall time (server-side), AND across fields;
    # production defaults to strict hard filtering (pass include_missing: true to relax)
```

For meta-only constraints (fwci, citation graph, complex hit-sets),
scope by doc_id — a HARD recall-time scope unaffected by include_missing:

```
search_metadata(..., fields=["doc_id","title"])
    └─▶ collect hits[].doc_id (only fulltext papers carry one)
semantic_search(query="attention", filters={"doc_id": [...]})
    # hits never leave the set; empty list → empty hits (never global);
    # up to 1000 deduped ids (400 SCOPE_TOO_LARGE beyond)
```

**6. Bias fuzzy search ranking (soft boosts — stackable):**

Four multiplicative boosts (`freshness_boost` / `impact_boost` /
`language_affinity` / `type_boost`) reorder fuzzy-search results while keeping
relevance. `type_boost` defaults to `MILD` on papers (pass `NONE` for pure BM25
or cursor deep pagination). Only effective when `query` is non-empty; ignored
when any sort is set; shallow paging while active (no `next_cursor`).
No implicit year sort is added. Explicit sort disables soft boosts.

```
search_metadata(query="large language model", freshness_boost="STRONG")
    # recent first: STRONG=3-year decay, MILD=10-year
search_metadata(query="protein folding", impact_boost="MILD")
    # highly-cited float up (bounded; zero-citation stays neutral)
search_metadata(query="深度学习", language_affinity="MILD")
    # demote (never exclude) results not in the query's language;
    # target detected from query text (kana→ja/hangul→ko/Han→zh/Latin→en);
    # unknown-language papers stay neutral. Hard-exclude instead:
    # filters=[{"field":"language","operator":"FILTER_OP_EQ","value":"zh"}]
search_metadata(query="...", freshness_boost="MILD", impact_boost="MILD",
              language_affinity="MILD")   # stack: relevant+recent+cited+same-lang
```

**7. Show a figure / image from the paper:**

When `read_content` Markdown contains `![alt](file_name)` placeholders
and the user wants to see the figure (e.g. "show me Figure 3"),
fetch the binary with `get_resource`. The MCP server wraps the bytes
as a base64 image content block so Claude can read it directly.

```
read_content(doc_id, offset) → markdown with ![Figure 3](dt=xxx/p_yyy/f3.png)
    └─▶ get_resource(file_name="dt=xxx/p_yyy/f3.png")
    └─▶ Claude sees the image inline
```

**8. Search authors or journals (collection):**

Set `collection` to `authors`, `sources`, or `patents` (default `papers`) to search
those entities instead of papers. Each collection has its own fields —
call `list_catalog(collection="authors")` first. Use `filters` +
`sort` with the selected collection fields.

```
# Top authors by h-index, sorted by citations
search_metadata(
    collection="authors",
    filters=[{field: "summary_stats.h_index", operator: "FILTER_OP_GTE", value: 50}],
    sort=[{field: "cited_by_count", order: "SORT_ORDER_DESC"}]
)
# Enrich a paper result: take an author orcid / venue issn, then look up the entity
search_metadata(collection="authors", filters=[{field: "orcid", operator: "FILTER_OP_EQ", value: "https://orcid.org/..."}])
```

## Notes for Claude

- **Always cite** `doc_id` and `title` when surfacing paper-based facts, and attach
  grounded abstract/passage excerpts rather than summarizing from memory.
- **Match output discipline to intent**: for known-item lookups (explicit paper/model/
  dataset/author), return only the verified originating 1–2 papers (max 3) without
  derivative/citing dilution. For broad multi-criteria surveys, pass
  `max_snippet_chars=1800` on `search` to avoid 600-char snippet truncation, score
  candidates against each atomic criterion, and rank by criteria fit rather than
  `citation_count` (unless the user asks for seminal/most-cited works).
- **Prefer `search` by default**: it automatically routes keywords, DOIs, exact
  titles, citation strings, and natural-language questions (even with `year_from`/`year_to`),
  and returns a compact token-saving view (`has_fulltext`, cleaned `snippet`).
  Fall back to `search_metadata` for complex multi-field filters/facets/cursor paging,
  or `semantic_search` when raw `filters.doc_id`-scoped chunks are strictly needed.
- **Never put author names in `query`**: `query` does not search `author`.
  Keep `query` empty (or topic-only) and filter via `author` + `FILTER_OP_MATCH` (`match`).
- **Never filter `title` with `FILTER_OP_MATCH` / `FILTER_OP_MATCH_PHRASE`**:
  `title` rejects fuzzy match operators (HTTP 400); search titles directly via `search(query=...)`.
- **Avoid `FILTER_OP_EQ` on venue abbreviations** (e.g. `ACL`, `NAACL`, `NeurIPS`):
  use `publication_venue_name_unified` with `FILTER_OP_MATCH_PHRASE` or check canonical
  names with `list_catalog` first. In `collection="papers"`, `search` passes through
  `publication_published_year`, `publication_published_date` (`YYYY-MM-DD`), `citation_count`,
  `publication_venue_type`, `metadata_type`, `type`, `indexed_in`, `doi`, `language`,
  exact `publication_venue_name_unified`, `primary_topic.field.display_name`, and
  `access_is_oa` to semantic search with authoritative hydration verification.
- **Low-confidence signal**: if `search` returns `route.low_confidence: true` (or
  `semantic_search` returns `low_confidence: true` / empty hits after low-score rejection),
  broaden or reformulate the query or relax overly restrictive filters.
- **Zero-citation preprint fallback**: if `list_paper_relations(relation="CITATIONS")`
  returns 0 (some older arXiv entries lack graph edges) or hits the 10,000 cap, check the
  published venue record or use `search_metadata` with `references_unique_id` + `FILTER_OP_CONTAINS`.
- **When stuck on a field name**: call `list_catalog` instead of guessing.
  Field name typos return 400 with a clear message, but waste a turn.
- **Before reading a paper's fulltext**: check `has_fulltext` (on `search` compact hits) or
  `is_content_accessible` (on `search_metadata` hits) — `true` means `read_content(doc_id, ...)`
  will work; `false` means no fulltext or no permission.
- **When a snippet or chunk looks promising but truncated**: pass
  `read_content(doc_id, offset=max(0, hit.offset - 800), limit=4096)` when `offset` is
  present (rather than starting at `offset=0` in the introduction). `read_content` returns
  `more: true` when more text is available; offset/limit are Unicode code points (not bytes) —
  page with `next_offset`.
- **Pagination & chunk caps**: `semantic_search` `top_k` allows up to 100 and
  enables paper-level deduplication by default (`FINAL_PAPER_CAP=1`, folding secondary
  passages into `extra_chunks`; override with `max_chunks_per_paper` or `expand_neighbors=true`).
  `search_metadata` returns max 50 per page; use `page` (or `cursor` with `type_boost="NONE"`).
