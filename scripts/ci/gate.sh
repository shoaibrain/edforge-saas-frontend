#!/usr/bin/env bash
# One CI gate step for one tier. Cloud Build runs each step through gate-capture.sh;
# locally: `TIER=pr bash scripts/ci/gate.sh static` (or `pnpm gate:ci <tier>` for every step).
#
# Tiers (scripts/ci/README.md):
#   pr       Gate 1: a PR into uat. Fast: changed-line design lint, affected tests, must-never-break.
#   uat      Gate 2: each merge into uat. Full suite, bundle budget, smoke + role sidebars.
#   release  Gate 3: the uat -> main PR. Gate 2 plus the constitution: dead code, shared-types pin,
#            no mocks in the bundle, compliance, release notes, landing-page parity.
# TIER is set by the trigger (_TIER), else derived: a PR into main is release, a PR into any other
# branch is pr, a push to uat is uat. Anything unknown runs as uat, never weaker.
#
# Steps: static | must-never-break | vitest | e2e | guard-e2e | constitution
set -euo pipefail
cd "$(dirname "$0")/../.."
step="${1:?usage: gate.sh static|must-never-break|vitest|e2e|guard-e2e|constitution}"

tier="${TIER:-}"
if [[ -z "$tier" ]]; then
  if [[ "${BASE_BRANCH:-}" == "main" ]]; then tier=release
  elif [[ -n "${BASE_BRANCH:-}" ]]; then tier=pr
  else tier=uat
  fi
fi
case "$tier" in pr|uat|release) ;; *) echo "gate: unknown tier $tier" >&2; exit 2 ;; esac
echo "gate: step $step, tier $tier (base ${BASE_BRANCH:-none}, branch ${BRANCH:-none})"
corepack enable >/dev/null 2>&1 || true

# The branch a PR is measured against. A tarball checkout has no .git: then changed-line checks
# fall back to their whole-repo form (stronger, slower), never to nothing.
base_ref() {
  local want="${BASE_BRANCH:-uat}"
  [[ -d .git ]] || return 1
  git rev-parse --verify -q "origin/$want" >/dev/null && { echo "origin/$want"; return 0; }
  git fetch --no-tags --depth=1000 origin "$want:refs/remotes/origin/$want" >/dev/null 2>&1 && { echo "origin/$want"; return 0; }
  return 1
}

e2e_env() {
  export VITE_COGNITO_USER_POOL_ID=us-west-2_e2e000 VITE_COGNITO_CLIENT_ID=e2eclient000 VITE_COGNITO_DOMAIN=e2e.auth.local \
    VITE_COGNITO_REGION=us-west-2 VITE_REDIRECT_SIGN_IN=http://localhost:3000/ VITE_REDIRECT_SIGN_OUT=http://localhost:3000/ \
    VITE_API_URL=http://localhost:9999 PLAYWRIGHT_BASE_URL=http://localhost:3000 CI="${CI:-1}"
  # The mocked app: the specs of a page behind a 'sample' switch sign in as the sample school.
  eval "$(node scripts/capture-flags.mjs env)"
}

# scripts/env/pull-dev-env.sh --self-test needs jq (not in the Playwright image) and git's ignore
# rules (a build checkout may have no .git: then a throwaway git dir reads the same .gitignore).
env_self_test() {
  if ! command -v jq >/dev/null 2>&1; then
    apt-get update -qq >/dev/null && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq jq >/dev/null
  fi
  if [[ -d .git ]]; then
    bash scripts/env/pull-dev-env.sh --self-test
  else
    local g; g=$(mktemp -d)
    GIT_DIR="$g/.git" git init -q
    GIT_DIR="$g/.git" GIT_WORK_TREE="$PWD" bash scripts/env/pull-dev-env.sh --self-test
    rm -rf "$g"
  fi
}

case "$step" in
  static)
    pnpm turbo typecheck --concurrency=4
    node scripts/school-routes/calls.mjs # after typecheck: it reads types through the built packages
    node scripts/failed-reads/check.mjs
    pnpm check:icons
    pnpm turbo lint --concurrency=4
    pnpm lint:scripts --quiet
    pnpm lint:test-collection
    pnpm check:path-case
    pnpm check:tokens
    node scripts/ci/pins.mjs
    env_self_test
    node scripts/ci/quarantine.mjs --check --tier "$tier"
    if [[ "$tier" == "pr" ]]; then
      pnpm check:guardrails --no-knip
      if base=$(base_ref); then pnpm gate:design --static --base "$base" --out /tmp/design-gate
      else echo "gate: no git history; the ratchet above covers the design rules repo-wide"; fi
    else
      pnpm check:guardrails
      # A release into main: nothing is switched on without an approved place.
      if [[ "$tier" == "release" ]]; then
        if base=$(base_ref); then pnpm gate:design --part release --base "$base" --out /tmp/design-gate
        else echo "gate: a release needs git history to check the approved places" >&2; exit 1; fi
      fi
    fi
    ;;
  must-never-break)
    node scripts/ci/must-never-break.mjs
    ;;
  vitest)
    quarantine=$(node scripts/ci/quarantine.mjs --vitest-exclude)
    if [[ "$tier" == "pr" ]] && base=$(base_ref); then
      node scripts/vitest-affected.mjs --base "$base"
    else
      # shellcheck disable=SC2086
      pnpm vitest run --maxWorkers=4 --testTimeout=15000 $quarantine
      held=$(node scripts/ci/quarantine.mjs --vitest-files)
      # shellcheck disable=SC2086
      if [[ -n "$held" ]]; then pnpm vitest run --maxWorkers=4 --testTimeout=15000 $held || echo "gate: quarantined tests still fail (not blocking; scripts/ci/quarantine.json)"; fi
    fi
    ;;
  e2e)
    if [[ "$tier" == "pr" ]]; then echo "gate: e2e runs in the uat build and the production gate"; exit 0; fi
    e2e_env
    # The budget is held on what ships. The mocked build below also carries the /dev/golden pages
    # (router.tsx: only where VITE_COGNITO_DOMAIN is the e2e pool), which no user can reach, so the
    # budget is measured first on a build with a real-looking sign-in domain and API address.
    (
      # TURBO_FORCE: the VITE_* values are not in turbo's cache key, so a cached build of another sign-in pool must not be replayed.
      export VITE_COGNITO_DOMAIN=auth.budget.invalid VITE_API_URL=https://api.budget.invalid TURBO_FORCE=true
      # The mocked build lists the sample school (e2e_env); a build for a real API must not.
      unset VITE_INTERNAL_TENANT_IDS CAPTURE_TURBO_FLAGS
      bash scripts/build-deploy.sh
      pnpm bundle:budget
    )
    bash scripts/build-deploy.sh
    node scripts/e2e/serve-output.mjs output 3000 &
    trap 'kill $! 2>/dev/null || true' EXIT
    npx wait-on http://localhost:3000 --timeout 120000
    held=$(node scripts/ci/quarantine.mjs --playwright-grep-invert)
    # The project's own grepInvert is repeated, so a CLI filter can never widen what runs.
    rc=0
    npx playwright test --project=smoke --workers=4 --grep-invert "@seed${held:+|$held}" || rc=1
    npx playwright test e2e/tests/shell/rbac-sidebar.spec.ts --project=full --workers=4 --grep-invert "@seed|@phone${held:+|$held}" || rc=1
    # Calendar is a shell page with no rollout flag (S2-11): its desktop and phone specs always block.
    npx playwright test e2e/tests/shell/calendar-keyboard.spec.ts --project=full --workers=4 --grep-invert "@seed|@phone${held:+|$held}" || rc=1
    npx playwright test e2e/tests/shell/calendar-phone.spec.ts e2e/tests/shell/calendar-phone-edge.spec.ts --project=phone-portrait --project=phone-landscape --workers=4 --grep-invert "@seed${held:+|$held}" || rc=1
    if [[ -n "$held" ]]; then
      npx playwright test --project=smoke --workers=4 --retries=0 --grep "$held" || echo "gate: quarantined e2e tests still fail (not blocking; scripts/ci/quarantine.json)"
    fi
    exit $rc
    ;;
  guard-e2e)
    # PRs into uat: the no-contact, money and access browser specs block the merge (scripts/ci/guard-e2e.txt).
    base="origin/${BASE_BRANCH:-uat}"
    changed=$(git diff --name-only "$base...HEAD")
    if ! grep -qE '^(apps/|packages/|test-utils/|e2e/|scripts/ci/|playwright\.config\.ts|pnpm-lock\.yaml)' <<<"$changed"; then
      echo "gate: the change does not touch the web app; guard specs skipped"; exit 0
    fi
    e2e_env
    held=$(node scripts/ci/quarantine.mjs --playwright-grep-invert)
    mapfile -t specs < <(grep -vE '^(#|$)' scripts/ci/guard-e2e.txt)
    pnpm build:packages
    PLAYWRIGHT_START_SERVER=1 npx playwright test "${specs[@]}" --project=full --workers=2 --grep-invert "@seed|@phone${held:+|$held}"
    ;;
  constitution)
    if [[ "$tier" != "release" ]]; then echo "gate: the constitution runs in the production gate"; exit 0; fi
    rc=0
    run() { echo; echo "── $*"; "$@" || rc=1; }
    run pnpm lint:shared-types-pin
    [[ -d output ]] || { e2e_env; bash scripts/build-deploy.sh; }
    run pnpm check:no-mocks output
    run node scripts/ci/compliance.mjs
    run node scripts/ci/release-notes.mjs "${base:-$(base_ref || true)}"
    run node scripts/ci/quarantine.mjs --check
    # Shoaib, 27 Dec 2026: the old landing-page comparison is dropped for the new-design release and
    # for the two fixes releases of that day. Keyed to the release that adds those notes, so every
    # later release runs it again.
    notes_base="${base:-$(base_ref || true)}"
    [[ -n "$notes_base" && "$(git rev-parse "$notes_base" 2>/dev/null)" == "$(git rev-parse HEAD 2>/dev/null)" ]] && notes_base=HEAD^1
    if [[ -n "$(git diff --name-only --diff-filter=A "$notes_base...HEAD" -- docs/releases/2026-12-27-new-design.md docs/releases/2026-12-27-evening.md docs/releases/2026-12-27-before-school.md 2>/dev/null)" ]]; then
      echo; echo "── landing-page parity: NOT RUN for this release (Shoaib, 27 Dec 2026)"
    elif [[ "${GITHUB_EVENT_NAME:-}" == "pull_request" && -z "${DESIGN_SOURCE_DIR:-}" ]]; then
      echo; echo "── landing-page parity: skipped on pull_request (design-check environment only allows main/uat)"
    else
      run node scripts/ci/landing-parity.mjs
    fi
    exit $rc
    ;;
  *) echo "gate: unknown step $step" >&2; exit 2 ;;
esac
