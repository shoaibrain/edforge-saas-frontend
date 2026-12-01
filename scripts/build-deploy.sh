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

echo "==> Running turbo build (shell and its workspace packages)..."
cd "$REPO_ROOT"
pnpm turbo build --concurrency=1 --filter=@edforge/shell...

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

echo "==> Build complete. Output integrity verified."
