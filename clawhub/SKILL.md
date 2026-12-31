---
name: sciverse-academic-retrieval
slug: academic-retrieval
version: 1.7.0
description: Sciverse academic retrieval: unified smart search across papers, books, authors, sources and patents, structured metadata search, semantic chunk retrieval for RAG, citation/reference pagination, and character-range content reading (offsets in Unicode code points). For agent workflows that need citation-grade scientific literature.
license: Apache-2.0
homepage: https://sciverse.space
---

# academic-retrieval

Sciverse academic retrieval: unified smart search across papers, books, authors, sources and patents, structured metadata search, semantic chunk retrieval for RAG, citation/reference pagination, and character-range content reading (offsets in Unicode code points). For agent workflows that need citation-grade scientific literature.

## When to use

Trigger this skill when the user's request involves any of:

- Locating academic papers by structured criteria (authors, year, journal, subjects)
- Grounding answers in paper excerpts (RAG / citations)
- Expanding the original text around a known doc_id (more text before/after a chunk)

## Authentication

This skill requires the `SCIVERSE_API_TOKEN` environment variable
(obtain from https://sciverse.space). Optionally set `SCIVERSE_BASE_URL`
to override the default API base URL.

## Tools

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

**Invoke**: `node scripts/search.mjs '<JSON args>'`

### search_metadata

For general search, prefer the unified "search" tool; use search_metadata for complex multi-field filters, custom sorting, facets, or cursor deep pagination. Search metadata in one collection: papers, books, patents, authors or sources. Use list_catalog to discover authorized fields before choosing filters, sort and fields. Never put author names in query (query does not search the author field — leave query empty or topic-only and filter author with FILTER_OP_MATCH); for venue abbreviations (e.g. ACL, NeurIPS), use publication_venue_name_unified with FILTER_OP_MATCH_PHRASE rather than FILTER_OP_EQ or inspect canonical names via list_catalog. Supports keywords, allow_relaxation, cursor pagination and facets; no implicit field sorting. Returns results, total_count, next_cursor and recall with collection-specific fields. Use read_content for paper/book/patent text and semantic_search for paper semantic retrieval. Author/source IDs cannot be used to read content.

**Invoke**: `node scripts/search_metadata.mjs '<JSON args>'`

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

**Invoke**: `node scripts/semantic_search.mjs '<JSON args>'`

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

**Invoke**: `node scripts/list_catalog.mjs '<JSON args>'`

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

**Invoke**: `node scripts/list_paper_relations.mjs '<JSON args>'`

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

**Invoke**: `node scripts/read_content.mjs '<JSON args>'`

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

**Invoke**: `node scripts/get_resource.mjs '<JSON args>'`

## Bootstrap: learn the schema first

If you're unsure which fields exist or what values an enum takes
(e.g. `metadata_type`, `language`, `access_oa_status`), call
`list_catalog` once at the start. Sample values are returned for
low-cardinality fields. Use it instead of guessing field names —
guessing wastes turns.

```
list_catalog(include_sample_values=true)
    └─▶ fields[].name + sample_values  →  precise filter construction
```

`search_metadata` uses canonical `filters` / `sort`; no convenience parameters.
`semantic_search` remains paper-only. `read_content` supports papers/books/patents
(default papers), offset=0 and limit=4096. Pass patents explicitly for patent text.
`get_resource` primarily fetches paper images; ZIP downloads are not supported.
MCP: set SCIVERSE_ENABLE_LEGACY_TOOLS=true and restart to restore the legacy tool list.

## Recipes

**Unified search (recommended default):**

```
search(query="How do solid-state electrolytes stabilize interfaces?", year_from=2023, page_size=10)
    └─▶ compact items with cleaned snippet, has_fulltext, offset/page_no, doi/unique_id, doc_id
    └─▶ verify passage: read_content(doc_id, offset=max(0, hit.offset - 800), limit=4096)
    └─▶ follow-up turn: search(..., exclude_ids=[...seen DOIs...])
```

**High-recall literature discovery (multi-hop + criteria reranking):**

```
# Decompose the request into atomic verifiable criteria first, then recall broadly:
search(query="...", mode="rrf", sub_queries=3, page_size=20, max_snippet_chars=1800)
    └─▶ follow-up turn with exclude_ids=[...seen DOIs...], max_snippet_chars=1800
    └─▶ citation snowballing: list_paper_relations(unique_id, relation="CITATIONS", sort="CITATION_COUNT_DESC")
    └─▶ fulltext verification: read_content(doc_id, offset=max(0, hit.offset - 800), limit=4096)
    └─▶ screen & rank pooled candidates by atomic criteria fit (NOT citation_count) with grounded excerpts
```

**Intent routing & output discipline:**

- **Known-item / specific paper** (explicit paper, model, dataset, or exact author+method): return **only** the verified originating paper(s) (typically 1–2, max 3); exclude derivative or citing works.
- **Structured metadata set** (author, venue, year/date cutoff, OA/field, citation graph): enforce hard constraints via `filters` / `list_paper_relations` and verify every returned paper against them.
- **Full-text experimental needle** (specific value, biological target/assay, ablation detail): use `max_snippet_chars=1800` + `read_content(doc_id, offset=max(0, hit.offset - 800), limit=4096)` to confirm in full text.
- **Broad multi-criteria survey**: recall broadly (`mode="rrf"`, `sub_queries=3`, `exclude_ids`, citation snowballing), score candidates against each atomic criterion using retrieved snippets/abstracts, rank by criteria fit (do not sort/prune by `citation_count` unless seminal works are requested), and attach grounded excerpts.

**Filter by author or venue (avoid common pitfalls):**

```
# Never put author names in query (query does not search author):
search(query="", filters=[{field: "author", operator: "match", value: "Geoffrey Hinton"}])
# Avoid exact EQ on venue abbreviations (ACL / NeurIPS / NAACL) — use match_phrase or check list_catalog:
search(query="diffusion models", filters=[{field: "publication_venue_name_unified", operator: "match_phrase", value: "Neural Information Processing Systems"}])
```

**RAG flow (raw chunk retrieval):**

```
semantic_search(query=...) → hits[i].doc_id, hits[i].offset
    └─▶ read_content(doc_id, offset)
```

**Lookup by DOI:**

```
search_metadata(filters=[{field: "doi", operator: "FILTER_OP_EQ", value: "10.1038/..."}])
```

**OA + year filter:**

```
search_metadata(
    filters=[{field: "publication_published_year", operator: "FILTER_OP_GTE", value: 2024}, {field: "access_is_oa", operator: "FILTER_OP_EQ", value: true}]
)
```

**Scoped semantic search (constrained corpus):**

```
semantic_search(
    query="...",
    filters={"author": ["Hinton"],
             "publication_published_year": {"gte": 2020},
             "primary_topic_field": "Computer Science",
             "access_is_oa": "true"}
)   # applied at recall time, server-side; AND across fields
```

Production defaults to strict hard filtering (chunks missing that metadata are excluded; pass `include_missing: true` inside `filters` to relax).
For meta-only constraints (fwci, citation graph, complex hit-sets), scope by `doc_id` — a HARD recall-time scope unaffected by `include_missing`:

```
search_metadata(..., fields=["doc_id","title"]) → collect doc_id
semantic_search(query=..., filters={"doc_id": [...]})
    # hits never leave the set; empty list → empty hits (never global);
    # up to 1000 deduped ids (400 SCOPE_TOO_LARGE beyond)
```

**Bias fuzzy search ranking (soft boosts — stackable):**

Four multiplicative boosts (`freshness_boost` / `impact_boost` /
`language_affinity` / `type_boost`, each NONE/MILD/STRONG) reorder fuzzy-search
results while keeping relevance. `type_boost` defaults to `MILD` on papers
(pass `NONE` for pure BM25 or `cursor` deep pagination). Only effective when `query` is
non-empty; ignored when any sort is set; shallow paging while active.
No implicit year sort is added. Explicit sort disables soft boosts.

```
search_metadata(query="large language model", freshness_boost="STRONG")
    # recent first: STRONG=3-year decay, MILD=10-year
search_metadata(query="protein folding", impact_boost="MILD")
    # highly-cited float up (bounded; zero-citation stays neutral)
search_metadata(query="深度学习", language_affinity="MILD")
    # demote (never exclude) results not in the query's language;
    # unknown-language papers stay neutral; hard-exclude via
    # filters=[{"field":"language","operator":"FILTER_OP_EQ","value":"zh"}]
```

**Search authors or journals (collection):**

Set `collection` to `authors`, `sources`, or `patents` (default `papers`) to search
those entities. Each has its own fields — call
list_catalog(collection="authors") first; use filters +
sort with the selected collection fields.

```
search_metadata(collection="authors",
    filters=[{field: "summary_stats.h_index", operator: "FILTER_OP_GTE", value: 50}],
    sort=[{field: "cited_by_count", order: "SORT_ORDER_DESC"}])
```

**Fetch a paper figure / image:**

When read_content Markdown contains `![alt](file_name)`, call
`get_resource` with the file_name to fetch image binary.

```
read_content(doc_id, offset) → markdown ![Figure 3](dt=xxx/p/f3.png)
    └─▶ get_resource(file_name="dt=xxx/p/f3.png")
```

**Reading fulltext (check first):**

Check `has_fulltext` on `search` compact hits or `is_content_accessible` on `search_metadata`
hits before calling `read_content(doc_id, ...)`. When a hit provides a passage `offset`, pass
`offset=max(0, hit.offset - 800)` (e.g. `limit=4096`) to expand surrounding context instead of
defaulting to `offset=0` (introduction).

**Filtering & citation guardrails:**

- Never put author names in `query` (use `filters` on `author` with `FILTER_OP_MATCH`), and never use `FILTER_OP_MATCH` on `title` (search titles via `search(query=...)`).
- For semantic search with filters, `search` passes through `publication_published_year`, `publication_published_date` (`YYYY-MM-DD`, `EQ/GT/GTE/LT/LTE`), `citation_count`, `publication_venue_type`, `metadata_type`, `type`, `indexed_in`, `doi`, `language`, exact `publication_venue_name_unified`, `primary_topic.field.display_name`, and `access_is_oa` with authoritative hydration verification.
- If `search` returns `route.low_confidence: true` (or `semantic_search` returns `low_confidence: true`), reformulate the query or relax overly restrictive filters.
- If `list_paper_relations(relation="CITATIONS")` returns 0 (preprint missing graph edges) or >10,000 citations, check the published venue record or query `search_metadata` with `references_unique_id` + `FILTER_OP_CONTAINS`.

## Exit codes

- `0` — success; stdout is the JSON response
- `1` — HTTP 4xx/5xx; stderr contains status code and response body
- `2` — argument error (missing token, malformed JSON, required field absent)
