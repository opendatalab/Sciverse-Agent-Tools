# Workflows

## General Research Search (Recommended Default)

1. Run `search` with the user's question, keywords, DOI, or exact title (plus optional `year_from` / `year_to` or `sub_queries` for complex questions). Never put author names into `query` — use `filters` on `author` (`match`) instead.
2. Inspect returned `items` (`compact` profile by default): each carries `title`, `authors`, cleaned `snippet`, `has_fulltext`, `doi`/`unique_id`, `doc_id`, plus `offset` and `page_no` on semantic hits.
3. For follow-up rounds, pass previously seen identifiers in `exclude_ids` to fetch fresh papers without overlap.
4. For papers with `has_fulltext: true`, call `read_content(doc_id, offset=max(0, hit.offset - 800), limit=4096)` when `offset` is present (so you expand around the matched evidence instead of reading only the introduction at `offset=0`), or call `list_paper_relations(unique_id, ...)` to inspect citations/references.

## High-Recall Literature Discovery (Multi-Hop)

Use this pattern when the user asks for a comprehensive set of papers matching multiple research criteria (literature survey, method landscape, or multi-constraint discovery):

1. Decompose the request into orthogonal queries and run `search(mode="rrf", page_size=20, sub_queries=3)` (with `year_from`/`year_to` or exact `publication_published_date` filters in `YYYY-MM-DD` when a date cutoff is required).
2. Run 1–2 follow-up `search` turns with reformulated terms and `exclude_ids=[...seen DOIs/unique_ids...]` to broaden coverage without duplicates.
3. Pick 2–3 highest-relevance seed papers and run `list_paper_relations(unique_id, relation="CITATIONS", sort="CITATION_COUNT_DESC")` and `relation="REFERENCES"` to snowball key follow-up and foundational works missed by lexical/vector recall. If `CITATIONS` returns `0` for a preprint entry, check the published venue record or fall back to `search_metadata` with `references_unique_id` (`FILTER_OP_CONTAINS`).
4. Verify candidate details in full text via `read_content(doc_id, offset=max(0, hit.offset - 800), limit=4096)` before ranking and citing.

## Natural-Language Research Question (Raw Chunks)

1. Run `semantic_search` with the user's question.
2. Select the most relevant chunks by score and title fit.
3. Run `read_content` for promising `doc_id` and `offset` pairs.
4. Answer with citations containing `doc_id` and title.

## Structured Literature Search

1. If fields or enum values are uncertain, run `list_catalog`.
2. Build a `search_metadata` request with structured criteria.
3. Return a concise table or bullets with titles, years, venues, authors, and
   `doc_id`.
4. If the user asks for evidence from full text, continue with
   `semantic_search` or `read_content`.

## DOI Or Exact Identifier Lookup

1. Use `list_catalog` if the exact identifier field is uncertain.
2. Use `search_metadata` with `filters`.
3. Return the matched paper metadata and note if no exact match is found.

## Hybrid Search (Scoped Semantic Search)

Use this when the user asks for a concept within a constrained corpus, such as a
specific author, journal, year range, or topic.

Preferred path — one call, server-side scoping:

1. Run `semantic_search` with `filters` (author, publication year/date, venue,
   topics, citation counts, language, ...). Constraints are applied at recall
   time inside both retrieval engines, not by post-filtering results.
2. Use `read_content` for final evidence.

Note the soft semantics: chunks missing that metadata are NOT excluded (e.g. a
chunk without year information still passes a year filter). Treat `filters` as
a broad constraint, not a hard guarantee — say so when precision matters.

Hard scope — when the constraint must be a hard guarantee, or needs meta-only
fields that `semantic_search.filters` does not support (fwci, citation-graph
queries, complex `search_metadata` hit-sets):

1. Run `search_metadata` to establish the candidate corpus. Project
   `fields: ["doc_id", "title"]`; only papers with full text carry a `doc_id`,
   so the scope naturally narrows to fulltext-available candidates.
2. Run `semantic_search` with `filters: {"doc_id": [...]}`. This is a HARD
   constraint applied at recall time: hits never leave the candidate set, and
   an explicitly empty list returns empty hits (never falls back to global
   search). Up to 1000 deduped ids per request — beyond that the server
   returns 400 `SCOPE_TOO_LARGE`; narrow the meta criteria instead of paging
   endlessly (each `search_metadata` page also spends rate-limit budget).
3. Use `read_content` for final evidence.

Do not intersect global `semantic_search` results with candidate `doc_id`
client-side — that loses recall to global top-k truncation. `filters.doc_id`
replaces that pattern.

## Book / Author / Journal Entity Profiles

`search_metadata` and `list_catalog` accept `collection`: `papers` (default), `books`, `authors`,
`sources` (journals), `patents`. Use this to discover or profile entities, and to enrich paper results.

Discovery (find entities directly):

1. `list_catalog '{"collection":"authors"}'` (or `sources`) to learn the fields.
2. `search_metadata` with `collection` + `filters` + `sort`, e.g. top
   authors by `summary_stats.h_index` sorted by `cited_by_count`, or open-access core
   journals by `is_oa` / `is_core` / `topics.field.display_name`.

Enrichment (paper result → entity profile), two steps:

1. From a `search_metadata` / `semantic_search` result, take an author's `orcid` or the
   venue's `publication_venue_issn`.
2. `search_metadata '{"collection":"authors","filters":[{"field":"orcid", ...}]}'`
   (or `collection":"sources"` filtered by `issn`) to fetch the full entity profile
   (h-index, affiliations, topics / OA status, impact).

## Figures And Tables

1. Use `semantic_search` or `search_metadata` to find the paper.
2. Use `read_content` to locate Markdown image placeholders.
3. Use `get_resource` with the exact `file_name`.
4. Cite the originating `doc_id` and title when describing the visual.

## Patent Evidence

1. Inspect `list_catalog(collection="patents")`.
2. Use `search_metadata(collection="patents", query=...)`; read entity metadata
   from `results`, not semantic `hits`. Do not require the paper-only
   `is_content_accessible` flag on patents.
3. If a returned patent has a readable `doc_id`, use
   `read_content(collection="patents", doc_id=..., offset=0, limit=4096)`.
4. Keep `collection="patents"` when paging with `next_offset`.
   `semantic_search` remains paper-only; use it separately for related papers.
