import { randomUUID } from "node:crypto";
import { resolveEndpoint, resolveToken } from "./credentials.js";

/**
 * AgentToolsClientOptions
 *
 * `token` 和 `baseUrl` 都是可选的。未传时按以下顺序 fallback：
 *   1. 显式参数
 *   2. 环境变量 SCIVERSE_API_TOKEN / SCIVERSE_BASE_URL
 *   3. ~/.sciverse/credentials.json（由 `sciverse auth login` Python CLI 写入）
 *   4. baseUrl 默认值 https://api.sciverse.space；token 找不到则构造抛错
 */
export interface AgentToolsClientOptions {
  baseUrl?: string;
  token?: string;
}

const CHANNEL = "typescript-sdk";
const PLATFORM = process.platform;
const SOURCE = `${PLATFORM}-${CHANNEL}`;

const PASSTHROUGH = [
  "query", "page", "page_size", "fields", "collection",
  "allow_relaxation",
  // 软加权档位（NONE/MILD/STRONG，可叠加）：新鲜度 / 影响力 / 语言亲和 / 文献类型
  "freshness_boost", "impact_boost", "language_affinity", "type_boost",
] as const;

const BOOST_FIELDS = ["freshness_boost", "impact_boost", "language_affinity", "type_boost"] as const;
const BOOST_VALUES = ["NONE", "MILD", "STRONG"] as const;

interface FilterEntry {
  field: string;
  operator?: string;
  value: unknown;
}

const COLLECTIONS = ["papers", "books", "authors", "sources", "patents"] as const;
const UNIFIED_MODES = ["auto", "rrf", "meta", "agentic"] as const;
const RESPONSE_PROFILES = ["compact", "standard"] as const;
const UNIFIED_SEARCH_KEYS = [
  "query", "collection", "year_from", "year_to", "page_size", "page",
  "mode", "sub_queries", "response_profile", "max_snippet_chars", "exclude_ids", "indexed_in",
  "filters", "sort", "facets", "fields", "cursor",
] as const;
const CANONICAL_SEARCH_KEYS = [
  "query", "collection", "filters", "sort", "fields", "page", "page_size",
  "cursor", "facets", "allow_relaxation", "freshness_boost", "impact_boost", "language_affinity", "type_boost",
] as const;
const PAPER_CONVENIENCE_KEYS = [
  "title_contains", "abstract_contains", "authors", "year_from", "year_to",
  "journals", "subjects",
] as const;

function validateCollection(collection: unknown, allowed: readonly string[] = COLLECTIONS): void {
  if (collection !== undefined && (typeof collection !== "string" || !allowed.includes(collection))) {
    throw new Error(`collection must be one of ${allowed.join(" / ")}`);
  }
}

function rejectUnknown(args: Record<string, unknown>, allowed: readonly string[]): void {
  for (const key of Object.keys(args)) {
    if (!allowed.includes(key)) throw new Error(`unknown parameter: ${key}`);
  }
}

function toUnifiedSearchPayload(args: Record<string, unknown>): Record<string, unknown> {
  rejectUnknown(args, UNIFIED_SEARCH_KEYS);
  const collection = args.collection ?? "papers";
  validateCollection(collection);

  if (args.mode !== undefined && (typeof args.mode !== "string" || !(UNIFIED_MODES as readonly string[]).includes(args.mode))) {
    throw new Error(`mode must be one of ${UNIFIED_MODES.join(" / ")}`);
  }
  if (
    args.response_profile !== undefined &&
    (typeof args.response_profile !== "string" || !(RESPONSE_PROFILES as readonly string[]).includes(args.response_profile))
  ) {
    throw new Error(`response_profile must be one of ${RESPONSE_PROFILES.join(" / ")}`);
  }
  if (args.max_snippet_chars !== undefined) {
    if (
      typeof args.max_snippet_chars !== "number" ||
      !Number.isInteger(args.max_snippet_chars) ||
      args.max_snippet_chars < 100 ||
      args.max_snippet_chars > 4000
    ) {
      throw new Error("max_snippet_chars must be an integer from 100 to 4000");
    }
  }
  if (args.sub_queries !== undefined && args.sub_queries !== null) {
    if (collection !== "papers") {
      throw new Error("sub_queries is only supported for collection papers");
    }
    if (
      typeof args.sub_queries !== "number" ||
      !Number.isInteger(args.sub_queries) ||
      args.sub_queries < 0 ||
      args.sub_queries > 5
    ) {
      throw new Error("sub_queries must be an integer from 0 to 5");
    }
  }
  for (const yearKey of ["year_from", "year_to"] as const) {
    const val = args[yearKey];
    if (val === undefined || val === null) continue;
    if (collection !== "papers") {
      throw new Error(`${yearKey} is only supported for collection papers`);
    }
    if (typeof val !== "number" || !Number.isInteger(val)) {
      throw new Error(`${yearKey} must be an integer`);
    }
  }
  for (const listKey of ["exclude_ids", "indexed_in", "fields"] as const) {
    const val = args[listKey];
    if (val === undefined) continue;
    if (!Array.isArray(val) || !val.every(v => typeof v === "string")) {
      throw new Error(`${listKey} must be an array of strings`);
    }
  }
  if (Array.isArray(args.indexed_in) && args.indexed_in.length > 0 && collection !== "papers") {
    throw new Error("indexed_in is only supported for collection papers");
  }
  for (const [key, allowed] of [
    ["filters", ["field", "operator", "value"]],
    ["sort", ["field", "order"]],
    ["facets", ["field", "size"]],
  ] as const) {
    if (args[key] === undefined) continue;
    if (!Array.isArray(args[key])) throw new Error(`${key} must be an array`);
    for (const item of args[key] as unknown[]) {
      if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error(`${key} entries must be objects`);
      rejectUnknown(item as Record<string, unknown>, allowed);
      if (key === "facets") {
        const { size } = item as { size?: unknown };
        if (size !== undefined && (typeof size !== "number" || !Number.isInteger(size) || size < 1 || size > 50)) {
          throw new Error("facets size must be an integer from 1 to 50");
        }
      }
    }
  }

  const out: Record<string, unknown> = {
    collection,
    page_size: args.page_size ?? 10,
    response_profile: args.response_profile ?? "compact",
  };
  for (const key of [
    "query", "page", "mode", "sub_queries", "max_snippet_chars", "exclude_ids", "indexed_in",
    "sort", "facets", "fields", "cursor",
  ] as const) {
    if (args[key] !== undefined && args[key] !== null) {
      out[key] = args[key];
    }
  }

  const filters: FilterEntry[] = Array.isArray(args.filters)
    ? (args.filters as FilterEntry[]).map(f => ({ ...f }))
    : [];
  if (args.year_from !== undefined && args.year_from !== null) {
    filters.push({
      field: "publication_published_year",
      operator: "FILTER_OP_GTE",
      value: args.year_from,
    });
  }
  if (args.year_to !== undefined && args.year_to !== null) {
    filters.push({
      field: "publication_published_year",
      operator: "FILTER_OP_LTE",
      value: args.year_to,
    });
  }
  if (filters.length > 0) {
    out.filters = filters;
  }
  return out;
}

function toMetadataPayload(args: Record<string, unknown>): Record<string, unknown> {
  rejectUnknown(args, CANONICAL_SEARCH_KEYS);
  // query/collection 的 null 与省略等价，其余参数不做静默过滤。
  args = { ...args, collection: args.collection ?? "papers" };
  if (args.query === null) delete args.query;
  validateCollection(args.collection);
  if (args.allow_relaxation !== undefined && typeof args.allow_relaxation !== "boolean") {
    throw new Error("allow_relaxation must be a boolean");
  }
  for (const bf of BOOST_FIELDS) {
    const bv = args[bf];
    if (bv !== undefined && (typeof bv !== "string" || !(BOOST_VALUES as readonly string[]).includes(bv))) {
      throw new Error(`${bf} must be one of ${BOOST_VALUES.join(" / ")}`);
    }
  }
  for (const [key, allowed] of [
    ["filters", ["field", "operator", "value"]],
    ["sort", ["field", "order"]],
    ["facets", ["field", "size"]],
  ] as const) {
    if (args[key] === undefined) continue;
    if (!Array.isArray(args[key])) throw new Error(`${key} must be an array`);
    for (const item of args[key] as unknown[]) {
      if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error(`${key} entries must be objects`);
      rejectUnknown(item as Record<string, unknown>, allowed);
      if (key === "facets") {
        const { size } = item as { size?: unknown };
        if (size !== undefined && (typeof size !== "number" || !Number.isInteger(size) || size < 1 || size > 50)) {
          throw new Error("facets size must be an integer from 1 to 50");
        }
      }
    }
  }
  return { ...args, collection: args.collection ?? "papers" };
}

function toBackendPayload(args: Record<string, unknown>): Record<string, unknown> {
  const collection = args.collection ?? "papers";
  validateCollection(collection);
  let sortByYear = args.sort_by_year ?? "auto";
  if (typeof sortByYear !== "string" || !["auto", "none", "asc", "desc"].includes(sortByYear)) {
    throw new Error("sort_by_year must be one of auto / none / asc / desc");
  }
  if (collection !== "papers") {
    if (sortByYear === "asc" || sortByYear === "desc") {
      throw new Error("sort_by_year asc/desc is only supported for collection papers");
    }
    for (const key of PAPER_CONVENIENCE_KEYS) {
      if (Object.prototype.hasOwnProperty.call(args, key)) {
        throw new Error(`${key} is only supported for collection papers`);
      }
    }
  }
  const out: Record<string, unknown> = {};
  const filters: FilterEntry[] = [];
  const sort: { field: string; order: string }[] = [];

  for (const k of PASSTHROUGH) {
    if (args[k] !== undefined && args[k] !== null) {
      if (k === "allow_relaxation" && typeof args[k] !== "boolean") {
        throw new Error("allow_relaxation must be a boolean");
      }
      if ((BOOST_FIELDS as readonly string[]).includes(k) && (typeof args[k] !== "string" || !(BOOST_VALUES as readonly string[]).includes(args[k] as string))) {
        throw new Error(`${k} must be one of ${BOOST_VALUES.join(" / ")}`);
      }
      out[k] = args[k];
    }
  }

  const addFilter = (field: string, operator: string, value: unknown) => {
    filters.push({ field, operator, value });
  };

  if (args.title_contains !== undefined && args.title_contains !== null) {
    addFilter("title", "FILTER_OP_CONTAINS", args.title_contains);
  }
  if (args.abstract_contains !== undefined && args.abstract_contains !== null) {
    addFilter("abstract", "FILTER_OP_CONTAINS", args.abstract_contains);
  }
  if (Array.isArray(args.authors) && args.authors.length > 0) {
    addFilter("author", "FILTER_OP_IN", args.authors);
  }
  if (args.year_from !== undefined && args.year_from !== null) {
    addFilter("publication_published_year", "FILTER_OP_GTE", args.year_from);
  }
  if (args.year_to !== undefined && args.year_to !== null) {
    addFilter("publication_published_year", "FILTER_OP_LTE", args.year_to);
  }
  if (Array.isArray(args.journals) && args.journals.length > 0) {
    addFilter("publication_venue_name_unified", "FILTER_OP_IN", args.journals);
  }
  if (Array.isArray(args.subjects) && args.subjects.length > 0) {
    addFilter("subjects", "FILTER_OP_IN", args.subjects);
  }
  if (Array.isArray(args.filters_advanced)) {
    for (const item of args.filters_advanced as FilterEntry[]) {
      filters.push({ operator: "FILTER_OP_EQ", ...item });
    }
  }

  // sort_by_year 默认 auto：有 query（或 sort_advanced）时不加年份排序——保 BM25
  // 相关性且软加权可用；纯结构化筛选时按年份降序（后端默认序实质乱序）。
  if (sortByYear === "auto") {
    sortByYear = collection !== "papers" || args.query || (Array.isArray(args.sort_advanced) && args.sort_advanced.length > 0)
      ? "none" : "desc";
  }
  if (sortByYear !== "none") {
    sort.push({
      field: "publication_published_year",
      order: sortByYear === "desc" ? "SORT_ORDER_DESC" : "SORT_ORDER_ASC",
    });
  }

  if (Array.isArray(args.sort_advanced)) {
    for (const item of args.sort_advanced as { field: string; order?: string }[]) {
      if (item && item.field) sort.push({ field: item.field, order: item.order ?? "SORT_ORDER_DESC" });
    }
  }

  if (filters.length > 0) out.filters = filters;
  if (sort.length > 0) out.sort = sort;
  return out;
}

// 上游 agentic-search（Go 服务）没有 mode 字段，未知字段会被静默丢弃，
// 所以 mode 必须在 SDK 层翻译为上游真实参数 retrieval / sub_queries。
const SEMANTIC_MODE_MAP: Record<string, Record<string, unknown>> = {
  fast: { retrieval: "es" },
  balanced: { retrieval: "hybrid" },
  quality: { retrieval: "hybrid", sub_queries: 3 },
};

function toSemanticSearchPayload(body: Record<string, unknown>): Record<string, unknown> {
  const { mode, ...rest } = body;
  const out = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
  if (out.expand_neighbors !== undefined && typeof out.expand_neighbors !== "boolean") {
    throw new Error("expand_neighbors must be a boolean");
  }
  if (
    out.max_chunks_per_paper !== undefined &&
    (typeof out.max_chunks_per_paper !== "number" ||
      !Number.isInteger(out.max_chunks_per_paper) ||
      out.max_chunks_per_paper < 0)
  ) {
    throw new Error("max_chunks_per_paper must be a non-negative integer");
  }
  if (mode === undefined || mode === null) return out;
  const mapped = SEMANTIC_MODE_MAP[mode as string];
  if (!mapped) {
    throw new Error(
      `mode must be one of ${Object.keys(SEMANTIC_MODE_MAP).join(" / ")}, got ${JSON.stringify(mode)}`,
    );
  }
  // 显式传入的 retrieval / sub_queries 优先于 mode 映射。
  return { ...mapped, ...out };
}

export class AgentToolsClient {
  private baseUrl: string;
  private token: string;

  constructor(opts: AgentToolsClientOptions = {}) {
    const token = resolveToken(opts.token);
    if (!token) {
      throw new Error(
        "未找到 Sciverse API Token。请显式传 token、或设 SCIVERSE_API_TOKEN 环境变量、" +
          "或运行 `pip install sciverse && sciverse auth login` 保存凭据到 ~/.sciverse/credentials.json。",
      );
    }
    this.baseUrl = resolveEndpoint(opts.baseUrl).replace(/\/$/, "");
    this.token = token;
  }

  private async request<T>(path: string, init: RequestInit): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        ...(init.headers ?? {}),
        authorization: `Bearer ${this.token}`,
        "content-type": "application/json",
        "x-request-id": randomUUID(),
        "x-sciverse-source": SOURCE,
      },
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Sciverse API ${res.status}: ${body}`);
    }
    return (await res.json()) as T;
  }

  /** 统一学术检索默认首选入口（POST /search）。 */
  async search(args: Record<string, unknown>): Promise<unknown> {
    const body = toUnifiedSearchPayload(args);
    return this.request("/search", { method: "POST", body: JSON.stringify(body) });
  }

  async searchMetadata(args: Record<string, unknown>): Promise<unknown> {
    const body = toMetadataPayload(args);
    return this.request("/meta-search", { method: "POST", body: JSON.stringify(body) });
  }

  /** 兼容旧参数；新调用优先使用 searchMetadata。 */
  async searchPapers(args: Record<string, unknown>): Promise<unknown> {
    const body = toBackendPayload(args);
    return this.request("/meta-search", { method: "POST", body: JSON.stringify(body) });
  }

  async listPaperRelations(
    args: {
      unique_id: string;
      relation: string;
      page?: number;
      page_size?: number;
      sort?: "CITATION_COUNT_DESC" | "CITATION_COUNT_ASC";
      id_types?: string[];
    },
  ): Promise<unknown> {
    return this.request("/meta-paper-relations", { method: "POST", body: JSON.stringify(args) });
  }

  async semanticSearch(body: { query: string } & Record<string, unknown>): Promise<unknown> {
    const cleaned = toSemanticSearchPayload(body);
    return this.request("/agentic-search", { method: "POST", body: JSON.stringify(cleaned) });
  }

  async listCatalog(
    params: { include_sample_values?: boolean; include_field_stats?: boolean; collection?: string } = {},
  ): Promise<unknown> {
    const qs = new URLSearchParams();
    qs.set("include_sample_values", String(Boolean(params.include_sample_values)));
    if (params.include_field_stats) qs.set("include_field_stats", "true");
    if (params.collection) qs.set("collection", params.collection);
    return this.request(`/meta-catalog?${qs.toString()}`, { method: "GET" });
  }

  async getResource(params: { file_name: string }): Promise<{ bytes: Uint8Array; mimeType: string }> {
    const qs = new URLSearchParams({ file_name: params.file_name });
    const res = await fetch(`${this.baseUrl}/resource?${qs.toString()}`, {
      method: "GET",
      headers: {
        authorization: `Bearer ${this.token}`,
        accept: "image/*",
      },
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Sciverse API ${res.status}: ${body}`);
    }
    const mimeType = (res.headers.get("content-type") || "application/octet-stream").split(";")[0]!.trim();
    const buf = new Uint8Array(await res.arrayBuffer());
    return { bytes: buf, mimeType };
  }

  async readContent(params: { doc_id: string; collection?: "papers" | "books" | "patents"; offset?: number; limit?: number }): Promise<unknown> {
    const qs = new URLSearchParams();
    validateCollection(params.collection, ["papers", "books", "patents"]);
    qs.set("doc_id", params.doc_id);
    if (params.collection !== undefined) qs.set("collection", params.collection);
    // 后端未传 offset 时返回整篇全文并忽略 limit；默认值与 Python SDK 一致。
    qs.set("offset", String(params.offset ?? 0));
    qs.set("limit", String(params.limit ?? 4096));
    return this.request(`/content?${qs.toString()}`, { method: "GET" });
  }
}
