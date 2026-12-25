#!/usr/bin/env bash
#
# Vercel build: one Rsbuild SPA. The shell bundles the academics, people and
# finance apps as lazy route chunks, so its dist is the whole site.
#
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUTPUT_DIR="$REPO_ROOT/output"

rm -rf "$OUTPUT_DIR"
mkdir -p "$OUTPUT_DIR"

# The mocked build (design captures, e2e) treats the sample school as an internal tenant; a real-API build never does.
CAPTURE_TURBO_FLAGS=""
eval "$(node "$REPO_ROOT/scripts/capture-flags.mjs" env)"

echo "==> Running turbo build (shell and its workspace packages)..."
cd "$REPO_ROOT"
pnpm turbo build --concurrency=1 --filter=@edforge/shell... ${CAPTURE_TURBO_FLAGS:-}

echo "==> Copying shell..."
cp -r "$REPO_ROOT/apps/shell/dist/"* "$OUTPUT_DIR/"

echo "==> Verifying output..."
if [ ! -f "$OUTPUT_DIR/index.html" ]; then
  echo "  FATAL: Missing index.html"
  exit 1
fi
if [ -n "$(find "$OUTPUT_DIR" -name remoteEntry.js -print -quit)" ] || [ -d "$OUTPUT_DIR/remotes" ]; then
  echo "  FATAL: Module Federation output found; the site is a single SPA"
  exit 1
fi

# The service worker (S1-17): present, self-contained, and carrying this build's id.
if [ ! -f "$OUTPUT_DIR/sw.js" ]; then
  echo "  FATAL: Missing sw.js"
  exit 1
fi
SW_BUILD_ID="${VERCEL_GIT_COMMIT_SHA:-${COMMIT_SHA:-}}"
SW_BUILD_ID="${SW_BUILD_ID:0:12}"
if [ -n "$SW_BUILD_ID" ] && ! grep -q "$SW_BUILD_ID" "$OUTPUT_DIR/sw.js"; then
  echo "  FATAL: sw.js does not carry build id $SW_BUILD_ID"
  exit 1
fi
if [ "${SW_KILL:-}" = "1" ]; then
  echo "  SW_KILL=1: sw.js is the self-unregistering worker"
fi

node "$REPO_ROOT/scripts/check-internal-ids-hidden.mjs" "$OUTPUT_DIR"
node "$REPO_ROOT/scripts/capture-flags.mjs" check "$OUTPUT_DIR"
node "$REPO_ROOT/scripts/capture-flags.mjs" note "$OUTPUT_DIR"

echo "==> Build complete. Output integrity verified."
