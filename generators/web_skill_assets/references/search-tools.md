# Search Tools

Use `search` as the recommended default entry point; use `list_catalog` and `search_metadata` for catalog discovery and complex structured filtering.

## search (Recommended Default)

Unified smart academic search across `papers` (default), `books`, `patents`, `authors`, and `sources`. Automatically routes keywords, DOIs, arXiv IDs, exact paper titles, citation strings, Boolean expressions, and natural-language research questions between structured metadata retrieval and semantic chunk retrieval with cross-version deduplication and safe fallback.

```bash
node scripts/search.mjs '{
  "query": "How do solid-state electrolytes stabilize lithium metal interfaces?",
  "year_from": 2023,
  "page_size": 10
}'
```

Key arguments:

- `query`: Keywords, natural-language question, exact paper title, DOI, arXiv ID, citation string, or Boolean expression.
- `collection`: `papers` (default), `books`, `patents`, `authors`, or `sources`.
- `year_from` / `year_to`: Inclusive publication year bounds (papers only); translated to `publication_published_year` filters and passed through losslessly to semantic retrieval. For day-level cutoffs (e.g. `< 2025-06-01`), pass `publication_published_date` (`YYYY-MM-DD`, `EQ/GT/GTE/LT/LTE`) in `filters` — also passed through losslessly to semantic retrieval.
- `mode`: `auto` (default), `rrf` (dual-engine fusion), `meta`, or `agentic`.
- `sub_queries`: Optional LLM query-rewriting fan-out (`0`–`5`, papers only; e.g. `3` for complex natural-language research questions). The server automatically extends the semantic timeout budget when enabled.
- `response_profile`: `compact` (default — strips JATS/XML tags, deduplicates authors up to 5 with `authors_count`, preserves multi-hop anchors including `publication_published_year`, `publication_published_date` when present, `citation_count`, `unique_id`, `doc_id`, `offset`/`page_no`, `has_fulltext`, and generates `snippet`/`snippet_source`) or `standard`.
- `max_snippet_chars`: Maximum characters per `snippet` in `compact` mode (`100`–`4000`, default `600`). Keep the default for quick lookups; pass `1500`–`1800` for deep literature surveys, full-text needle finding, or multi-criteria screening so key method/result statements are preserved for downstream verification.
- `exclude_ids`: List of seen DOIs, `unique_id`s, or `doc_id`s to skip in multi-turn follow-up searches.
- `filters` / `sort` / `facets` / `fields` / `cursor` / `indexed_in`: Optional structured controls (`filters[].operator` accepts shorthands such as `gte`/`eq`/`lt`/`match`/`match_phrase`; `sort[].order` accepts `desc`/`asc`). In `papers`, semantic retrieval natively accepts `publication_published_year`, `publication_published_date`, `citation_count`, `publication_venue_type`, `metadata_type`, `type` (`EQ`/`CONTAINS`/`IN`), `indexed_in` (`EQ`/`CONTAINS`/`IN`), `doi` (`EQ`/`IN`), `language` (`EQ`/`IN`), exact `publication_venue_name_unified` (`EQ`/`IN`), `primary_topic.field.display_name` (`EQ`/`IN`, 26 disciplines), and `access_is_oa` (`EQ`/`IN`) with authoritative hydration verification. If `route.low_confidence` is `true`, reformulate the query or relax filters.

### Filtering & Citation Pitfalls

- **Author queries**: `query` searches title/abstract/venue/keywords, **not** the `author` field. Putting an author name into `query` causes severe false negatives. Leave `query` empty (or topic-only) and pass `{"field": "author", "operator": "FILTER_OP_MATCH", "value": "Geoffrey Hinton"}` in `filters`.
- **Title filters**: `title` does **not** support `FILTER_OP_MATCH` or `FILTER_OP_MATCH_PHRASE` (returns HTTP 400). Search paper titles directly via `search(query="<paper title>")`.
- **Venue abbreviations & journal families**: `publication_venue_name_unified` stores canonical full names, so exact `FILTER_OP_EQ` on abbreviations like `ACL`, `NAACL`, `NeurIPS`, or `SPLASH` often returns 0 hits. Use `FILTER_OP_MATCH_PHRASE` (e.g. `{"field": "publication_venue_name_unified", "operator": "FILTER_OP_MATCH_PHRASE", "value": "Neural Information Processing Systems"}`) or inspect canonical names with `list_catalog` first. For journal families or conference portfolios (e.g. "Nature portfolio", conference + Findings), inspect sister venues rather than stopping at a single title.
- **Zero-citation preprint fallback**: Some older arXiv preprint entries lack edges in `list_paper_relations`. If `CITATIONS` returns `total_count: 0` for a known landmark paper, check for its published venue version, run `search_metadata` with `references_unique_id` (`FILTER_OP_CONTAINS`), or search papers discussing the method name.

## list_catalog

Use when field names, filterability, sortability, operators, or enum-like values
are unclear.

```bash
node scripts/list_catalog.mjs '{"include_sample_values":true}'
# authors / sources collections have their own fields:
node scripts/list_catalog.mjs '{"collection":"authors","include_sample_values":true}'
```

Typical uses:

- Find the right field for DOI, OA status, language, metadata type, venue, or
  subject filtering.
- Inspect available `FilterOperators`.
- Avoid guessing field names before `search_metadata`.
- Pass `collection` (`papers` / `books` / `authors` / `sources` / `patents`) to inspect a specific entity's schema.

## search_metadata

Use when the user gives structured criteria such as title keywords, authors,
years, journals, subjects, DOI, OA status, or metadata fields.

```bash
node scripts/search_metadata.mjs '{
  "query": "transformer",
  "filters": [
    {"field":"author","operator":"FILTER_OP_MATCH","value":"Hinton"},
    {"field":"publication_published_year","operator":"FILTER_OP_GTE","value":2020}
  ],
  "page_size": 10
}'
```

Common arguments:

- `collection`: `papers` (default), `books`, `authors`, `sources`, or `patents`.
  Call `list_catalog` for the selected collection before building filters.
- `query`: BM25-style keyword query over title/abstract/venue/keywords. Plain keywords
  match loosely (any word, ranked by relevance). Boolean syntax is supported: UPPERCASE
  `AND` / `OR` / `NOT`, `( )` grouping, `"quoted phrases"` (precedence NOT > AND > OR;
  adjacent words are implicitly AND). In boolean mode every term is required and nothing
  is relaxed — put only search terms in `query`, never labels or instructions. Lowercase
  `and`/`or` are ordinary words; quote `"OR"` for the literal. Max 64 terms.
- `filters`: explicit `[{field, operator, value}]` using `FILTER_OP_*` operators.
- No implicit year sorting. For newest papers first, explicitly use
  `sort: [{"field":"publication_published_year","order":"SORT_ORDER_DESC"}]`.
  Explicit sorting disables relevance boosts; use `freshness_boost` for relevant
  and recent papers instead.
- `sort`: `[{field, order}]` — sort by any sortable field (e.g. authors by
  `cited_by_count`, sources by `works_count`). `order` is `SORT_ORDER_DESC` / `SORT_ORDER_ASC`.
- `freshness_boost` / `impact_boost` / `language_affinity` / `type_boost`: soft ranking boosts
  (`NONE`/`MILD`/`STRONG`, stackable multiplicative factors). Freshness biases toward
  recent papers (MILD=10-year decay, STRONG=3-year); impact floats highly-cited papers
  (bounded, zero-citation neutral, enhanced with FWCI/percentile); language affinity demotes (never excludes) results
  not in the query's language — target language detected from the query text,
  unknown-language papers stay neutral; `type_boost` defaults to `MILD` on papers to demote
  retractions/paratext/errata (pass `NONE` for pure BM25 or `cursor` deep pagination).
  To hard-exclude a language use `filters` on `language` instead. All four: only effective when `query` is
  non-empty; ignored when any sort is set; shallow paging while active (no `next_cursor`).
- `allow_relaxation`: request-level boolean toggle (default `true`). Pass `false` to disable
  automatic CJK relaxation and enforce strict keyword matching.
- `page`, `page_size`: pagination; `page_size` is capped at 50.

## list_paper_relations

Paginate a paper's full citations / references / related works. These are unbounded
arrays (up to 340k entries) and are **not projectable** in `search_metadata`, so this
endpoint is the only way to read them.

**Limits (CITATIONS only)**: over 10000 relations returns 429; `page * page_size`
above 10000 returns 400. In both cases switch to reverse lookup via `search_metadata`:

```bash
node scripts/search_metadata.mjs '{
  "filters": [
    {"field": "references_unique_id", "operator": "FILTER_OP_CONTAINS", "value": "paper:10.1109/cvpr.2016.90"}
  ],
  "sort": [{"field": "citation_count", "order": "SORT_ORDER_DESC"}],
  "page_size": 50
}'
```

`total_count` counts in-corpus matches only, so it can differ from the paper's own
`citation_count` by about 1%.

```bash
node scripts/list_paper_relations.mjs '{
  "unique_id": "paper:10.1038/...",
  "relation": "CITATIONS",
  "sort": "CITATION_COUNT_DESC",
  "id_types": ["sciverse"],
  "page": 1,
  "page_size": 25
}'
```

- `unique_id` (required): from a `search` / `search_metadata` / `semantic_search` result (not `doc_id`).
- `relation` (required): `CITATIONS` (who cites this paper) / `REFERENCES` (what this paper
  cites — opposite direction) / `RELATED_WORKS`.
- `sort`: optional `CITATION_COUNT_DESC` / `CITATION_COUNT_ASC` (attaches `citation_count` per item).
- `id_types`: optional whitelist array (e.g. `["sciverse"]`); filters before sorting/paging and returns `raw_total_count`.
- `page`, `page_size`: pagination.

## Advanced Filter Example

```bash
node scripts/search_metadata.mjs '{
  "filters": [
    { "field": "doi", "operator": "FILTER_OP_EQ", "value": "10.1038/..." }
  ],
  "page_size": 5
}'
```

## Collections: books / authors / sources / patents

`search_metadata` and `list_catalog` accept `collection`: `papers` (default), `books`, `authors`,
`sources`, `patents`. Each collection has its own field schema — call
`list_catalog '{"collection":"authors"}'` first. Use canonical `filters` and `sort` with that collection's fields.
The new script rejects unknown parameters and paper convenience arguments.

- **authors**: filter by `summary_stats.h_index`, `works_count`, `cited_by_count`, `orcid`,
  `last_known_institutions.country_code`, `topics.field.display_name`, `source_issns`
  (authors who published in a given journal's ISSN).
- **sources** (journals): filter by `issn` / `issn_l`, `is_oa`, `is_in_doaj`, `is_core`,
  `type`, `country_code`, `topics.field.display_name`.
- **Linking from papers**: a paper result's `author[].orcid` joins to authors `orcid`; its
  `publication_venue_issn` joins to sources `issn`. So "semantic/meta search → entity
  profile" is two steps: get orcid/issn from a paper, then query the entity collection.

```bash
# Top authors by h-index, sorted by citations
node scripts/search_metadata.mjs '{
  "collection": "authors",
  "filters": [
    { "field": "summary_stats.h_index", "operator": "FILTER_OP_GTE", "value": 50 }
  ],
  "sort": [{ "field": "cited_by_count", "order": "SORT_ORDER_DESC" }]
}'

# Open-access core journals in a field
node scripts/search_metadata.mjs '{
  "collection": "sources",
  "filters": [
    { "field": "is_oa", "operator": "FILTER_OP_EQ", "value": true },
    { "field": "is_core", "operator": "FILTER_OP_EQ", "value": true },
    { "field": "topics.field.display_name", "operator": "FILTER_OP_EQ", "value": "Environmental Science" }
  ]
}'
```

## Result Handling

Match output size and ranking to the user's query intent (see `references/workflows.md`): return only the verified 1–2 originating papers for known-item lookups, strictly verify hard metadata constraints for metadata-set queries, and screen multi-criteria surveys by atomic criteria fit rather than `citation_count`. Preserve `doc_id`, title, authors, venue, year, DOI, and grounded abstract/passage evidence excerpts when present, and explain which filters were used.

### Patents

```bash
node scripts/list_catalog.mjs '{"collection":"patents"}'
node scripts/search_metadata.mjs '{"collection":"patents","query":"CRISPR","page_size":5}'
node scripts/read_content.mjs '{"collection":"patents","doc_id":"<doc_id from result>"}'
```

Use the returned identifier, never construct a patent doc_id. `semantic_search`
continues to search papers only. `get_resource` primarily fetches paper images.
