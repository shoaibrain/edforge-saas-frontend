#!/usr/bin/env bash
# Run a whole gate locally, step by step, the way Cloud Build does: `pnpm gate:ci pr|uat|release`.
# Each step's log goes to $CI_CAPTURE_DIR (default /tmp/edforge-ci); the summary is the same report
# the build posts on a PR (without posting).
set -uo pipefail
cd "$(dirname "$0")/../.."
export TIER="${1:?usage: pnpm gate:ci pr|uat|release}"
export CI_CAPTURE_DIR="${CI_CAPTURE_DIR:-/tmp/edforge-ci}"
[[ "$TIER" == "release" ]] && export BASE_BRANCH="${BASE_BRANCH:-main}"
[[ "$TIER" == "pr" ]] && export BASE_BRANCH="${BASE_BRANCH:-uat}"
rm -rf "$CI_CAPTURE_DIR" && mkdir -p "$CI_CAPTURE_DIR"
for step in static must-never-break vitest e2e constitution; do
  bash scripts/ci/gate-capture.sh "$step" -- bash scripts/ci/gate.sh "$step"
done
bash scripts/ci/gate-capture.sh ci-scripts -- python3 -I scripts/ci/test_failure_report.py
EXPECTED_GATES=static,must-never-break,vitest,e2e,constitution,ci-scripts python3 -I scripts/ci/failure_report.py
