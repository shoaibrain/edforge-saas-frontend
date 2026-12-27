# CI: three gates

One Cloud Build file (`cloudbuild.yaml`) serves every trigger. The tier decides what runs.

| | Gate 1: PR into uat (`pr`) | Gate 2: uat build (`uat`) | Gate 3: production (`release`) |
|---|---|---|---|
| Trigger | PR into uat | push to uat (`_TIER=uat`) | PR into main (uat -> main) |
| static | typecheck, lint, icons, test collection, tokens, quarantine list, zod pin (`pins.mjs`), env-script self-test, design ratchet (no knip), **design lint on changed lines** (`gate:design --static`) | same, ratchet with dead code (knip) | same as uat |
| must-never-break | money, grading, roles and privacy, Ed-Fi, dates (`must-never-break.json`) | same | same |
| vitest | tests the change can affect (`vitest-affected.mjs`) | every file, minus quarantine (quarantine runs, not blocking) | same as uat |
| e2e | - | bundle budget on a production-like build, mocked build, Playwright smoke + role sidebars | same |
| constitution | - | - | shared-types pin on npm, no mocks in the bundle, compliance (`compliance.mjs`), release notes, quarantine dates, landing-page parity (`landing-parity.mjs`) |

Steps run in order `static` + `must-never-break`, then `vitest`, then `e2e`, then `constitution`
(E2_HIGHCPU_8 has 8 GB, so heavy steps never overlap). Every step runs through `gate-capture.sh`,
and the `report` step fails the build and posts the failing tail on the PR.

The PR carries one gate comment, and it is always about the newest commit:

- a failing build posts it, or rewrites the one already there;
- a later build that passes rewrites it to "CI gates passed" (a PR that never failed gets no comment);
- a build of a commit that is no longer the PR head leaves it alone, so a slow old build can't
  overwrite the newest result.

The `report` step also runs the CI scripts' own tests (`test_failure_report.py`, gate `ci-scripts`).

Run a whole gate locally: `pnpm gate:ci pr|uat|release` (logs in /tmp/edforge-ci).

## The constitution, in code

- **Locked kit, design language, voice**: ESLint `edforge-design-system/*` and the guardrail ratchet
  (`scripts/check-guardrails.mjs`): colour literals, gradients, boxed cards, stat tiles, second filled
  button, micro-labels, display face in rows, honorifics, first person, welcome banners. A count may
  only go down; new and changed lines get zero allowance in Gate 1.
- **Architecture**: `boundaries/cross-app-import`, `boundaries/package-internals` (no
  `@edforge/x/src/...`, no relative import out of its own app or package),
  `boundaries/package-imports-app`, `boundaries/country-branch` (branch on archetype), dead code
  (knip), no mocks in the bundle, shared-types pin published.
- **Ed-Fi typed data**: `edfi/local-dto` counts API shapes (`*Response`, `*Dto`) declared in the
  frontend; they come from `@aibrains/shared-types`. The count may only go down; an unpublished DTO
  carries `// guardrail-allow edfi/local-dto: #2200 Q<n>`.
- **Correctness**: the must-never-break set runs in every gate; a group can't lose test files
  without lowering its `min` in a reviewed PR.
- **Pixel parity**: `landing-parity.json` lists every sidebar landing page; each capture must pass
  the calibrated mark, or carry a documented gap with a floor it may not fall below.
  Approved screens live in `design/approved/` (CI has no project folder).
- **Compliance**: tracked auth states/captures/env files, secret patterns, security headers against
  `security-headers.json`, `pnpm audit --prod` (critical fails unless `audit-exceptions.json` has a
  dated, reasoned exception), production licences.

## Trimming tests

Deleted or quarantined tests are listed in `test-ledger.md` with the reason and what still covers
them. Quarantine (`quarantine.json`) needs a reason (flaky, known-failing, waits-on-backend), an owner
and an end date. `quarantine.mjs --check` runs in the `static` step of every gate and fails when an
entry is incomplete, its test no longer exists under that exact title (a renamed test is no longer
held), it has no ledger line, or it is held for more than 30 days from `added`. To hold a test
longer, set `added` to today and say why in `detail` and the ledger: a visible, reviewed change.
A passed end date fails the production gate; Gate 1 and Gate 2 print it as overdue, and every gate
lists entries with 7 days or fewer left. A Playwright title is matched whole (only @tags may follow),
so holding one test never holds another whose title starts the same way.

Clock: specs whose result depends on the day pin their own page clock (`page.clock.setFixedTime`:
people/attendance, the finance and review-school fixtures). A global pin in the shared fixture was
tried on 19 Dec 2026 and broke app start-up (with `page.clock.install` the shell never mounted), so
it is not used; a time-dependent failure gets its own pin.

## Triggers (set once in Cloud Build)

1. The existing PR trigger keeps `cloudbuild.yaml`; it now serves Gate 1 (base uat) and Gate 3
   (base main) by itself.
2. Add a push trigger on branch `^uat$`, same file, substitution `_TIER=uat`: Gate 2.

## Reading build logs as an agent

- Every failing build posts the failing step's last 60 lines (redacted, file paths kept) as one
  comment on the PR (`failure_report.py`). That needs no Google Cloud access.
- For full logs: create a Google Cloud service account with only `roles/cloudbuild.builds.viewer`
  and `roles/logging.viewer`, make a JSON key, and add it to the Claude cloud environment as the
  environment variable `GCP_CI_LOG_READER_KEY` (the key file's contents). An agent then runs
  `gcloud auth activate-service-account --key-file=<(printenv GCP_CI_LOG_READER_KEY)` and
  `gcloud builds log <build id> --project <project>`.

## GitHub Actions

Actions isn't paid for on this account, so its jobs never started and only showed red on every PR.
The PR workflows are gone; Cloud Build runs everything they did:

- typecheck, lint and tests: the `static` and `vitest` steps;
- smoke e2e and the bundle budget: the `e2e` step;
- the zod pin and the env-script self-test: the `static` step;
- signed-in screens and the visual check (it never had baselines): landing-page parity in the
  production gate and `pnpm gate:design` before a PR.

`e2e-nightly.yml` stays, on every push to `uat` and on demand (it starts on no PR): the full and phone
Playwright projects and the live run on a deployed preview run in no Cloud Build gate yet (hardening
list H-6). It goes once they do.
