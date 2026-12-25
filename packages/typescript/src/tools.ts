/** Auto-generated. Do not edit. Run scripts/build.sh. */
export const TOOLS_VERSION = '1.6.0';
export const OPENAI_TOOLS = [
  {
    "type": "function",
    "function": {
      "name": "search",
      "description": "Sciverse 统一学术检索默认首选入口。自动识别关键词、DOI、arXiv ID、完整论文标题、\n参考文献、布尔式与中英文自然语言科研问题，在结构化检索与语义片段检索间智能路由、\n自动跨版本去重并支持超时/零命中/低置信度安全回退（未补位低置信结果会标记 route.low_confidence=true）。\n覆盖论文（papers，默认）及图书、专利、作者、期刊来源五大集合。\n论文场景下支持将 publication_published_year、publication_published_date（YYYY-MM-DD 精确日期）、\ncitation_count、publication_venue_type、metadata_type、type（EQ/CONTAINS/IN）、\nindexed_in（EQ/CONTAINS/IN）、doi（EQ/IN）、language（EQ/IN）、\npublication_venue_name_unified（EQ/IN）、primary_topic.field.display_name（26 个一级学科，EQ/IN）\n与 access_is_oa（EQ/IN）过滤无损透传至语义检索，并自动做权威元数据回表硬约束核验。\n常规检索一律优先使用本工具（默认返回 compact 轻量视图与 10 条结果，保留 authors、publication_published_year、\npublication_published_date、citation_count、unique_id、doc_id、offset 与 page_no 等多跳锚点，\n语义命中可直接传入 read_content(doc_id, offset=max(0, offset-800)) 在命中片段周边扩窗）。\n按作者查论文时勿将作者姓名放进 query（query 不检索 author 字段），请留空 query 或只写主题词并配 author match 过滤；\n勿对 title 使用 FILTER_OP_MATCH（搜标题直接传 query）；\n开放式高召回调研建议使用 mode=\"rrf\"（可配 sub_queries=3）+ exclude_ids 多轮检索并结合 list_paper_relations 扩引文\n（若某预印本条目的 CITATIONS 返回 0，改查正式发表版或用 search_metadata 过滤 references_unique_id + FILTER_OP_CONTAINS）。\n仅当需要复杂多字段筛选/游标深翻页时改用 search_metadata，仅当强要求每条结果必带原始正文片段时传 mode=\"agentic\" 或改用 semantic_search。",
      "parameters": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "query": {
            "type": "string",
            "maxLength": 2048,
            "description": "检索词、自然语言科研问题、完整论文标题、DOI、arXiv ID、参考文献条目或布尔表达式（支持 AND/OR/NOT）。纯筛选浏览可留空；注意 query 不检索 author 字段，按作者筛选请用 filters。",
            "x-en-description": "Search query — keywords, natural-language research question, exact paper title, DOI, arXiv ID, citation string, or boolean expression (AND/OR/NOT). May be omitted when filtering only; do not put author names here (use filters on author instead)."
          },
          "collection": {
            "type": "string",
            "enum": [
              "papers",
              "books",
              "patents",
              "authors",
              "sources"
            ],
            "default": "papers",
            "description": "目标实体集合：papers（默认，论文）、books（图书）、patents（专利）、authors（作者）、sources（期刊来源）。",
            "x-en-description": "Target collection — papers (default), books, patents, authors, or sources."
          },
          "year_from": {
            "type": "integer",
            "description": "起始发表年份（含，仅 collection=papers）。自动转为 publication_published_year >= year_from 且可无损透传语义通道。",
            "x-en-description": "Start publication year (inclusive, papers only). Translated to publication_published_year >= year_from and passed through to semantic retrieval."
          },
          "year_to": {
            "type": "integer",
            "description": "截止发表年份（含，仅 collection=papers）。自动转为 publication_published_year <= year_to 且可无损透传语义通道。",
            "x-en-description": "End publication year (inclusive, papers only). Translated to publication_published_year <= year_to and passed through to semantic retrieval."
          },
          "page_size": {
            "type": "integer",
            "minimum": 1,
            "maximum": 50,
            "default": 10,
            "description": "每页返回条数（1-50，Agent 默认 10）。",
            "x-en-description": "Number of results per page (1-50, default 10)."
          },
          "page": {
            "type": "integer",
            "minimum": 1,
            "default": 1,
            "description": "浅分页页码（从 1 开始）。",
            "x-en-description": "Page number (1-based)."
          },
          "mode": {
            "type": "string",
            "enum": [
              "auto",
              "rrf",
              "meta",
              "agentic"
            ],
            "default": "auto",
            "description": "路由模式：auto（默认智能双引擎路由）、rrf（双路融合高精）、meta（强制词法元数据）、agentic（强制全文语义，仅 papers）。",
            "x-en-description": "Routing mode — auto (recommended default), rrf (dual-engine fusion), meta (metadata lexical only), or agentic (semantic chunks only, papers only)."
          },
          "sub_queries": {
            "type": "integer",
            "minimum": 0,
            "maximum": 5,
            "description": "可选，仅 collection=papers 语义通道生效（0-5）；开启多路 LLM 查询改写以提升复杂科研问句召回（如 3），服务端自动放宽语义通道超时预算。",
            "x-en-description": "Optional LLM query-rewriting fan-out for semantic retrieval (0-5, papers only; e.g. 3 for complex research questions); server automatically extends the semantic timeout budget."
          },
          "response_profile": {
            "type": "string",
            "enum": [
              "compact",
              "standard"
            ],
            "default": "compact",
            "description": "响应视图档位：compact（默认，精简高信噪比，含清洗截断 snippet、去重作者、has_fulltext 标志以及语义命中时的 offset/page_no，省 Token）、standard（完整原始字段）。",
            "x-en-description": "Response profile — compact (default, token-efficient with cleaned snippet, deduped authors, has_fulltext flag, and offset/page_no on semantic hits) or standard (full raw fields)."
          },
          "max_snippet_chars": {
            "type": "integer",
            "minimum": 100,
            "maximum": 4000,
            "default": 600,
            "description": "compact 模式下单条 snippet 最大字符数（100-4000，默认 600）。",
            "x-en-description": "Maximum characters per snippet in compact mode (100-4000, default 600)."
          },
          "exclude_ids": {
            "type": "array",
            "maxItems": 200,
            "items": {
              "type": "string"
            },
            "description": "多轮追问时排除已检索过的文献标识列表（兼容 DOI、unique_id 如 paper:10.xxxx/... 或 doc_id）。",
            "x-en-description": "List of previously seen paper identifiers (DOI, unique_id, or doc_id) to exclude in multi-turn search; automatically overfetches to backfill page_size."
          },
          "indexed_in": {
            "type": "array",
            "maxItems": 32,
            "items": {
              "type": "string"
            },
            "description": "可选，限定论文收录来源白名单（仅 papers，如 [\"openalex\"]），保留双引擎智能路由。",
            "x-en-description": "Optional whitelist of paper indexing sources (papers only, e.g. [\"openalex\"]) while preserving dual-engine routing."
          },
          "filters": {
            "type": "array",
            "maxItems": 128,
            "description": "可选高级结构化过滤条件；operator 兼容标准名与简写（eq/ne/gt/gte/lt/lte/in/nin/contains/match/match_phrase）。论文场景下年份/日期/引用/venue_type/metadata_type/type/indexed_in/doi/language/精确期刊/一级学科(primary_topic.field.display_name)/access_is_oa 合法条件均可无损透传语义通道并经权威回表复核；按作者筛选用 author + match（勿把作者名写进 query），按会议简称筛选用 publication_venue_name_unified + match_phrase（勿对简称用 eq）。",
            "x-en-description": "Optional structured filters. Operator accepts both canonical names (FILTER_OP_GTE) and shorthands (eq/ne/gt/gte/lt/lte/in/nin/contains/match/match_phrase). For papers, valid filters on year, date, citations, venue_type, metadata_type, type, indexed_in, doi, language, exact venue, top-level discipline (primary_topic.field.display_name), and access_is_oa pass through to semantic search with authoritative hydration verification. Filter authors via field=\"author\" + operator=\"match\" (keep author names out of query), and venue abbreviations via field=\"publication_venue_name_unified\" + operator=\"match_phrase\" rather than \"eq\".",
            "items": {
              "type": "object",
              "required": [
                "field",
                "value"
              ],
              "additionalProperties": false,
              "properties": {
                "field": {
                  "type": "string"
                },
                "operator": {
                  "type": "string"
                },
                "value": {}
              }
            }
          },
          "sort": {
            "type": "array",
            "maxItems": 32,
            "description": "可选排序规则；order 兼容标准名（SORT_ORDER_DESC/ASC）与简写（desc/asc）。",
            "x-en-description": "Optional sort rules. Order accepts SORT_ORDER_DESC/SORT_ORDER_ASC or shorthands desc/asc.",
            "items": {
              "type": "object",
              "required": [
                "field"
              ],
              "additionalProperties": false,
              "properties": {
                "field": {
                  "type": "string"
                },
                "order": {
                  "type": "string"
                }
              }
            }
          },
          "facets": {
            "type": "array",
            "maxItems": 5,
            "description": "可选分面聚合字段列表。",
            "x-en-description": "Optional facet aggregations.",
            "items": {
              "type": "object",
              "required": [
                "field"
              ],
              "additionalProperties": false,
              "properties": {
                "field": {
                  "type": "string"
                },
                "size": {
                  "type": "integer",
                  "minimum": 1,
                  "maximum": 50,
                  "default": 10
                }
              }
            }
          },
          "fields": {
            "type": "array",
            "maxItems": 128,
            "items": {
              "type": "string"
            },
            "description": "可选返回字段投影列表（如 [\"fwci\", \"concepts\"]）；compact 模式下也会保留此处显式请求的扩展字段。",
            "x-en-description": "Optional field projection list; explicitly requested extra fields are preserved even in compact mode."
          },
          "cursor": {
            "type": "string",
            "description": "可选深翻页游标（使用上页 next_cursor 原样续查，不与 page>1 共用）。",
            "x-en-description": "Optional deep pagination cursor from previous next_cursor (do not combine with page > 1)."
          }
        }
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "search_metadata",
      "description": "常规检索优先使用统一入口 search；本工具适用于复杂多字段 filters、自定义 sort、facets 分面聚合与 cursor 深翻页。按 collection 检索元数据。先用 list_catalog 查看该实体已授权字段，再填写 filters、sort、fields。按作者查论文时勿将作者姓名放入 query（query 不检索 author 字段），请留空 query 或只填主题词并配合 author FILTER_OP_MATCH；按会议/期刊简称（如 ACL、NeurIPS）筛选请用 publication_venue_name_unified + FILTER_OP_MATCH_PHRASE 或先调 list_catalog 确认规范名。支持关键词 query、allow_relaxation、游标分页和 facets；默认不加隐式排序。论文、图书与专利正文使用 read_content，语义片段检索使用 semantic_search（仅论文）。返回 results、total_count、next_cursor 与 recall；实体字段不做统一改名，作者和来源的 id 不能用于读取正文。",
      "parameters": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "fields": {
            "type": "array",
            "maxItems": 128,
            "items": {
              "type": "string"
            },
            "description": "返回字段，须为当前collection已授权且可投影字段；省略返回默认字段集与授权交集。",
            "x-en-description": "Project authorized, projectable fields from this collection; omit for authorized defaults."
          },
          "collection": {
            "type": "string",
            "enum": [
              "papers",
              "books",
              "authors",
              "sources",
              "patents"
            ],
            "default": "papers",
            "description": "实体集合；用 list_catalog 查看对应字段权限和能力。"
          },
          "allow_relaxation": {
            "type": "boolean",
            "default": true,
            "description": "请求级自动放宽开关。false 禁止 CJK 自动放宽；true 或省略时按服务端规则决定是否放宽。",
            "x-en-description": "Request-level query relaxation toggle. Pass false to disable automatic CJK relaxation; omit or pass true to use server rules."
          },
          "query": {
            "type": "string",
            "description": "BM25 关键词，匹配当前实体已授权的可检索字段；专利包含 invention_title、abstract、claims.claim_text。留空则纯靠结构化过滤。\n普通关键词是宽松匹配（任一词命中、按相关性排序）。\n\n也支持布尔检索式：全大写 AND / OR / NOT、括号分组、引号短语；优先级\nNOT > AND > OR，相邻词隐式 AND。例如\n  (histopathology OR pathology) AND (\"deep learning\" OR \"machine learning\") AND (prognosis OR survival)\n布尔式里每个检索词都是硬条件、不做放宽——0 命中就是 0。\n- query 只放检索词：「检索式1（预后预测）」这类标签/说明也会变成必须命中的词。\n- 小写 and/or 是普通词；要检索字面量 OR（如比值比）加引号 \"OR\"。\n- 引号需与运算符同时出现才生效：只写 \"spread through air spaces\" 不带运算符时\n  按普通关键词处理；写成 \"spread through air spaces\" AND lung 才是短语精确匹配。\n- 最多 64 个检索词、括号嵌套 10 层，超限返回 400；复杂检索请拆成多次调用。\n",
            "x-en-description": "BM25 keywords over authorized searchable fields in this collection; patents use invention_title, abstract and claims.claim_text. Leave empty for\npure structured filtering. Plain keywords match loosely (any word, ranked by\nrelevance).\n\nBoolean syntax is also supported: UPPERCASE AND / OR / NOT, ( ) grouping and\n\"quoted phrases\"; precedence NOT > AND > OR, adjacent words are implicitly AND.\nExample:\n  (histopathology OR pathology) AND (\"deep learning\" OR \"machine learning\") AND (prognosis OR survival)\nIn boolean mode every term is a hard requirement and nothing is relaxed —\n0 hits means 0.\n- Put only search terms in query: labels or instructions such as\n  \"检索式1（预后预测）\" become required terms too.\n- Lowercase and/or are ordinary words; quote \"OR\" to search the literal\n  (e.g. odds ratio).\n- Quotes only take effect alongside an operator: a query that is just\n  \"spread through air spaces\" is treated as plain keywords, whereas\n  \"spread through air spaces\" AND lung is an exact phrase match.\n- Max 64 terms and 10 nesting levels (400 otherwise); split complex searches\n  into several calls.\n",
            "maxLength": 2048
          },
          "page": {
            "type": "integer",
            "default": 1,
            "minimum": 1
          },
          "page_size": {
            "type": "integer",
            "default": 25,
            "minimum": 1,
            "maximum": 50,
            "description": "每页条数。省略时为服务端默认 25（SDK / MCP 不注入默认值）；工具层上限 50。"
          },
          "freshness_boost": {
            "type": "string",
            "enum": [
              "NONE",
              "MILD",
              "STRONG"
            ],
            "default": "NONE",
            "description": "模糊搜索新鲜度加权：结果偏向新文献（仅 query 非空时生效；传排序\n（sort_by_year 非 none / sort_advanced）时被忽略，硬排优先）。\nMILD: 近 10 年加权，适合日常查文献；STRONG: 近 3 年加权，适合跟踪\n研究方向 / 追最新进展。与 impact_boost / language_affinity 可叠加\n（均为乘法因子）。boost 生效时为浅翻页：不产 next_cursor、不支持\ncursor 深翻页。\n"
          },
          "impact_boost": {
            "type": "string",
            "enum": [
              "NONE",
              "MILD",
              "STRONG"
            ],
            "default": "NONE",
            "description": "模糊搜索影响力加权：高被引文献在保留相关性的前提下上浮（仅 query\n非空时生效；传排序时被忽略）。MILD: 轻度上浮，相关性仍主导；\nSTRONG: 明显偏向高被引。引用因子有界、零被引中性（不会归零）。\n与 freshness_boost / language_affinity 可叠加；boost 生效时为浅翻页。\n"
          },
          "language_affinity": {
            "type": "string",
            "enum": [
              "NONE",
              "MILD",
              "STRONG"
            ],
            "default": "NONE",
            "description": "模糊搜索语言亲和加权：非 query 语言的结果降序、但不排除（仅 query\n非空时生效；传排序时被忽略）。目标语言由服务端从 query 文本判定\n（假名→ja / 谚文→ko / 汉字→zh / 拉丁→en，其他书写系统不生效）；\n语言未知的文献保持中性不降权。MILD: 非目标语言 ×0.5，跨语言强相关\n结果仍可上浮；STRONG: ×0.2，几乎只看目标语言。与 freshness_boost /\nimpact_boost / type_boost 可叠加；boost 生效时为浅翻页。要硬排除某语言请改用\nfilters 的 language 字段（如 {\"field\":\"language\",\"value\":\"en\"}，\n软硬两层语义不同：本参数只调序，filter 直接排除）。\n"
          },
          "type_boost": {
            "type": "string",
            "enum": [
              "NONE",
              "MILD",
              "STRONG"
            ],
            "default": "MILD",
            "description": "模糊搜索文献类型分级加权（仅 collection=papers、query 非空、未传 sort、未传 cursor 且 filters 未显式限定 type 时生效）。默认 MILD：压制撤稿/勘误/非正文噪音并轻度偏好核心学术论文；需要纯 BM25 或 cursor 深翻页时请显式传 NONE。可与 freshness_boost / impact_boost / language_affinity 叠加。",
            "x-en-description": "Publication-type soft ranking boost for papers when query is non-empty and no sort/cursor/type filter is set. Defaults to MILD (demotes retractions/paratext/errata while slightly preferring peer-reviewed articles). Pass NONE for pure BM25 or cursor deep pagination."
          },
          "filters": {
            "type": "array",
            "description": "按当前实体 catalog 的字段能力填写。",
            "items": {
              "type": "object",
              "required": [
                "field",
                "operator",
                "value"
              ],
              "properties": {
                "field": {
                  "type": "string"
                },
                "operator": {
                  "type": "string",
                  "description": "过滤操作符。MATCH（分词模糊）适用于 author、keywords（输入 \"Hinton\" 命中 \"Geoffrey Hinton\"）； MATCH_PHRASE（短语模糊）适用于 publication_venue_name_unified，整词连续匹配（\"Nature\" 命中 \"Nature Communications\"；非前缀匹配，\"Nature Comm\" 不会命中）； doi 用 EQ，服务端归一化（去 doi.org 前缀+转小写）后精确匹配。MATCH/MATCH_PHRASE 仅对配了 text 子字段的字段有效。",
                  "enum": [
                    "FILTER_OP_EQ",
                    "FILTER_OP_NE",
                    "FILTER_OP_GT",
                    "FILTER_OP_GTE",
                    "FILTER_OP_LT",
                    "FILTER_OP_LTE",
                    "FILTER_OP_IN",
                    "FILTER_OP_NIN",
                    "FILTER_OP_CONTAINS",
                    "FILTER_OP_MATCH",
                    "FILTER_OP_MATCH_PHRASE"
                  ],
                  "default": "FILTER_OP_EQ"
                },
                "value": {}
              },
              "additionalProperties": false
            },
            "maxItems": 128
          },
          "sort": {
            "type": "array",
            "description": "按当前实体 catalog 的字段能力填写。",
            "items": {
              "type": "object",
              "required": [
                "field",
                "order"
              ],
              "properties": {
                "field": {
                  "type": "string"
                },
                "order": {
                  "type": "string",
                  "enum": [
                    "SORT_ORDER_DESC",
                    "SORT_ORDER_ASC"
                  ],
                  "default": "SORT_ORDER_DESC"
                }
              },
              "additionalProperties": false
            },
            "maxItems": 32
          },
          "cursor": {
            "type": "string",
            "description": "使用上页 next_cursor 原样续查，保持查询条件不变；不与 page>1 共用。"
          },
          "facets": {
            "type": "array",
            "maxItems": 5,
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "field"
              ],
              "properties": {
                "field": {
                  "type": "string"
                },
                "size": {
                  "type": "integer",
                  "minimum": 1,
                  "maximum": 50,
                  "default": 10
                }
              }
            }
          }
        }
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "semantic_search",
      "description": "常规检索优先使用统一入口 search；仅当强要求直接返回论文原始正文切片（chunk）时使用本工具。\n自然语言语义检索，返回相关文献片段（chunk）用于 RAG 回答。\n适用：「Transformer 注意力机制如何工作？」「最新的蛋白质折叠预测方法有哪些？」\n不适用：精确字段过滤 → search_metadata；取完整原文 → read_content。\n返回：相关 chunk 列表，每条含 chunk_id/doc_id/abstract/chunk/score/title/offset。\n典型链路：semantic_search → 选取 chunk → read_content(doc_id, offset)。",
      "parameters": {
        "type": "object",
        "required": [
          "query"
        ],
        "properties": {
          "query": {
            "type": "string",
            "minLength": 1,
            "maxLength": 4096,
            "description": "自然语言查询，1-200 字最佳。"
          },
          "top_k": {
            "type": "integer",
            "default": 10,
            "minimum": 1,
            "maximum": 100,
            "description": "返回命中条数上限，合法 1-100（服务端校验，超出报 400）。\n线上默认启用两阶段篇级去重（FINAL_PAPER_CAP=1）：最终每篇论文占 1 个主坑位，\n同论文次优正文切片折叠进 extra_chunks（窄 doc_id 硬 scope 自动豁免）；\n如需单篇论文返回多条独立切片，可显式传 max_chunks_per_paper。\n",
            "x-en-description": "Maximum number of hits to return (1-100). Production enables two-stage paper-level\ndeduplication by default (FINAL_PAPER_CAP=1): one primary hit per paper with\nsecondary passages folded into extra_chunks (relaxed automatically for narrow\ndoc_id scopes, or override via max_chunks_per_paper).\n"
          },
          "expand_neighbors": {
            "type": "boolean",
            "description": "可选：是否对最终 Top-K 命中拼接相邻切片（chunk_no±1）以补全上下文；省略时遵循服务端默认配置。",
            "x-en-description": "Optional toggle to concatenate adjacent chunks (chunk_no ± 1) around each final Top-K hit for richer context."
          },
          "max_chunks_per_paper": {
            "type": "integer",
            "minimum": 0,
            "description": "可选：最终输出中单篇论文最多返回的独立切片数（0 表示不限，1 表示强制每篇论文 1 条并折叠次优切片到 extra_chunks）；省略时遵循服务端 FINAL_PAPER_CAP。",
            "x-en-description": "Optional per-paper cap in final output (0 = unlimited, 1 = one hit per paper with secondary chunks folded into extra_chunks)."
          },
          "source_types": {
            "type": "array",
            "items": {
              "type": "string",
              "enum": [
                "web",
                "pdf"
              ]
            }
          },
          "filters": {
            "type": "object",
            "description": "结构化过滤（可选）。在召回阶段与语义检索同时生效（ES+Milvus 双引擎下推，\n不是结果后过滤）；多个字段之间 AND，同一字段传数组时数组内 OR。\n生产默认启用严格硬过滤（SEARCH_STRICT_FILTERS_DEFAULT=true）：缺失/空/0 值文档不放行；\n如需局部放宽以保留元数据缺失文档，可在 filters 中显式传 \"include_missing\": true。\n数值/日期字段支持区间：{\"gte\":2020,\"lte\":2025} 或 [min,max]（null 表示一侧不限）；\n日期接受 YYYY / YYYY-MM / YYYY-MM-DD。\n实际可用字段受账号字段权限约束；未知字段服务端返回 400。\n例：{\"author\":[\"Hinton\"],\"publication_published_year\":{\"gte\":2023},\n    \"primary_topic_field\":\"Computer Science\",\"access_is_oa\":\"true\"}\n",
            "x-en-description": "Optional recall-time structured filters pushed down to both OpenSearch and Milvus\n(AND across fields, OR within same-field arrays). Production defaults to strict\nhard filtering (missing/empty metadata values are excluded; pass\n\"include_missing\": true inside filters only when you explicitly want soft fallback).\nNumeric/date fields accept {\"gte\":..,\"lte\":..} or [min,max].\n",
            "properties": {
              "lang": {
                "description": "语言代码，如 \"en\"、\"zh\"；也接受别名 language。"
              },
              "metadata_type": {
                "description": "资源类型，仅单值：\"paper\" 或 \"ebook\"。"
              },
              "type": {
                "description": "文献类型（string 或 string[]），如 \"article\"、\"review\"、\"preprint\"。"
              },
              "indexed_in": {
                "description": "收录来源白名单（string 或 string[]），如 \"openalex\"、\"pubmed\"。"
              },
              "doi": {
                "description": "规范化小写 DOI（string 或 string[]），仅精确匹配。"
              },
              "author": {
                "description": "作者名，string 或 string[]（数组=任一命中）。"
              },
              "publication_venue_name_unified": {
                "description": "发表载体名称（期刊/会议，规范化名，支持精确匹配或模糊匹配）。"
              },
              "publication_venue_type": {
                "description": "载体类型：\"journal\"、\"conference\"、\"repository\"、\"book series\"、\"ebook platform\"、\"metadata\"、\"raidRegistry\"、\"igsnCatalog\"、\"other\"（不区分大小写）。"
              },
              "access_is_oa": {
                "description": "开放获取状态（string 或 string[]）：\"true\"、\"false\"、\"unknown\"。"
              },
              "publication_published_year": {
                "description": "发表年份，单值或区间（{\"gte\":..,\"lte\":..} / [min,max]）。"
              },
              "publication_published_date": {
                "description": "发表日期，\"YYYY[-MM[-DD]]\" 单值或区间。"
              },
              "citation_count": {
                "description": "被引次数，单值或区间。"
              },
              "influential_citation_count": {
                "description": "高影响力被引次数，单值或区间。"
              },
              "title": {
                "description": "标题精确匹配（标题检索一般更适合 search / search_metadata）。"
              },
              "primary_topic_field": {
                "description": "26 个 OpenAlex 一级学科（string 或 string[]，如 \"Computer Science\"、\"Medicine\"；也接受别名 primary_topic.field.display_name）。"
              },
              "primary_topic_subfield": {
                "description": "二级学科子领域（也接受别名 primary_topic.subfield.display_name）。"
              },
              "topics": {
                "description": "主题组合过滤：{\"logic\":\"and|or\",\"dimensions\":{\"primary_topic\":\"...\",\"primary_topic_field\":\"...\",\"primary_topic_domain\":\"Physical Sciences|Social Sciences|Health Sciences|Life Sciences\"}}；logic 省略默认 or。"
              },
              "strict_filters": {
                "type": "boolean",
                "description": "显式控制本次请求是否严格硬过滤（生产默认 true）。"
              },
              "include_missing": {
                "type": "boolean",
                "description": "设为 true 时放行过滤字段缺失/空/0 值的文档（覆盖生产默认硬过滤）。"
              },
              "doc_id": {
                "description": "强 scope 硬约束字段：命中绝不越出给定集合（不受 include_missing 影响）。\n值为 64 位小写 hex sha256（即 search / search_metadata 返回的 doc_id；仅有全文的论文才有），\nstring 或 string[]，仅 eq/in。去重后上限默认 1000，超限返回 400 SCOPE_TOO_LARGE；\n显式传空数组返回 200 空 hits（候选集为空，不退化为全局检索）。\n典型用法：先 search / search_metadata 圈定候选集合，再在集合内做受限语义检索。\n"
              }
            }
          },
          "mode": {
            "type": "string",
            "enum": [
              "fast",
              "balanced",
              "quality"
            ],
            "default": "balanced",
            "description": "fast = 仅关键词召回 (~200ms)；balanced = 混合检索 (~600ms)；quality = LLM 改写 + 混合 (~2-4s)。\n"
          }
        }
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "list_catalog",
      "description": "返回 search_metadata 所有可用字段的 catalog：字段名、类型、能否过滤/排序、\n是否默认返回、字段说明、FilterOperator 清单等。\n适用：「我该用哪个字段过滤 DOI?」「access_oa_status 有哪些可能值？」\n「`metadata_type` 的合法取值是？」\n不适用：实际查询文献，那是 search_metadata / semantic_search 的事。\n典型用法：Agent 第一次接触 Sciverse 或碰到模糊字段需求时先调一次本接口，\n把 schema 装进 working memory，后续精确构造 search_metadata 的 filters。\ninclude_sample_values=true 时返回枚举值样本（OpenSearch terms agg，缓存 24h）。",
      "parameters": {
        "type": "object",
        "properties": {
          "collection": {
            "type": "string",
            "enum": [
              "papers",
              "books",
              "authors",
              "sources",
              "patents"
            ],
            "default": "papers",
            "description": "字段 catalog 所属实体集合。papers（默认）/ books / authors / sources / patents，各 collection 字段不同。"
          },
          "include_sample_values": {
            "type": "boolean",
            "default": false,
            "description": "是否拉取 enum-like 字段的取值样本。false 仅返回静态 schema（毫秒级）；true 触发 OpenSearch terms agg（首次几百毫秒，之后 24h 走缓存）。"
          },
          "include_field_stats": {
            "type": "boolean",
            "default": false,
            "description": "是否返回字段统计（keyword 字段基数 + 数值字段 min/max/avg/p50/p95）。触发 OpenSearch 聚合，缓存 24h。"
          }
        },
        "required": []
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "list_paper_relations",
      "description": "分页返回某篇论文的引用关系完整列表。citations/references/related_works 是无界数组\n（单篇最大 34 万条），在 search_metadata 中**不可投影**，取这些列表只能用本接口。\n适用：「论文 X 引用了哪些文献」（relation=REFERENCES）、「哪些文献引用了论文 X」\n（relation=CITATIONS）、「与论文 X 相关的工作」（relation=RELATED_WORKS）。\n注意：CITATIONS（被引：谁引用了我）与 REFERENCES（参考文献：我引用了谁）方向相反。\n典型链路：先 search / search_metadata / semantic_search 拿到 unique_id，再用本接口按 relation 分页。\n两个上限（仅 CITATIONS 可能触发；REFERENCES/RELATED_WORKS 实测最大 11833/20 条）：\n关系数超 10000 返回 429；page×page_size 超 10000 返回 400。两种情况都改用\nsearch_metadata 的 filters 传 references_unique_id 反查——可深翻页并任意排序。\ntotal_count 为库内命中数（不含指向库外论文的边），与论文自身 citation_count 可能有 ±1% 差异。",
      "parameters": {
        "type": "object",
        "required": [
          "unique_id",
          "relation"
        ],
        "properties": {
          "unique_id": {
            "type": "string",
            "description": "目标论文 unique_id（如 paper:10.1038/xxx），来自 search / search_metadata / semantic_search；勿传 doc_id。"
          },
          "relation": {
            "type": "string",
            "enum": [
              "CITATIONS",
              "REFERENCES",
              "RELATED_WORKS"
            ],
            "description": "关系类型。CITATIONS=被引（谁引用了我）；REFERENCES=参考文献（我引用了谁）；RELATED_WORKS=相关工作。"
          },
          "page": {
            "type": "integer",
            "default": 1,
            "minimum": 1
          },
          "page_size": {
            "type": "integer",
            "default": 25,
            "minimum": 1,
            "maximum": 200
          },
          "sort": {
            "type": "string",
            "enum": [
              "CITATION_COUNT_DESC",
              "CITATION_COUNT_ASC"
            ],
            "description": "按被引数排序（可选）。传入时每条 item 附加 citation_count（外部项为 null）。",
            "x-en-description": "Optional sort by citation count. Attaches citation_count to each returned item (null for external records)."
          },
          "id_types": {
            "type": "array",
            "maxItems": 20,
            "items": {
              "type": "string"
            },
            "description": "id_type 白名单过滤（如 [\"sciverse\"]）；先过滤再排序与分页，并返回 raw_total_count。",
            "x-en-description": "Filter items to matching id_type values before sorting and pagination; returns raw_total_count."
          }
        }
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "read_content",
      "description": "按 Unicode 码点区间读取文献原文片段（offset/limit 均以码点计，与 Python len 一致，不是字节）。\n通常配合 search 或 semantic_search 返回的 doc_id/offset 使用，用于围绕命中片段前后扩展上下文：\n当命中结果带有正文 offset 时，建议传 offset = max(0, hit.offset - 800)、limit = 4096 精准扩窗，\n避免默认从 offset=0 读引言而漏掉正文深处证据。\n返回：UTF-8 文本片段、bytes_returned（text 的 UTF-8 字节数，仅供参考）、\nnext_offset（下一段起始码点偏移，翻页请用它而不是 bytes_returned）、是否还有后续。\n服务端行为：limit 超过 524288 时静默钳制；未传 offset 时服务端返回整篇全文并忽略 limit——\nSDK / MCP server 会自动补 offset=0、limit=4096，直接调 HTTP 时务必显式传 offset。",
      "parameters": {
        "type": "object",
        "properties": {
          "collection": {
            "type": "string",
            "enum": [
              "papers",
              "books",
              "patents"
            ],
            "default": "papers",
            "description": "正文实体；论文与图书共用默认链路（papers / books），专利必须传 patents，doc_id 来自元数据查询，不能用公开号。"
          },
          "doc_id": {
            "type": "string",
            "description": "文献 ID（来自 search / search_metadata / semantic_search）。"
          },
          "offset": {
            "type": "integer",
            "format": "int64",
            "default": 0,
            "minimum": 0,
            "description": "起始 Unicode 码点偏移。命中结果来自 search 或 semantic_search 且含 offset 时，建议用 max(0, hit.offset - 800) 围绕命中片段扩窗；默认 0。"
          },
          "limit": {
            "type": "integer",
            "format": "int64",
            "default": 4096,
            "minimum": 1,
            "maximum": 524288,
            "description": "最多返回的 Unicode 码点数。默认 4096；服务端上限 524288（超出静默钳制）。LLM 场景建议 ≤ 16384，避免撑爆上下文。"
          }
        },
        "required": [
          "doc_id"
        ]
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "get_resource",
      "description": "按文件名取文献中嵌入的图片字节流（PNG / JPG 等）。\n触发场景：read_content 返回的 Markdown 中含 `![alt](file_name)` 形式的图片占位，\nagent 需要把图给用户看时调本接口。\n入参 file_name 来自 markdown 内的 url 段（相对路径，禁止 `\\\\` 或 `..`）。\n返回：HTTP 二进制流 + image/* Content-Type。\nSDK / MCP server 包装层会做 base64 + mime 转换以便 agent 多模态使用。",
      "parameters": {
        "type": "object",
        "properties": {
          "file_name": {
            "type": "string",
            "description": "图片相对路径，来自 read_content Markdown 中的 `![alt](file_name)` 占位。禁止 `\\\\` 与 `..`，不能以 `/` 开头。"
          }
        },
        "required": [
          "file_name"
        ]
      }
    }
  }
] as const;
export const ANTHROPIC_TOOLS = [
  {
    "name": "search",
    "description": "Sciverse 统一学术检索默认首选入口。自动识别关键词、DOI、arXiv ID、完整论文标题、\n参考文献、布尔式与中英文自然语言科研问题，在结构化检索与语义片段检索间智能路由、\n自动跨版本去重并支持超时/零命中/低置信度安全回退（未补位低置信结果会标记 route.low_confidence=true）。\n覆盖论文（papers，默认）及图书、专利、作者、期刊来源五大集合。\n论文场景下支持将 publication_published_year、publication_published_date（YYYY-MM-DD 精确日期）、\ncitation_count、publication_venue_type、metadata_type、type（EQ/CONTAINS/IN）、\nindexed_in（EQ/CONTAINS/IN）、doi（EQ/IN）、language（EQ/IN）、\npublication_venue_name_unified（EQ/IN）、primary_topic.field.display_name（26 个一级学科，EQ/IN）\n与 access_is_oa（EQ/IN）过滤无损透传至语义检索，并自动做权威元数据回表硬约束核验。\n常规检索一律优先使用本工具（默认返回 compact 轻量视图与 10 条结果，保留 authors、publication_published_year、\npublication_published_date、citation_count、unique_id、doc_id、offset 与 page_no 等多跳锚点，\n语义命中可直接传入 read_content(doc_id, offset=max(0, offset-800)) 在命中片段周边扩窗）。\n按作者查论文时勿将作者姓名放进 query（query 不检索 author 字段），请留空 query 或只写主题词并配 author match 过滤；\n勿对 title 使用 FILTER_OP_MATCH（搜标题直接传 query）；\n开放式高召回调研建议使用 mode=\"rrf\"（可配 sub_queries=3）+ exclude_ids 多轮检索并结合 list_paper_relations 扩引文\n（若某预印本条目的 CITATIONS 返回 0，改查正式发表版或用 search_metadata 过滤 references_unique_id + FILTER_OP_CONTAINS）。\n仅当需要复杂多字段筛选/游标深翻页时改用 search_metadata，仅当强要求每条结果必带原始正文片段时传 mode=\"agentic\" 或改用 semantic_search。",
    "input_schema": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "query": {
          "type": "string",
          "maxLength": 2048,
          "description": "检索词、自然语言科研问题、完整论文标题、DOI、arXiv ID、参考文献条目或布尔表达式（支持 AND/OR/NOT）。纯筛选浏览可留空；注意 query 不检索 author 字段，按作者筛选请用 filters。",
          "x-en-description": "Search query — keywords, natural-language research question, exact paper title, DOI, arXiv ID, citation string, or boolean expression (AND/OR/NOT). May be omitted when filtering only; do not put author names here (use filters on author instead)."
        },
        "collection": {
          "type": "string",
          "enum": [
            "papers",
            "books",
            "patents",
            "authors",
            "sources"
          ],
          "default": "papers",
          "description": "目标实体集合：papers（默认，论文）、books（图书）、patents（专利）、authors（作者）、sources（期刊来源）。",
          "x-en-description": "Target collection — papers (default), books, patents, authors, or sources."
        },
        "year_from": {
          "type": "integer",
          "description": "起始发表年份（含，仅 collection=papers）。自动转为 publication_published_year >= year_from 且可无损透传语义通道。",
          "x-en-description": "Start publication year (inclusive, papers only). Translated to publication_published_year >= year_from and passed through to semantic retrieval."
        },
        "year_to": {
          "type": "integer",
          "description": "截止发表年份（含，仅 collection=papers）。自动转为 publication_published_year <= year_to 且可无损透传语义通道。",
          "x-en-description": "End publication year (inclusive, papers only). Translated to publication_published_year <= year_to and passed through to semantic retrieval."
        },
        "page_size": {
          "type": "integer",
          "minimum": 1,
          "maximum": 50,
          "default": 10,
          "description": "每页返回条数（1-50，Agent 默认 10）。",
          "x-en-description": "Number of results per page (1-50, default 10)."
        },
        "page": {
          "type": "integer",
          "minimum": 1,
          "default": 1,
          "description": "浅分页页码（从 1 开始）。",
          "x-en-description": "Page number (1-based)."
        },
        "mode": {
          "type": "string",
          "enum": [
            "auto",
            "rrf",
            "meta",
            "agentic"
          ],
          "default": "auto",
          "description": "路由模式：auto（默认智能双引擎路由）、rrf（双路融合高精）、meta（强制词法元数据）、agentic（强制全文语义，仅 papers）。",
          "x-en-description": "Routing mode — auto (recommended default), rrf (dual-engine fusion), meta (metadata lexical only), or agentic (semantic chunks only, papers only)."
        },
        "sub_queries": {
          "type": "integer",
          "minimum": 0,
          "maximum": 5,
          "description": "可选，仅 collection=papers 语义通道生效（0-5）；开启多路 LLM 查询改写以提升复杂科研问句召回（如 3），服务端自动放宽语义通道超时预算。",
          "x-en-description": "Optional LLM query-rewriting fan-out for semantic retrieval (0-5, papers only; e.g. 3 for complex research questions); server automatically extends the semantic timeout budget."
        },
        "response_profile": {
          "type": "string",
          "enum": [
            "compact",
            "standard"
          ],
          "default": "compact",
          "description": "响应视图档位：compact（默认，精简高信噪比，含清洗截断 snippet、去重作者、has_fulltext 标志以及语义命中时的 offset/page_no，省 Token）、standard（完整原始字段）。",
          "x-en-description": "Response profile — compact (default, token-efficient with cleaned snippet, deduped authors, has_fulltext flag, and offset/page_no on semantic hits) or standard (full raw fields)."
        },
        "max_snippet_chars": {
          "type": "integer",
          "minimum": 100,
          "maximum": 4000,
          "default": 600,
          "description": "compact 模式下单条 snippet 最大字符数（100-4000，默认 600）。",
          "x-en-description": "Maximum characters per snippet in compact mode (100-4000, default 600)."
        },
        "exclude_ids": {
          "type": "array",
          "maxItems": 200,
          "items": {
            "type": "string"
          },
          "description": "多轮追问时排除已检索过的文献标识列表（兼容 DOI、unique_id 如 paper:10.xxxx/... 或 doc_id）。",
          "x-en-description": "List of previously seen paper identifiers (DOI, unique_id, or doc_id) to exclude in multi-turn search; automatically overfetches to backfill page_size."
        },
        "indexed_in": {
          "type": "array",
          "maxItems": 32,
          "items": {
            "type": "string"
          },
          "description": "可选，限定论文收录来源白名单（仅 papers，如 [\"openalex\"]），保留双引擎智能路由。",
          "x-en-description": "Optional whitelist of paper indexing sources (papers only, e.g. [\"openalex\"]) while preserving dual-engine routing."
        },
        "filters": {
          "type": "array",
          "maxItems": 128,
          "description": "可选高级结构化过滤条件；operator 兼容标准名与简写（eq/ne/gt/gte/lt/lte/in/nin/contains/match/match_phrase）。论文场景下年份/日期/引用/venue_type/metadata_type/type/indexed_in/doi/language/精确期刊/一级学科(primary_topic.field.display_name)/access_is_oa 合法条件均可无损透传语义通道并经权威回表复核；按作者筛选用 author + match（勿把作者名写进 query），按会议简称筛选用 publication_venue_name_unified + match_phrase（勿对简称用 eq）。",
          "x-en-description": "Optional structured filters. Operator accepts both canonical names (FILTER_OP_GTE) and shorthands (eq/ne/gt/gte/lt/lte/in/nin/contains/match/match_phrase). For papers, valid filters on year, date, citations, venue_type, metadata_type, type, indexed_in, doi, language, exact venue, top-level discipline (primary_topic.field.display_name), and access_is_oa pass through to semantic search with authoritative hydration verification. Filter authors via field=\"author\" + operator=\"match\" (keep author names out of query), and venue abbreviations via field=\"publication_venue_name_unified\" + operator=\"match_phrase\" rather than \"eq\".",
          "items": {
            "type": "object",
            "required": [
              "field",
              "value"
            ],
            "additionalProperties": false,
            "properties": {
              "field": {
                "type": "string"
              },
              "operator": {
                "type": "string"
              },
              "value": {}
            }
          }
        },
        "sort": {
          "type": "array",
          "maxItems": 32,
          "description": "可选排序规则；order 兼容标准名（SORT_ORDER_DESC/ASC）与简写（desc/asc）。",
          "x-en-description": "Optional sort rules. Order accepts SORT_ORDER_DESC/SORT_ORDER_ASC or shorthands desc/asc.",
          "items": {
            "type": "object",
            "required": [
              "field"
            ],
            "additionalProperties": false,
            "properties": {
              "field": {
                "type": "string"
              },
              "order": {
                "type": "string"
              }
            }
          }
        },
        "facets": {
          "type": "array",
          "maxItems": 5,
          "description": "可选分面聚合字段列表。",
          "x-en-description": "Optional facet aggregations.",
          "items": {
            "type": "object",
            "required": [
              "field"
            ],
            "additionalProperties": false,
            "properties": {
              "field": {
                "type": "string"
              },
              "size": {
                "type": "integer",
                "minimum": 1,
                "maximum": 50,
                "default": 10
              }
            }
          }
        },
        "fields": {
          "type": "array",
          "maxItems": 128,
          "items": {
            "type": "string"
          },
          "description": "可选返回字段投影列表（如 [\"fwci\", \"concepts\"]）；compact 模式下也会保留此处显式请求的扩展字段。",
          "x-en-description": "Optional field projection list; explicitly requested extra fields are preserved even in compact mode."
        },
        "cursor": {
          "type": "string",
          "description": "可选深翻页游标（使用上页 next_cursor 原样续查，不与 page>1 共用）。",
          "x-en-description": "Optional deep pagination cursor from previous next_cursor (do not combine with page > 1)."
        }
      }
    }
  },
  {
    "name": "search_metadata",
    "description": "常规检索优先使用统一入口 search；本工具适用于复杂多字段 filters、自定义 sort、facets 分面聚合与 cursor 深翻页。按 collection 检索元数据。先用 list_catalog 查看该实体已授权字段，再填写 filters、sort、fields。按作者查论文时勿将作者姓名放入 query（query 不检索 author 字段），请留空 query 或只填主题词并配合 author FILTER_OP_MATCH；按会议/期刊简称（如 ACL、NeurIPS）筛选请用 publication_venue_name_unified + FILTER_OP_MATCH_PHRASE 或先调 list_catalog 确认规范名。支持关键词 query、allow_relaxation、游标分页和 facets；默认不加隐式排序。论文、图书与专利正文使用 read_content，语义片段检索使用 semantic_search（仅论文）。返回 results、total_count、next_cursor 与 recall；实体字段不做统一改名，作者和来源的 id 不能用于读取正文。",
    "input_schema": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "fields": {
          "type": "array",
          "maxItems": 128,
          "items": {
            "type": "string"
          },
          "description": "返回字段，须为当前collection已授权且可投影字段；省略返回默认字段集与授权交集。",
          "x-en-description": "Project authorized, projectable fields from this collection; omit for authorized defaults."
        },
        "collection": {
          "type": "string",
          "enum": [
            "papers",
            "books",
            "authors",
            "sources",
            "patents"
          ],
          "default": "papers",
          "description": "实体集合；用 list_catalog 查看对应字段权限和能力。"
        },
        "allow_relaxation": {
          "type": "boolean",
          "default": true,
          "description": "请求级自动放宽开关。false 禁止 CJK 自动放宽；true 或省略时按服务端规则决定是否放宽。",
          "x-en-description": "Request-level query relaxation toggle. Pass false to disable automatic CJK relaxation; omit or pass true to use server rules."
        },
        "query": {
          "type": "string",
          "description": "BM25 关键词，匹配当前实体已授权的可检索字段；专利包含 invention_title、abstract、claims.claim_text。留空则纯靠结构化过滤。\n普通关键词是宽松匹配（任一词命中、按相关性排序）。\n\n也支持布尔检索式：全大写 AND / OR / NOT、括号分组、引号短语；优先级\nNOT > AND > OR，相邻词隐式 AND。例如\n  (histopathology OR pathology) AND (\"deep learning\" OR \"machine learning\") AND (prognosis OR survival)\n布尔式里每个检索词都是硬条件、不做放宽——0 命中就是 0。\n- query 只放检索词：「检索式1（预后预测）」这类标签/说明也会变成必须命中的词。\n- 小写 and/or 是普通词；要检索字面量 OR（如比值比）加引号 \"OR\"。\n- 引号需与运算符同时出现才生效：只写 \"spread through air spaces\" 不带运算符时\n  按普通关键词处理；写成 \"spread through air spaces\" AND lung 才是短语精确匹配。\n- 最多 64 个检索词、括号嵌套 10 层，超限返回 400；复杂检索请拆成多次调用。\n",
          "x-en-description": "BM25 keywords over authorized searchable fields in this collection; patents use invention_title, abstract and claims.claim_text. Leave empty for\npure structured filtering. Plain keywords match loosely (any word, ranked by\nrelevance).\n\nBoolean syntax is also supported: UPPERCASE AND / OR / NOT, ( ) grouping and\n\"quoted phrases\"; precedence NOT > AND > OR, adjacent words are implicitly AND.\nExample:\n  (histopathology OR pathology) AND (\"deep learning\" OR \"machine learning\") AND (prognosis OR survival)\nIn boolean mode every term is a hard requirement and nothing is relaxed —\n0 hits means 0.\n- Put only search terms in query: labels or instructions such as\n  \"检索式1（预后预测）\" become required terms too.\n- Lowercase and/or are ordinary words; quote \"OR\" to search the literal\n  (e.g. odds ratio).\n- Quotes only take effect alongside an operator: a query that is just\n  \"spread through air spaces\" is treated as plain keywords, whereas\n  \"spread through air spaces\" AND lung is an exact phrase match.\n- Max 64 terms and 10 nesting levels (400 otherwise); split complex searches\n  into several calls.\n",
          "maxLength": 2048
        },
        "page": {
          "type": "integer",
          "default": 1,
          "minimum": 1
        },
        "page_size": {
          "type": "integer",
          "default": 25,
          "minimum": 1,
          "maximum": 50,
          "description": "每页条数。省略时为服务端默认 25（SDK / MCP 不注入默认值）；工具层上限 50。"
        },
        "freshness_boost": {
          "type": "string",
          "enum": [
            "NONE",
            "MILD",
            "STRONG"
          ],
          "default": "NONE",
          "description": "模糊搜索新鲜度加权：结果偏向新文献（仅 query 非空时生效；传排序\n（sort_by_year 非 none / sort_advanced）时被忽略，硬排优先）。\nMILD: 近 10 年加权，适合日常查文献；STRONG: 近 3 年加权，适合跟踪\n研究方向 / 追最新进展。与 impact_boost / language_affinity 可叠加\n（均为乘法因子）。boost 生效时为浅翻页：不产 next_cursor、不支持\ncursor 深翻页。\n"
        },
        "impact_boost": {
          "type": "string",
          "enum": [
            "NONE",
            "MILD",
            "STRONG"
          ],
          "default": "NONE",
          "description": "模糊搜索影响力加权：高被引文献在保留相关性的前提下上浮（仅 query\n非空时生效；传排序时被忽略）。MILD: 轻度上浮，相关性仍主导；\nSTRONG: 明显偏向高被引。引用因子有界、零被引中性（不会归零）。\n与 freshness_boost / language_affinity 可叠加；boost 生效时为浅翻页。\n"
        },
        "language_affinity": {
          "type": "string",
          "enum": [
            "NONE",
            "MILD",
            "STRONG"
          ],
          "default": "NONE",
          "description": "模糊搜索语言亲和加权：非 query 语言的结果降序、但不排除（仅 query\n非空时生效；传排序时被忽略）。目标语言由服务端从 query 文本判定\n（假名→ja / 谚文→ko / 汉字→zh / 拉丁→en，其他书写系统不生效）；\n语言未知的文献保持中性不降权。MILD: 非目标语言 ×0.5，跨语言强相关\n结果仍可上浮；STRONG: ×0.2，几乎只看目标语言。与 freshness_boost /\nimpact_boost / type_boost 可叠加；boost 生效时为浅翻页。要硬排除某语言请改用\nfilters 的 language 字段（如 {\"field\":\"language\",\"value\":\"en\"}，\n软硬两层语义不同：本参数只调序，filter 直接排除）。\n"
        },
        "type_boost": {
          "type": "string",
          "enum": [
            "NONE",
            "MILD",
            "STRONG"
          ],
          "default": "MILD",
          "description": "模糊搜索文献类型分级加权（仅 collection=papers、query 非空、未传 sort、未传 cursor 且 filters 未显式限定 type 时生效）。默认 MILD：压制撤稿/勘误/非正文噪音并轻度偏好核心学术论文；需要纯 BM25 或 cursor 深翻页时请显式传 NONE。可与 freshness_boost / impact_boost / language_affinity 叠加。",
          "x-en-description": "Publication-type soft ranking boost for papers when query is non-empty and no sort/cursor/type filter is set. Defaults to MILD (demotes retractions/paratext/errata while slightly preferring peer-reviewed articles). Pass NONE for pure BM25 or cursor deep pagination."
        },
        "filters": {
          "type": "array",
          "description": "按当前实体 catalog 的字段能力填写。",
          "items": {
            "type": "object",
            "required": [
              "field",
              "operator",
              "value"
            ],
            "properties": {
              "field": {
                "type": "string"
              },
              "operator": {
                "type": "string",
                "description": "过滤操作符。MATCH（分词模糊）适用于 author、keywords（输入 \"Hinton\" 命中 \"Geoffrey Hinton\"）； MATCH_PHRASE（短语模糊）适用于 publication_venue_name_unified，整词连续匹配（\"Nature\" 命中 \"Nature Communications\"；非前缀匹配，\"Nature Comm\" 不会命中）； doi 用 EQ，服务端归一化（去 doi.org 前缀+转小写）后精确匹配。MATCH/MATCH_PHRASE 仅对配了 text 子字段的字段有效。",
                "enum": [
                  "FILTER_OP_EQ",
                  "FILTER_OP_NE",
                  "FILTER_OP_GT",
                  "FILTER_OP_GTE",
                  "FILTER_OP_LT",
                  "FILTER_OP_LTE",
                  "FILTER_OP_IN",
                  "FILTER_OP_NIN",
                  "FILTER_OP_CONTAINS",
                  "FILTER_OP_MATCH",
                  "FILTER_OP_MATCH_PHRASE"
                ],
                "default": "FILTER_OP_EQ"
              },
              "value": {}
            },
            "additionalProperties": false
          },
          "maxItems": 128
        },
        "sort": {
          "type": "array",
          "description": "按当前实体 catalog 的字段能力填写。",
          "items": {
            "type": "object",
            "required": [
              "field",
              "order"
            ],
            "properties": {
              "field": {
                "type": "string"
              },
              "order": {
                "type": "string",
                "enum": [
                  "SORT_ORDER_DESC",
                  "SORT_ORDER_ASC"
                ],
                "default": "SORT_ORDER_DESC"
              }
            },
            "additionalProperties": false
          },
          "maxItems": 32
        },
        "cursor": {
          "type": "string",
          "description": "使用上页 next_cursor 原样续查，保持查询条件不变；不与 page>1 共用。"
        },
        "facets": {
          "type": "array",
          "maxItems": 5,
          "items": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "field"
            ],
            "properties": {
              "field": {
                "type": "string"
              },
              "size": {
                "type": "integer",
                "minimum": 1,
                "maximum": 50,
                "default": 10
              }
            }
          }
        }
      }
    }
  },
  {
    "name": "semantic_search",
    "description": "常规检索优先使用统一入口 search；仅当强要求直接返回论文原始正文切片（chunk）时使用本工具。\n自然语言语义检索，返回相关文献片段（chunk）用于 RAG 回答。\n适用：「Transformer 注意力机制如何工作？」「最新的蛋白质折叠预测方法有哪些？」\n不适用：精确字段过滤 → search_metadata；取完整原文 → read_content。\n返回：相关 chunk 列表，每条含 chunk_id/doc_id/abstract/chunk/score/title/offset。\n典型链路：semantic_search → 选取 chunk → read_content(doc_id, offset)。",
    "input_schema": {
      "type": "object",
      "required": [
        "query"
      ],
      "properties": {
        "query": {
          "type": "string",
          "minLength": 1,
          "maxLength": 4096,
          "description": "自然语言查询，1-200 字最佳。"
        },
        "top_k": {
          "type": "integer",
          "default": 10,
          "minimum": 1,
          "maximum": 100,
          "description": "返回命中条数上限，合法 1-100（服务端校验，超出报 400）。\n线上默认启用两阶段篇级去重（FINAL_PAPER_CAP=1）：最终每篇论文占 1 个主坑位，\n同论文次优正文切片折叠进 extra_chunks（窄 doc_id 硬 scope 自动豁免）；\n如需单篇论文返回多条独立切片，可显式传 max_chunks_per_paper。\n",
          "x-en-description": "Maximum number of hits to return (1-100). Production enables two-stage paper-level\ndeduplication by default (FINAL_PAPER_CAP=1): one primary hit per paper with\nsecondary passages folded into extra_chunks (relaxed automatically for narrow\ndoc_id scopes, or override via max_chunks_per_paper).\n"
        },
        "expand_neighbors": {
          "type": "boolean",
          "description": "可选：是否对最终 Top-K 命中拼接相邻切片（chunk_no±1）以补全上下文；省略时遵循服务端默认配置。",
          "x-en-description": "Optional toggle to concatenate adjacent chunks (chunk_no ± 1) around each final Top-K hit for richer context."
        },
        "max_chunks_per_paper": {
          "type": "integer",
          "minimum": 0,
          "description": "可选：最终输出中单篇论文最多返回的独立切片数（0 表示不限，1 表示强制每篇论文 1 条并折叠次优切片到 extra_chunks）；省略时遵循服务端 FINAL_PAPER_CAP。",
          "x-en-description": "Optional per-paper cap in final output (0 = unlimited, 1 = one hit per paper with secondary chunks folded into extra_chunks)."
        },
        "source_types": {
          "type": "array",
          "items": {
            "type": "string",
            "enum": [
              "web",
              "pdf"
            ]
          }
        },
        "filters": {
          "type": "object",
          "description": "结构化过滤（可选）。在召回阶段与语义检索同时生效（ES+Milvus 双引擎下推，\n不是结果后过滤）；多个字段之间 AND，同一字段传数组时数组内 OR。\n生产默认启用严格硬过滤（SEARCH_STRICT_FILTERS_DEFAULT=true）：缺失/空/0 值文档不放行；\n如需局部放宽以保留元数据缺失文档，可在 filters 中显式传 \"include_missing\": true。\n数值/日期字段支持区间：{\"gte\":2020,\"lte\":2025} 或 [min,max]（null 表示一侧不限）；\n日期接受 YYYY / YYYY-MM / YYYY-MM-DD。\n实际可用字段受账号字段权限约束；未知字段服务端返回 400。\n例：{\"author\":[\"Hinton\"],\"publication_published_year\":{\"gte\":2023},\n    \"primary_topic_field\":\"Computer Science\",\"access_is_oa\":\"true\"}\n",
          "x-en-description": "Optional recall-time structured filters pushed down to both OpenSearch and Milvus\n(AND across fields, OR within same-field arrays). Production defaults to strict\nhard filtering (missing/empty metadata values are excluded; pass\n\"include_missing\": true inside filters only when you explicitly want soft fallback).\nNumeric/date fields accept {\"gte\":..,\"lte\":..} or [min,max].\n",
          "properties": {
            "lang": {
              "description": "语言代码，如 \"en\"、\"zh\"；也接受别名 language。"
            },
            "metadata_type": {
              "description": "资源类型，仅单值：\"paper\" 或 \"ebook\"。"
            },
            "type": {
              "description": "文献类型（string 或 string[]），如 \"article\"、\"review\"、\"preprint\"。"
            },
            "indexed_in": {
              "description": "收录来源白名单（string 或 string[]），如 \"openalex\"、\"pubmed\"。"
            },
            "doi": {
              "description": "规范化小写 DOI（string 或 string[]），仅精确匹配。"
            },
            "author": {
              "description": "作者名，string 或 string[]（数组=任一命中）。"
            },
            "publication_venue_name_unified": {
              "description": "发表载体名称（期刊/会议，规范化名，支持精确匹配或模糊匹配）。"
            },
            "publication_venue_type": {
              "description": "载体类型：\"journal\"、\"conference\"、\"repository\"、\"book series\"、\"ebook platform\"、\"metadata\"、\"raidRegistry\"、\"igsnCatalog\"、\"other\"（不区分大小写）。"
            },
            "access_is_oa": {
              "description": "开放获取状态（string 或 string[]）：\"true\"、\"false\"、\"unknown\"。"
            },
            "publication_published_year": {
              "description": "发表年份，单值或区间（{\"gte\":..,\"lte\":..} / [min,max]）。"
            },
            "publication_published_date": {
              "description": "发表日期，\"YYYY[-MM[-DD]]\" 单值或区间。"
            },
            "citation_count": {
              "description": "被引次数，单值或区间。"
            },
            "influential_citation_count": {
              "description": "高影响力被引次数，单值或区间。"
            },
            "title": {
              "description": "标题精确匹配（标题检索一般更适合 search / search_metadata）。"
            },
            "primary_topic_field": {
              "description": "26 个 OpenAlex 一级学科（string 或 string[]，如 \"Computer Science\"、\"Medicine\"；也接受别名 primary_topic.field.display_name）。"
            },
            "primary_topic_subfield": {
              "description": "二级学科子领域（也接受别名 primary_topic.subfield.display_name）。"
            },
            "topics": {
              "description": "主题组合过滤：{\"logic\":\"and|or\",\"dimensions\":{\"primary_topic\":\"...\",\"primary_topic_field\":\"...\",\"primary_topic_domain\":\"Physical Sciences|Social Sciences|Health Sciences|Life Sciences\"}}；logic 省略默认 or。"
            },
            "strict_filters": {
              "type": "boolean",
              "description": "显式控制本次请求是否严格硬过滤（生产默认 true）。"
            },
            "include_missing": {
              "type": "boolean",
              "description": "设为 true 时放行过滤字段缺失/空/0 值的文档（覆盖生产默认硬过滤）。"
            },
            "doc_id": {
              "description": "强 scope 硬约束字段：命中绝不越出给定集合（不受 include_missing 影响）。\n值为 64 位小写 hex sha256（即 search / search_metadata 返回的 doc_id；仅有全文的论文才有），\nstring 或 string[]，仅 eq/in。去重后上限默认 1000，超限返回 400 SCOPE_TOO_LARGE；\n显式传空数组返回 200 空 hits（候选集为空，不退化为全局检索）。\n典型用法：先 search / search_metadata 圈定候选集合，再在集合内做受限语义检索。\n"
            }
          }
        },
        "mode": {
          "type": "string",
          "enum": [
            "fast",
            "balanced",
            "quality"
          ],
          "default": "balanced",
          "description": "fast = 仅关键词召回 (~200ms)；balanced = 混合检索 (~600ms)；quality = LLM 改写 + 混合 (~2-4s)。\n"
        }
      }
    }
  },
  {
    "name": "list_catalog",
    "description": "返回 search_metadata 所有可用字段的 catalog：字段名、类型、能否过滤/排序、\n是否默认返回、字段说明、FilterOperator 清单等。\n适用：「我该用哪个字段过滤 DOI?」「access_oa_status 有哪些可能值？」\n「`metadata_type` 的合法取值是？」\n不适用：实际查询文献，那是 search_metadata / semantic_search 的事。\n典型用法：Agent 第一次接触 Sciverse 或碰到模糊字段需求时先调一次本接口，\n把 schema 装进 working memory，后续精确构造 search_metadata 的 filters。\ninclude_sample_values=true 时返回枚举值样本（OpenSearch terms agg，缓存 24h）。",
    "input_schema": {
      "type": "object",
      "properties": {
        "collection": {
          "type": "string",
          "enum": [
            "papers",
            "books",
            "authors",
            "sources",
            "patents"
          ],
          "default": "papers",
          "description": "字段 catalog 所属实体集合。papers（默认）/ books / authors / sources / patents，各 collection 字段不同。"
        },
        "include_sample_values": {
          "type": "boolean",
          "default": false,
          "description": "是否拉取 enum-like 字段的取值样本。false 仅返回静态 schema（毫秒级）；true 触发 OpenSearch terms agg（首次几百毫秒，之后 24h 走缓存）。"
        },
        "include_field_stats": {
          "type": "boolean",
          "default": false,
          "description": "是否返回字段统计（keyword 字段基数 + 数值字段 min/max/avg/p50/p95）。触发 OpenSearch 聚合，缓存 24h。"
        }
      },
      "required": []
    }
  },
  {
    "name": "list_paper_relations",
    "description": "分页返回某篇论文的引用关系完整列表。citations/references/related_works 是无界数组\n（单篇最大 34 万条），在 search_metadata 中**不可投影**，取这些列表只能用本接口。\n适用：「论文 X 引用了哪些文献」（relation=REFERENCES）、「哪些文献引用了论文 X」\n（relation=CITATIONS）、「与论文 X 相关的工作」（relation=RELATED_WORKS）。\n注意：CITATIONS（被引：谁引用了我）与 REFERENCES（参考文献：我引用了谁）方向相反。\n典型链路：先 search / search_metadata / semantic_search 拿到 unique_id，再用本接口按 relation 分页。\n两个上限（仅 CITATIONS 可能触发；REFERENCES/RELATED_WORKS 实测最大 11833/20 条）：\n关系数超 10000 返回 429；page×page_size 超 10000 返回 400。两种情况都改用\nsearch_metadata 的 filters 传 references_unique_id 反查——可深翻页并任意排序。\ntotal_count 为库内命中数（不含指向库外论文的边），与论文自身 citation_count 可能有 ±1% 差异。",
    "input_schema": {
      "type": "object",
      "required": [
        "unique_id",
        "relation"
      ],
      "properties": {
        "unique_id": {
          "type": "string",
          "description": "目标论文 unique_id（如 paper:10.1038/xxx），来自 search / search_metadata / semantic_search；勿传 doc_id。"
        },
        "relation": {
          "type": "string",
          "enum": [
            "CITATIONS",
            "REFERENCES",
            "RELATED_WORKS"
          ],
          "description": "关系类型。CITATIONS=被引（谁引用了我）；REFERENCES=参考文献（我引用了谁）；RELATED_WORKS=相关工作。"
        },
        "page": {
          "type": "integer",
          "default": 1,
          "minimum": 1
        },
        "page_size": {
          "type": "integer",
          "default": 25,
          "minimum": 1,
          "maximum": 200
        },
        "sort": {
          "type": "string",
          "enum": [
            "CITATION_COUNT_DESC",
            "CITATION_COUNT_ASC"
          ],
          "description": "按被引数排序（可选）。传入时每条 item 附加 citation_count（外部项为 null）。",
          "x-en-description": "Optional sort by citation count. Attaches citation_count to each returned item (null for external records)."
        },
        "id_types": {
          "type": "array",
          "maxItems": 20,
          "items": {
            "type": "string"
          },
          "description": "id_type 白名单过滤（如 [\"sciverse\"]）；先过滤再排序与分页，并返回 raw_total_count。",
          "x-en-description": "Filter items to matching id_type values before sorting and pagination; returns raw_total_count."
        }
      }
    }
  },
  {
    "name": "read_content",
    "description": "按 Unicode 码点区间读取文献原文片段（offset/limit 均以码点计，与 Python len 一致，不是字节）。\n通常配合 search 或 semantic_search 返回的 doc_id/offset 使用，用于围绕命中片段前后扩展上下文：\n当命中结果带有正文 offset 时，建议传 offset = max(0, hit.offset - 800)、limit = 4096 精准扩窗，\n避免默认从 offset=0 读引言而漏掉正文深处证据。\n返回：UTF-8 文本片段、bytes_returned（text 的 UTF-8 字节数，仅供参考）、\nnext_offset（下一段起始码点偏移，翻页请用它而不是 bytes_returned）、是否还有后续。\n服务端行为：limit 超过 524288 时静默钳制；未传 offset 时服务端返回整篇全文并忽略 limit——\nSDK / MCP server 会自动补 offset=0、limit=4096，直接调 HTTP 时务必显式传 offset。",
    "input_schema": {
      "type": "object",
      "properties": {
        "collection": {
          "type": "string",
          "enum": [
            "papers",
            "books",
            "patents"
          ],
          "default": "papers",
          "description": "正文实体；论文与图书共用默认链路（papers / books），专利必须传 patents，doc_id 来自元数据查询，不能用公开号。"
        },
        "doc_id": {
          "type": "string",
          "description": "文献 ID（来自 search / search_metadata / semantic_search）。"
        },
        "offset": {
          "type": "integer",
          "format": "int64",
          "default": 0,
          "minimum": 0,
          "description": "起始 Unicode 码点偏移。命中结果来自 search 或 semantic_search 且含 offset 时，建议用 max(0, hit.offset - 800) 围绕命中片段扩窗；默认 0。"
        },
        "limit": {
          "type": "integer",
          "format": "int64",
          "default": 4096,
          "minimum": 1,
          "maximum": 524288,
          "description": "最多返回的 Unicode 码点数。默认 4096；服务端上限 524288（超出静默钳制）。LLM 场景建议 ≤ 16384，避免撑爆上下文。"
        }
      },
      "required": [
        "doc_id"
      ]
    }
  },
  {
    "name": "get_resource",
    "description": "按文件名取文献中嵌入的图片字节流（PNG / JPG 等）。\n触发场景：read_content 返回的 Markdown 中含 `![alt](file_name)` 形式的图片占位，\nagent 需要把图给用户看时调本接口。\n入参 file_name 来自 markdown 内的 url 段（相对路径，禁止 `\\\\` 或 `..`）。\n返回：HTTP 二进制流 + image/* Content-Type。\nSDK / MCP server 包装层会做 base64 + mime 转换以便 agent 多模态使用。",
    "input_schema": {
      "type": "object",
      "properties": {
        "file_name": {
          "type": "string",
          "description": "图片相对路径，来自 read_content Markdown 中的 `![alt](file_name)` 占位。禁止 `\\\\` 与 `..`，不能以 `/` 开头。"
        }
      },
      "required": [
        "file_name"
      ]
    }
  }
] as const;
