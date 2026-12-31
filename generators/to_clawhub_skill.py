"""派生器：OpenAPI → ClawHub skill bundle (SKILL.md + manifest.json)。

SKILL.md 输出**英文**给 OpenClaw agent（与 ClawHub 社区惯例对齐），
其内容优先取自 OpenAPI 中的 `x-en-summary` / `x-en-description` 扩展字段，
fallback 到 `summary` / `description`（中文，给开发者用的 OpenAPI 文档）。
"""
from __future__ import annotations

import json
from pathlib import Path

from ._common import get_request_schema, iter_operations, load_openapi
from .to_web_skill import copy_scripts


# ClawHub 命名约定（2026-05 迁到 @sciverse 组织后）：
#   - `name` = 组织 namespace + slug，作为唯一全局 ID（如 `sciverse-academic-retrieval`）
#   - `slug` = 公开 URL slug，用户安装时填的名字（`openclaw skills install <slug>`）
# 这两个字段都写进 manifest.json + SKILL.md frontmatter。
# 注：与 npm/PyPI 包名 `sciverse` 不同；ClawHub 已 publish 过此 skill name，
# 不能跟着 SDK 包改名（会断裂已有用户的安装链路）。
SKILL_NAME = "sciverse-academic-retrieval"
SKILL_SLUG = "academic-retrieval"
SKILL_DESCRIPTION_EN = (
    "Sciverse academic retrieval: unified smart search across papers, books, authors, "
    "sources and patents, structured metadata search, semantic chunk retrieval for RAG, "
    "citation/reference pagination, and character-range content reading (offsets in "
    "Unicode code points). For agent workflows that need citation-grade scientific literature."
)


def _en_description(node: dict) -> str:
    """优先英文描述。fallback 顺序：x-en-description → x-en-summary → description → summary。"""
    return (
        node.get("x-en-description")
        or node.get("x-en-summary")
        or node.get("description")
        or node.get("summary")
        or ""
    ).strip()


def _read_existing_version(manifest_path: Path) -> str | None:
    """读 manifest.json 现有 version。允许 skill 独立 bump（与 SDK/MCP 版本号脱钩）。
    首次生成（manifest 不存在）则返回 None，由调用方 fallback 到 openapi 版本。"""
    if not manifest_path.exists():
        return None
    try:
        return json.loads(manifest_path.read_text(encoding="utf-8")).get("version")
    except json.JSONDecodeError:
        return None


def generate_manifest(openapi_path: Path, *, existing_version: str | None = None) -> dict:
    spec = load_openapi(openapi_path)
    version = existing_version or spec["info"].get("x-sciverse-tools-version", spec["info"]["version"])

    tools = []
    for _path, _method, op in iter_operations(spec):
        op_id = op["operationId"]
        tools.append({
            "name": op_id,
            "description": _en_description(op),
            "script": f"scripts/{op_id}.mjs",
            "input_schema": get_request_schema(op, spec),
        })

    return {
        "name": SKILL_NAME,
        "version": version,
        "slug": SKILL_SLUG,
        "description": SKILL_DESCRIPTION_EN,
        "runtime": "node>=18",
        "license": "Apache-2.0",
        "homepage": "https://sciverse.space",
        "env": [
            {
                "name": "SCIVERSE_API_TOKEN",
                "required": True,
                "description": "Sciverse API Token (obtain from https://sciverse.space).",
            },
            {
                "name": "SCIVERSE_BASE_URL",
                "required": False,
                "default": "https://api.sciverse.space",
                "description": "Override the default API base URL (for dev / self-hosted gateways).",
            },
        ],
        "tools": tools,
    }


def generate_skill_md(openapi_path: Path, *, existing_version: str | None = None) -> str:
    spec = load_openapi(openapi_path)
    version = existing_version or spec["info"].get("x-sciverse-tools-version", spec["info"]["version"])

    lines = [
        "---",
        f"name: {SKILL_NAME}",
        f"slug: {SKILL_SLUG}",
        f"version: {version}",
        f"description: {SKILL_DESCRIPTION_EN}",
        "license: Apache-2.0",
        "homepage: https://sciverse.space",
        "---",
        "",
        f"# {SKILL_SLUG}",
        "",
        SKILL_DESCRIPTION_EN,
        "",
        "## When to use",
        "",
        "Trigger this skill when the user's request involves any of:",
        "",
        "- Locating academic papers by structured criteria (authors, year, journal, subjects)",
        "- Grounding answers in paper excerpts (RAG / citations)",
        "- Expanding the original text around a known doc_id (more text before/after a chunk)",
        "",
        "## Authentication",
        "",
        "This skill requires the `SCIVERSE_API_TOKEN` environment variable",
        "(obtain from https://sciverse.space). Optionally set `SCIVERSE_BASE_URL`",
        "to override the default API base URL.",
        "",
        "## Tools",
        "",
    ]

    for _path, _method, op in iter_operations(spec):
        op_id = op["operationId"]
        desc = _en_description(op)
        lines.extend([
            f"### {op_id}",
            "",
            desc,
            "",
            f"**Invoke**: `node scripts/{op_id}.mjs '<JSON args>'`",
            "",
        ])

    lines.extend([
        "## Bootstrap: learn the schema first",
        "",
        "If you're unsure which fields exist or what values an enum takes",
        "(e.g. `metadata_type`, `language`, `access_oa_status`), call",
        "`list_catalog` once at the start. Sample values are returned for",
        "low-cardinality fields. Use it instead of guessing field names —",
        "guessing wastes turns.",
        "",
        "```",
        "list_catalog(include_sample_values=true)",
        "    └─▶ fields[].name + sample_values  →  precise filter construction",
        "```",
        "",
        "`search_metadata` uses canonical `filters` / `sort`; no convenience parameters.",
        "`semantic_search` remains paper-only. `read_content` supports papers/books/patents",
        "(default papers), offset=0 and limit=4096. Pass patents explicitly for patent text.",
        "`get_resource` primarily fetches paper images; ZIP downloads are not supported.",
        "MCP: set SCIVERSE_ENABLE_LEGACY_TOOLS=true and restart to restore the legacy tool list.",
        "",
        "## Recipes",
        "",
        "**Unified search (recommended default):**",
        "",
        "```",
        "search(query=\"How do solid-state electrolytes stabilize interfaces?\", year_from=2023, page_size=10)",
        "    └─▶ compact items with cleaned snippet, has_fulltext, offset/page_no, doi/unique_id, doc_id",
        "    └─▶ verify passage: read_content(doc_id, offset=max(0, hit.offset - 800), limit=4096)",
        "    └─▶ follow-up turn: search(..., exclude_ids=[...seen DOIs...])",
        "```",
        "",
        "**High-recall literature discovery (multi-hop + criteria reranking):**",
        "",
        "```",
        "# Decompose the request into atomic verifiable criteria first, then recall broadly:",
        "search(query=\"...\", mode=\"rrf\", sub_queries=3, page_size=20, max_snippet_chars=1800)",
        "    └─▶ follow-up turn with exclude_ids=[...seen DOIs...], max_snippet_chars=1800",
        "    └─▶ citation snowballing: list_paper_relations(unique_id, relation=\"CITATIONS\", sort=\"CITATION_COUNT_DESC\")",
        "    └─▶ fulltext verification: read_content(doc_id, offset=max(0, hit.offset - 800), limit=4096)",
        "    └─▶ screen & rank pooled candidates by atomic criteria fit (NOT citation_count) with grounded excerpts",
        "```",
        "",
        "**Intent routing & output discipline:**",
        "",
        "- **Known-item / specific paper** (explicit paper, model, dataset, or exact author+method): return **only** the verified originating paper(s) (typically 1–2, max 3); exclude derivative or citing works.",
        "- **Structured metadata set** (author, venue, year/date cutoff, OA/field, citation graph): enforce hard constraints via `filters` / `list_paper_relations` and verify every returned paper against them.",
        "- **Full-text experimental needle** (specific value, biological target/assay, ablation detail): use `max_snippet_chars=1800` + `read_content(doc_id, offset=max(0, hit.offset - 800), limit=4096)` to confirm in full text.",
        "- **Broad multi-criteria survey**: recall broadly (`mode=\"rrf\"`, `sub_queries=3`, `exclude_ids`, citation snowballing), score candidates against each atomic criterion using retrieved snippets/abstracts, rank by criteria fit (do not sort/prune by `citation_count` unless seminal works are requested), and attach grounded excerpts.",
        "",
        "**Filter by author or venue (avoid common pitfalls):**",
        "",
        "```",
        "# Never put author names in query (query does not search author):",
        "search(query=\"\", filters=[{field: \"author\", operator: \"match\", value: \"Geoffrey Hinton\"}])",
        "# Avoid exact EQ on venue abbreviations (ACL / NeurIPS / NAACL) — use match_phrase or check list_catalog:",
        "search(query=\"diffusion models\", filters=[{field: \"publication_venue_name_unified\", operator: \"match_phrase\", value: \"Neural Information Processing Systems\"}])",
        "```",
        "",
        "**RAG flow (raw chunk retrieval):**",
        "",
        "```",
        "semantic_search(query=...) → hits[i].doc_id, hits[i].offset",
        "    └─▶ read_content(doc_id, offset)",
        "```",
        "",
        "**Lookup by DOI:**",
        "",
        "```",
        "search_metadata(filters=[{field: \"doi\", operator: \"FILTER_OP_EQ\", value: \"10.1038/...\"}])",
        "```",
        "",
        "**OA + year filter:**",
        "",
        "```",
        "search_metadata(",
        "    filters=[{field: \"publication_published_year\", operator: \"FILTER_OP_GTE\", value: 2024}, {field: \"access_is_oa\", operator: \"FILTER_OP_EQ\", value: true}]",
        ")",
        "```",
        "",
        "**Scoped semantic search (constrained corpus):**",
        "",
        "```",
        "semantic_search(",
        "    query=\"...\",",
        "    filters={\"author\": [\"Hinton\"],",
        "             \"publication_published_year\": {\"gte\": 2020},",
        "             \"primary_topic_field\": \"Computer Science\",",
        "             \"access_is_oa\": \"true\"}",
        ")   # applied at recall time, server-side; AND across fields",
        "```",
        "",
        "Production defaults to strict hard filtering (chunks missing that metadata are excluded; pass `include_missing: true` inside `filters` to relax).",
        "For meta-only constraints (fwci, citation graph, complex hit-sets), scope by `doc_id` — a HARD recall-time scope unaffected by `include_missing`:",
        "",
        "```",
        "search_metadata(..., fields=[\"doc_id\",\"title\"]) → collect doc_id",
        "semantic_search(query=..., filters={\"doc_id\": [...]})",
        "    # hits never leave the set; empty list → empty hits (never global);",
        "    # up to 1000 deduped ids (400 SCOPE_TOO_LARGE beyond)",
        "```",
        "",
        "**Bias fuzzy search ranking (soft boosts — stackable):**",
        "",
        "Four multiplicative boosts (`freshness_boost` / `impact_boost` /",
        "`language_affinity` / `type_boost`, each NONE/MILD/STRONG) reorder fuzzy-search",
        "results while keeping relevance. `type_boost` defaults to `MILD` on papers",
        "(pass `NONE` for pure BM25 or `cursor` deep pagination). Only effective when `query` is",
        "non-empty; ignored when any sort is set; shallow paging while active.",
        "No implicit year sort is added. Explicit sort disables soft boosts.",
        "",
        "```",
        "search_metadata(query=\"large language model\", freshness_boost=\"STRONG\")",
        "    # recent first: STRONG=3-year decay, MILD=10-year",
        "search_metadata(query=\"protein folding\", impact_boost=\"MILD\")",
        "    # highly-cited float up (bounded; zero-citation stays neutral)",
        "search_metadata(query=\"深度学习\", language_affinity=\"MILD\")",
        "    # demote (never exclude) results not in the query's language;",
        "    # unknown-language papers stay neutral; hard-exclude via",
        "    # filters=[{\"field\":\"language\",\"operator\":\"FILTER_OP_EQ\",\"value\":\"zh\"}]",
        "```",
        "",
        "**Search authors or journals (collection):**",
        "",
        "Set `collection` to `authors`, `sources`, or `patents` (default `papers`) to search",
        "those entities. Each has its own fields — call",
        "list_catalog(collection=\"authors\") first; use filters +",
        "sort with the selected collection fields.",
        "",
        "```",
        "search_metadata(collection=\"authors\",",
        "    filters=[{field: \"summary_stats.h_index\", operator: \"FILTER_OP_GTE\", value: 50}],",
        "    sort=[{field: \"cited_by_count\", order: \"SORT_ORDER_DESC\"}])",
        "```",
        "",
        "**Fetch a paper figure / image:**",
        "",
        "When read_content Markdown contains `![alt](file_name)`, call",
        "`get_resource` with the file_name to fetch image binary.",
        "",
        "```",
        "read_content(doc_id, offset) → markdown ![Figure 3](dt=xxx/p/f3.png)",
        "    └─▶ get_resource(file_name=\"dt=xxx/p/f3.png\")",
        "```",
        "",
        "**Reading fulltext (check first):**",
        "",
        "Check `has_fulltext` on `search` compact hits or `is_content_accessible` on `search_metadata`",
        "hits before calling `read_content(doc_id, ...)`. When a hit provides a passage `offset`, pass",
        "`offset=max(0, hit.offset - 800)` (e.g. `limit=4096`) to expand surrounding context instead of",
        "defaulting to `offset=0` (introduction).",
        "",
        "**Filtering & citation guardrails:**",
        "",
        "- Never put author names in `query` (use `filters` on `author` with `FILTER_OP_MATCH`), and never use `FILTER_OP_MATCH` on `title` (search titles via `search(query=...)`).",
        "- For semantic search with filters, `search` passes through `publication_published_year`, `publication_published_date` (`YYYY-MM-DD`, `EQ/GT/GTE/LT/LTE`), `citation_count`, `publication_venue_type`, `metadata_type`, `type`, `indexed_in`, `doi`, `language`, exact `publication_venue_name_unified`, `primary_topic.field.display_name`, and `access_is_oa` with authoritative hydration verification.",
        "- If `search` returns `route.low_confidence: true` (or `semantic_search` returns `low_confidence: true`), reformulate the query or relax overly restrictive filters.",
        "- If `list_paper_relations(relation=\"CITATIONS\")` returns 0 (preprint missing graph edges) or >10,000 citations, check the published venue record or query `search_metadata` with `references_unique_id` + `FILTER_OP_CONTAINS`.",
        "",
        "## Exit codes",
        "",
        "- `0` — success; stdout is the JSON response",
        "- `1` — HTTP 4xx/5xx; stderr contains status code and response body",
        "- `2` — argument error (missing token, malformed JSON, required field absent)",
        "",
    ])

    return "\n".join(lines)


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    openapi = root / "openapi.yaml"
    copy_scripts(root / "clawhub" / "scripts", channel="openclaw")
    manifest_path = root / "clawhub" / "manifest.json"
    skill_md_path = root / "clawhub" / "SKILL.md"

    # 优先保留 manifest.json 已有 version（人工/ClawHub 上传时 bump 过），
    # 避免每次跑 build 把 version 拽回 openapi.yaml。
    existing_version = _read_existing_version(manifest_path)

    manifest = generate_manifest(openapi, existing_version=existing_version)
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"wrote {manifest_path.relative_to(root)} (version {manifest['version']})")

    skill_md = generate_skill_md(openapi, existing_version=existing_version)
    skill_md_path.write_text(skill_md, encoding="utf-8")
    print(f"wrote {skill_md_path.relative_to(root)}")


if __name__ == "__main__":
    main()
