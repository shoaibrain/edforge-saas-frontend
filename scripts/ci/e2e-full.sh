#!/usr/bin/env bash
# Playwright full regression for Cloud Build (cloudbuild.yaml, _RUN_E2E=true).
set -euo pipefail
bash scripts/build-deploy.sh
pnpm bundle:budget
node scripts/e2e/serve-output.mjs output 3000 &
SERVER_PID=$!
trap 'kill "$SERVER_PID" 2>/dev/null || true' EXIT
npx wait-on http://localhost:3000 --timeout 120000
pnpm test:e2e:full
