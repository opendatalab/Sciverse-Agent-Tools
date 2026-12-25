# RAG And Content Tools

Use these tools for natural-language retrieval, source text expansion, and
paper figure/table fetching.

## semantic_search

Use for natural-language research questions and RAG-style grounding.

```bash
node scripts/semantic_search.mjs '{
  "query": "How does Transformer attention work?",
  "top_k": 5,
  "mode": "balanced"
}'
```

Common arguments:

- `query`: required natural-language query.
- `top_k`: number of hits; maximum 100. Production enables two-stage paper-level
  deduplication by default (`FINAL_PAPER_CAP=1`): each paper occupies one primary
  slot with secondary passages folded into `extra_chunks` (narrow `doc_id` scopes
  relax automatically; override via `max_chunks_per_paper`).
- `expand_neighbors`: optional boolean to concatenate adjacent chunks (`chunk_no ± 1`)
  around each final Top-K hit for richer context.
- `max_chunks_per_paper`: optional non-negative integer overriding the per-paper
  hit cap in final output (`0` = unlimited, `1` = paper-level deduplication).
- `source_types`: optional `["web"]`, `["pdf"]`, or both.
- `filters`: optional structured constraints applied at recall time inside both
  retrieval engines (not post-filtering). AND across fields; same-field arrays
  are OR. Supported fields: `author`, `publication_published_year` /
  `publication_published_date` (value or range `{"gte":..,"lte":..}` /
  `[min,max]`), `publication_venue_name_unified`, `publication_venue_type`,
  `citation_count`, `influential_citation_count`, `lang`, `metadata_type`,
  `type`, `indexed_in`, `doi`, `access_is_oa` (`"true"`/`"false"`/`"unknown"`),
  `primary_topic_field` (26 OpenAlex disciplines), `primary_topic_subfield`,
  `title`, `topics` (`{"dimensions":{"primary_topic":..,"primary_topic_field":..,
  "primary_topic_domain":..},"logic":"and|or"}`). Production defaults to strict
  hard filtering (`SEARCH_STRICT_FILTERS_DEFAULT=true`): chunks missing metadata
  are excluded (pass `"include_missing": true` inside `filters` to explicitly
  relax). `doc_id` (64-char lowercase sha256, value or list) is an unconditional
  HARD scope (unaffected by `include_missing`) — hits never leave the given set,
  an explicit empty list returns empty hits, up to 1000 deduped ids per request
  (400 `SCOPE_TOO_LARGE` beyond). Example:

  ```bash
  node scripts/semantic_search.mjs '{
    "query": "methods to reduce hallucination in clinical QA",
    "filters": {"publication_published_year": {"gte": 2023},
                "primary_topic_field": "Medicine",
                "access_is_oa": "true"}
  }'
  ```
- `mode`: `fast`, `balanced`, or `quality`.

Responses may also include `low_confidence: true` and `top1_rerank_score` when
reranking ran; if all hits fall below the rejection threshold, `hits` is empty
with `low_confidence: true`. Use returned `doc_id`, title, chunk text, score,
and `offset` to decide whether to expand the original source text.

## read_content

Use to read source text around a `doc_id` and Unicode code-point `offset`, usually from a
`search` (including `compact` mode) or `semantic_search` hit. When a hit provides a passage
`offset`, pass `offset = max(0, hit.offset - 800)` so you read surrounding context before and
after the matched snippet rather than starting at `offset = 0` (introduction).

```bash
node scripts/read_content.mjs '{
  "doc_id": "...",
  "offset": 11200,
  "limit": 4096
}'
```

Common arguments:

- `doc_id`: required.
- `offset`: Unicode code-point offset (when expanding a `search` or `semantic_search` hit, pass `max(0, hit.offset - 800)`); default 0. The script sends this default explicitly.
- `limit`: number of Unicode code points; default 4096, server cap 524288 (silently clamped). Keep it at or below 16384 in LLM contexts.

When `more` is true, continue with `next_offset` only if the user needs more
surrounding context.

## get_resource

Use when `read_content` returns Markdown image placeholders such as
`![Figure 3](dt=xxx/paper/f3.png)` and the user asks to inspect the figure or
table.

```bash
node scripts/get_resource.mjs '{
  "file_name": "dt=xxx/paper/f3.png"
}'
```

`file_name` must come from `read_content` output. Do not invent paths.

The script returns base64 image data. If the host agent can display images,
decode and show it; otherwise summarize the returned MIME type and file source.

## Collection boundaries

`semantic_search` remains paper-only. `read_content` accepts `collection` of
`papers`, `books`, or `patents` (default `papers`), with default `offset=0`, `limit=4096`.
Offsets and limits count Unicode code points. Pass `collection="patents"`
explicitly when reading a patent, and `collection="books"` (or `papers`) for books; page using `next_offset`.
`get_resource` primarily retrieves paper figure/table images; it does not add
ZIP download support.
