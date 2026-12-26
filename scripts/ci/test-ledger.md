# Test ledger: every test deleted or quarantined, and why

Rule: a test leaves the blocking gates only with a line here. Deleted means it can never run again
or tests something that no longer exists. Quarantined (scripts/ci/quarantine.json) means it is real
but flaky or already failing on main: it still runs without blocking, and has an end date.
No real check is deleted or loosened. Each line names what still covers the behaviour.

## Deleted

| Date | Test | Reason | Evidence | Still covered by |
|---|---|---|---|---|
| 2026-12-19 | e2e/tests/accounts-bulk-adjust-balance.spec.ts (3 tests) | dead: never ran | Every test was `test.fixme` behind `BULK_E2E`; bodies were comments and a `goto` to /finance/billing/accounts, a retired URL. Its fixture issue #237 is closed. The bulk "Adjust balance" action no longer exists in apps/ or packages/ (`git grep` finds nothing). | Nothing to cover: the feature is gone. Account balances: the must-never-break money group (131 files). |
| 2026-12-19 | e2e/tests/accounts-bulk-send-statement.spec.ts (2 tests) | dead: never ran | Same as above: `test.fixme` + `BULK_E2E`, comment bodies, retired URL; the bulk "Send statement" action is gone. | Nothing to cover: the feature is gone. |
| 2026-12-19 | e2e/tests/users-bulk-change-role.spec.ts (2 tests) | dead: never ran | `test.fixme` + `BULK_E2E`, comment bodies; no bulk change-role action remains in the code. | Role changes: roles-and-privacy group (role-matrix, users-access, account dialogs). |
| 2026-12-19 | e2e/tests/users-bulk-suspend.spec.ts (2 tests) | dead: never ran | `test.fixme` + `BULK_E2E`, comment bodies; no bulk suspend action remains in the code. | Turning a staff account off one person at a time: apps/people/src/components/staff/__tests__/staff-lifecycle.test.tsx and AccessChip.test.tsx. |
| 2026-12-19 | e2e/tests/attendance.spec.ts + e2e/fixtures/attendance.ts | dead: retired screen | Opt-in only (`ATTENDANCE_E2E=1`), never in any CI run. It drives /classrooms?tab=attendance on the Module Federation dev server; both are gone (the app is one SPA, no /classrooms route). | Today's attendance flow: e2e/tests/people/attendance.spec.ts (smoke) and apps/academics/.../attendance/__tests__/PhoneRollCall.test.tsx. |

## Quarantined

These were already failing on uat (6f26987) when the gates were built: until now no CI run executed
Playwright at all. They run on every uat build and release without blocking, so their state stays
visible, and the production gate fails once their date passes. The rest of the smoke set (150 tests)
and the role sidebars (44 tests) block.

| Added | Test | Reason | What fails | Owner, end date |
|---|---|---|---|---|
| 2026-12-19 | e2e/tests/request-budget.spec.ts › "/people/staff stays within its request budget" | known-failing | Phone makes 16 requests, budget 15 (extra: sections + presence summary). Fails on uat 6f26987 before this gate existed (19 Dec run, 3 tries each). | People lane, until 2027-01-08 |
| 2026-12-19 | e2e/tests/request-budget.spec.ts › "/calendar stays within its request budget" | known-failing | Phone makes 18 requests, budget 17. Calendar is out of this release. Fails on uat 6f26987 before this gate existed (19 Dec run, 3 tries each). | kits lane, until 2027-01-08 |
| 2026-12-19 | e2e/tests/shell/login-flash.spec.ts › "student never sees admin quick actions while context resolves" | known-failing | The student Today never shows the element the test waits for (likely the old Today markup after #1426). Fails on uat 6f26987 before this gate existed (19 Dec run, 3 tries each). | chrome lane, until 2027-01-08 Released 26 Dec 2026: the expectation was out of date (it waited for a "My Grades" link); now checks the student Today and Home, and passes. |
| 2026-12-19 | e2e/tests/shell/year-planner-phone.spec.ts › "year page renders months and terms" | known-failing | The principal school-year page on phone does not render months and terms. Fails on uat 6f26987 before this gate existed (19 Dec run, 3 tries each). | kits lane, until 2027-01-08 |
| 2026-12-19 | e2e/tests/shell/rbac-sidebar.spec.ts › "Student home is the student portal" | known-failing | Waits for a "My Grades" sidebar link; #1426 replaced the student places with Today, Calendar and Settings, so the expectation is out of date and needs updating, not deleting. Fails on uat 6f26987 before this gate existed (19 Dec run, 3 tries). | chrome lane, until 2027-01-08 |

Released 19 Dec: the four avatars.spec.ts tests and "Payments shows the picture…" failed only
because the CI static server had no /avatar/* route (a deploy serves it from api/avatar);
scripts/e2e/serve-output.mjs now serves it, and all five pass and block again.

Flaky but passing on retry (not quarantined; CI retries twice): rbac-sidebar "VicePrincipal sees…" and "Counselor sees…" at 820 px.
