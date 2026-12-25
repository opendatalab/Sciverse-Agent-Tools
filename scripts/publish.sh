#!/usr/bin/env bash
# semantic-release publishCmd：发 PyPI / npm / ClawHub。
#
# 调用：`bash scripts/publish.sh <version>`
# CWD：repo 根。
#
# 设计为完全幂等（idempotent）：脚本任意 step 失败后重跑都安全 ——
# 已发的包 skip、已 push 的 tag 不重复打。详见各 step 内的注释。
#
# 顺序：
#   1. PyPI 包 sciverse                         (twine)
#   2. npm 包 sciverse                          (npm publish, OIDC Trusted Publishing)
#   3. npm 包 sciverse-mcp-server               (npm publish, OIDC Trusted Publishing)
#   4. ClawHub skill sciverse-academic-retrieval (clawhub skill publish)
#
# 所需 GitHub Actions 配置：
#   Secrets（在 repo Settings 配）：
#     PYPI_API_TOKEN    — PyPI 上传 token
#     CLAWHUB_TOKEN     — ClawHub publish token
#   npm Trusted Publishing（在 npmjs.com 两个包的 Settings → Trusted Publisher 配，
#   绑定本 repo + release.yml，无需长期 NPM_TOKEN、不会过期；workflow 需声明
#   `permissions: { id-token: write }` 且 npm >= 11.5.1）。
#   本地应急手动发包时，若显式设置环境变量 NPM_TOKEN，则自动回退到 token 模式。
#
# 失败行为：set -e 任一步失败立即退出，semantic-release 整体 fail，
# 留下 next release notes 草稿但不创建 GitHub Release / 不打 tag。
# 该版本号会"卡住"——下次再合 main 时如果还有未发版改动，会算成
# next version + 0.1（patch）继续尝试。
set -euo pipefail

VERSION="${1:?usage: publish.sh <version>}"
# npx 运行 semantic-release@24 时，其依赖 @semantic-release/npm 会把旧版 npm@10
# 塞到 PATH 最前面，覆盖宿主 Node 24 自带的 npm >= 11.5.1，导致 OIDC 校验失败。
# 优先解析与当前 node 同目录的 npm 二进制，确保始终使用宿主 npm 11+。
if [ -z "${NPM_BIN:-}" ]; then
  NODE_DIR="$(dirname "$(command -v node)")"
  if [ -x "${NODE_DIR}/npm" ]; then
    NPM_BIN="${NODE_DIR}/npm"
  else
    NPM_BIN="npm"
  fi
fi
echo "================================="
echo "Publishing Sciverse-Agent-Tools v${VERSION}"
echo "================================="

# 工具：检查 npm 上某版本是否已发过
npm_version_exists() {
  local pkg="$1" ver="$2"
  "${NPM_BIN}" view "${pkg}@${ver}" version --registry=https://registry.npmjs.org 2>/dev/null \
    | grep -q "^${ver}$"
}

# 工具：校验 GitHub Actions OIDC 环境及 npm CLI 版本（Trusted Publishing 需要 >= 11.5.1）
npm_assert_oidc_ready() {
  if [ -z "${ACTIONS_ID_TOKEN_REQUEST_URL:-}" ] || [ -z "${ACTIONS_ID_TOKEN_REQUEST_TOKEN:-}" ]; then
    echo "  ✗ 未检测到 GitHub Actions OIDC 环境（ACTIONS_ID_TOKEN_REQUEST_URL / TOKEN 缺失）。" >&2
    echo "    请确认 workflow 已声明 'permissions: { id-token: write }'，或在本地应急发包时显式传入 NPM_TOKEN。" >&2
    exit 1
  fi
  local npm_ver
  npm_ver=$("${NPM_BIN}" --version)
  if ! node -e '
    const [maj, min, pat] = process.argv[1].split("-")[0].split(".").map(Number);
    const ok = maj > 11 || (maj === 11 && (min > 5 || (min === 5 && pat >= 1)));
    process.exit(ok ? 0 : 1);
  ' "${npm_ver}"; then
    echo "  ✗ npm Trusted Publishing (OIDC) 需要 npm >= 11.5.1，当前为 ${npm_ver}（${NPM_BIN}）。" >&2
    echo "    请在 workflow 中使用 Node 24+ 或先执行 'npm install -g npm@latest'。" >&2
    exit 1
  fi
  echo "  ✓ Using npm Trusted Publishing (OIDC), npm v${npm_ver} (${NPM_BIN})"
}

# 工具：发布单个 npm 包。
# 默认走 OIDC Trusted Publishing（无长期 token、不会过期，npm 11 自动附带 provenance；
# 注意 OIDC 不支持 `npm whoami`，短期凭据仅在 `npm publish` 时按包动态签发）。
# 若显式传入 NPM_TOKEN（本地应急发包），则回退到 token 模式并先做 whoami 预检。
npm_publish_pkg() {
  local pkg="$1" ver="$2"
  if npm_version_exists "${pkg}" "${ver}"; then
    echo "  ${pkg}@${ver} already on npm, skipping"
    return 0
  fi

  if [ -n "${NPM_TOKEN:-}" ]; then
    echo "  Using explicit NPM_TOKEN (local/fallback mode)"
    echo "//registry.npmjs.org/:_authToken=${NPM_TOKEN}" > .npmrc
    local who
    who=$("${NPM_BIN}" whoami --registry=https://registry.npmjs.org 2>&1) || {
      rm -f .npmrc
      echo "  ✗ NPM auth check failed: ${who}" >&2
      echo "    NPM_TOKEN 可能过期/被吊销/类型不对（2FA 账号需 Granular Access token）。" >&2
      exit 1
    }
    echo "  ✓ NPM authed as: ${who}"
    if ! "${NPM_BIN}" publish --access public --registry=https://registry.npmjs.org; then
      rm -f .npmrc
      exit 1
    fi
    rm -f .npmrc
  else
    npm_assert_oidc_ready
    # 避免残留 .npmrc 或 NODE_AUTH_TOKEN 等环境变量覆盖/干扰 npm 11 OIDC 自动握手
    rm -f .npmrc
    (
      unset NODE_AUTH_TOKEN NPM_TOKEN npm_config__authToken NPM_CONFIG__AUTHTOKEN
      "${NPM_BIN}" publish --access public --registry=https://registry.npmjs.org
    )
  fi
}

# ---- 1. PyPI ----
echo "[1/4] PyPI: sciverse"
cd packages/python
uv pip install --quiet build twine
uv build
# `--skip-existing` 让 PyPI 已发同版本时静默跳过（不算失败）
uv run twine upload --skip-existing --non-interactive \
  --username __token__ --password "${PYPI_API_TOKEN}" \
  dist/*
cd ../..

# ---- 2. npm sciverse ----
echo "[2/4] npm: sciverse"
cd packages/typescript
"${NPM_BIN}" run build
npm_publish_pkg "sciverse" "${VERSION}"
cd ../..

# ---- 3. npm sciverse-mcp-server ----
echo "[3/4] npm: sciverse-mcp-server"
cd packages/mcp
"${NPM_BIN}" run build
npm_publish_pkg "sciverse-mcp-server" "${VERSION}"
cd ../..

# ---- 4. ClawHub skill ----
echo "[4/4] ClawHub: sciverse-academic-retrieval"
# 预装 clawhub CLI 到一个绝对路径，避免后续 `npx clawhub` 在某些 npm
# 版本上把 'clawhub@latest' 当成命令名查 PATH 而不是包名（GitHub
# Actions ubuntu runner 上 npm 11 行为）。
echo "Installing clawhub CLI..."
"${NPM_BIN}" install --global --no-audit --no-fund clawhub@latest
CLAWHUB_BIN="$(command -v clawhub)"
if [ -z "${CLAWHUB_BIN}" ]; then
  echo "ClawHub CLI install failed" >&2
  exit 1
fi
echo "  clawhub at: ${CLAWHUB_BIN}"

# ClawHub CLI 不读 env，必须先 login 写本地 config
# 重试 3 次（CI runner 出口偶发不稳）
for i in 1 2 3; do
  if "${CLAWHUB_BIN}" login --token "${CLAWHUB_TOKEN}"; then
    echo "ClawHub login OK (attempt $i)"
    break
  fi
  if [ "$i" = "3" ]; then
    echo "ClawHub login failed after 3 attempts" >&2
    exit 1
  fi
  echo "Login attempt $i failed, retrying in 10s..."
  sleep 10
done

# 复制到非 git 目录避免 CLI 嗅探 .git remote
cp -r clawhub /tmp/sciverse-academic-retrieval
cd /tmp/sciverse-academic-retrieval

for i in 1 2 3; do
  # 捕获 stderr 以便识别 "already exists" 类错误
  if OUTPUT=$("${CLAWHUB_BIN}" skill publish . \
       --owner sciverse \
       --slug academic-retrieval \
       --version "${VERSION}" \
       --name "sciverse academic retrieval" 2>&1); then
    echo "${OUTPUT}"
    echo "ClawHub publish OK (attempt $i)"
    break
  fi
  echo "${OUTPUT}"
  # idempotent：版本已发过算成功（重跑 publish.sh 不阻塞）
  if echo "${OUTPUT}" | grep -qi "already exists\|version exists\|duplicate"; then
    echo "ClawHub: ${VERSION} already published, skipping"
    break
  fi
  if [ "$i" = "3" ]; then
    echo "ClawHub publish failed after 3 attempts" >&2
    exit 1
  fi
  echo "Publish attempt $i failed, retrying in 10s..."
  sleep 10
done

echo "================================="
echo "All 4 packages published @ v${VERSION}"
echo "================================="
