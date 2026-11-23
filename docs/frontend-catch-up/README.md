# Frontend catch-up pack (backend freeze, 2026-11-23)

The backend is frozen for 1–2 days from 2026-11-22. This pack lets the next session walk the product in a browser, confirm the gaps found in code, and then build the fixes one PR at a time. Pickup issue: #609.

**Why it exists:**
- **Platform Core** (identity, people, access) has been live in production since 2026-11-20, but has almost no UI.
- **Academics Core Wave 1** is deployed with every flag off. The flags flip S1→S10 after the freeze, test tenant first; S9 (messaging) stays off.
- **Finance** work is live, including the counter discount at payment.

**Snapshot:** frontend `main` at `8196d7b` and backend `main` at `9a16e0f7`, which matches production. Every `path:line` in this pack points at those commits.

## Sources (read in this order)

1. **Backend handoff, shoaibrain/edforge#1534.** Read `docs/frontend-handoff/README.md` first: it covers what is on, the contract every screen follows and the ranked backlog. Then read:
   - `01-platform-core.md`, `02-academics-wave-1.md` and `03-finance.md`: endpoints, permissions, shapes and error codes, each with `path:line`;
   - `04-frontend-coverage.md`: screens, stubs to wire, routes with no caller, and calls to routes that don't exist.
2. **#609:** the pickup issue, with the P0 order.
3. **Design, frontend `main`:**
   - `packages/theme/src/base.css`, `packages/ui`;
   - `docs/design/wave-2/`, `docs/design/wave-3/`;
   - `docs/design-system/` (`page-recipes.md`, `component-states.md`).

   #573 (the Wave 1 handoff) is a reference only. It is behind `main`; where the two differ, `main` wins. Do not merge it.
4. **#585:** the counter discount. Its brief and the 2026-11-22 un-pause note are on the PR.

## The pack

| File | Use it to |
|---|---|
| [01-route-exercise-matrix.md](01-route-exercise-matrix.md) | Walk every affected route in the browser: what to open, what to check, which network call to watch, the expected result |
| [02-gap-review.md](02-gap-review.md) | Per module: what the backend allows that the UI doesn't show, what the UI shows wrongly, what is missing. Found in code; confirm it live |
| [03-design-reference.md](03-design-reference.md) | Tokens, crayon box, components, exemplar pages, copy rules and the per-page state template, as shipped on `main` |
| [04-p0-build-spec.md](04-p0-build-spec.md) | P0-1 to P0-5 and the shared infra, file by file, with en and ne copy |
| [05-flag-readiness.md](05-flag-readiness.md) | Each Wave 1 flag: the frontend surfaces it touches, what must ship before it flips, and how the UI gates on it |

## Owner decisions (2026-11-23)

- **Branches:** one branch per PR, off `origin/main`, in its own worktree. The #585 work is pushed to `design/fin-counter-discount`, as its brief says.
- **Design source:** frontend `main` (`base.css`, the `packages/ui` page-kit, the Wave 2 and Wave 3 boards), not #573's crayon tokens alone.
- **Flag gating:** the frontend has no flag read, and adding one would be a backend change. So the UI uses a **frontend allowlist** in `packages/config`:
  - each flag is `'off' | 'internal' | 'all'`, and every flag starts `off`;
  - `'internal'` matches the tenant ids in the Vercel env `VITE_INTERNAL_TENANT_IDS`, so no ids go in the repo;
  - each flip is a one-line PR the owner asks for (see 05).
- **Live walk:** in the Claude desktop app's built-in browser. The owner signs in to the internal test tenant, then hands the session over. The agent never types credentials.
- **Approval:** this plan is approved, and that approval is the go for P0. The P0 copy is in 04. Every P1, P2 and P3 page gets a design comment on #609 and waits for the owner's go.

## Agent brief: the browser session

1. **Set up.**
   - Load the `anthropic-skills:built-in-browser` skill. Turn the built-in browser on if only an `enable__…` tool is present.
   - Open the frontend for the internal test tenant: the `main` Vercel preview, or the URL the owner gives.
   - Wait for the owner to sign in and say "go".
2. **Walk** [01](01-route-exercise-matrix.md) module by module, in its order. For each row:
   - **Trace first:** confirm URL → router → page → tab → component against the code.
   - **Read** with `get_page_text` or `read_page`. Screenshot only when the layout is the point.
   - **Network:** record each call's method, path and status. Flag a 403 "Missing Authentication Token" (route not in the API spec), a 404, or an error rendered as an empty list.
   - **Console:** note errors.
   - **States:** note empty, loading, error, read-only and permission-hidden, where you can see them without writing.
   - **Result:** mark it `confirmed`, `differs` (say how) or `not reachable`.
3. **Design capture:** follow the checklist in [03 §7](03-design-reference.md#7-live-capture-checklist), in Daylight and Dusk.
4. **Language:** switch to ne on 3–4 pages. Note any untranslated strings and layout breaks. Mobile is out of scope.
5. **Safety. Production is live.**
   - Read only: no saves or changes.
   - Never: send an invite or email, revoke a session, change a role or password, record a payment, close a classroom, or delete anything.
   - A write test (for example, triggering a refusal code) runs only on test records the owner names, after the owner's OK for that one action.
   - Screenshots stay out of git and GitHub unless ids, emails and names are redacted.
6. **Publish.**
   - Update 02 with what the walk confirmed or changed.
   - Post the ranked plan below on #609, with the walk's corrections.
   - Acknowledge the brief on #585.
7. **Build P0.** Follow 04, one PR at a time. Check each on its Vercel preview in the same browser before marking it ready.

## Ranked feature-surfacing plan

The order is: correctness first, then what is live but invisible, then preparation for the next flag flips. Each row is one PR. Size: S under a day, M 1–2 days, L 3 days or more.

### P0: fix what is wrong today

| # | PR | User value | Size |
|---|---|---|---|
| P0-1 | Bump `@aibrains/shared-types` from `^0.97.0` to `^0.105.1` in the 9 package.json files that pin it, and refresh the lockfile | Unlocks every Platform Core and counter-discount type | S |
| P0-2 | Fix calls to removed or mismatched routes:<br>• employment status: `PATCH`, with the union response<br>• global role: `{globalRole}`<br>• change-password and MFA: Amplify<br>• tenant and department: `PATCH`<br>• **academic-year edit: `PUT`**<br>• delete the dead avatar and academic-year-delete calls<br>• finance bulk-send cleanup, with a single poller on `/finance/jobs/:id` | Fixes actions that fail today: change password, edit a year, change a staff status | M |
| P0-3 | Error contract in every API client:<br>• branch on `code`<br>• `VERSION_CONFLICT`: reload<br>• revoked session: sign out<br>• `SCOPE_UNAVAILABLE`: an error state, not "No Children Found"<br>• cursors pass through unchanged<br>• a clear message for the staff assignment-end 500 | No silent failures, and no false "no children" | M |
| P0-4 | Academics, with every flag off:<br>• a roster add needs the year's school enrollment, and can get `ENROLLMENT_CHANGED`<br>• never send `archived`<br>• default-policy refusals, with a single default PATCH<br>• retry once on `SINGLE_HOLDER_CONTENDED`<br>• the monthly report on the new path, with BS months<br>• **hide Close classroom**<br>• the remove-student body | Rostering and setup stop failing obscurely | M–L |
| P0-5 | Finish the counter discount, #585, per its brief | The principal's request at the counter | M |

### P1: Platform Core is live but has no UI

| # | Page | User value | Size |
|---|---|---|---|
| P1-1 | Staff create forms: drop the temporary password (this unblocks `inviteOnlyAccounts`) | Unblocks a backend flag | S |
| P1-2 | Users & Access: account status, invitations, per-school roles, refusals | Admins can see where each invite stands | L |
| P1-3 | Staff directory and detail: summary band, access status, lifecycle (dry run, apply, schedule), Give login, archive, locked fields | Staff changes without a support ticket | L |
| P1-4 | Student detail: Create student login, `hasLogin`, historical view | Student logins become explicit | M |
| P1-5 | Guardians: `linkStatus`, repair-link, school guardian directory | Portal access fixed without guesswork | M |
| P1-6 | Roles: per-school roles, delegation refusals, default matrix from `/roles/defaults` | A correct view of who can do what | M |
| P1-7 | Security: MFA through Amplify, admin revoke-all, login history | Self-service security | M |
| P1-8 | Audit: the people audit and one person's access timeline | Who did what, and when | M |
| P1-9 | Parent portal: own-family view | Siblings in one place | S |

### P2: Academics Wave 1 screens, ready before each flag flips

| Flag sprint | Work (handoff README rows 16–24; see 05) | Size |
|---|---|---|
| S1 | Writes send only schema fields; show `UNKNOWN_FIELDS`; hide write controls out of scope | M |
| S2 | Live course validate and code availability; grade-band overlap confirm; archive UI behind the allowlist | M |
| S3 | Live classroom form checks; `eligible-students` picker; closed classrooms read-only; Close stays hidden until the flag is on **and** #1532 is fixed | L |
| S4 | Gradebook locks and Unfinalize; classroom-staff write controls; the re-derive warning | M |
| S5 | Roll numbers; exit-type catalog; merge with a dry run | M |
| S6 | Import outcomes | S |
| S7 | `keepsDailyRegister`; exam scoring limited to the exam's school and year | S |
| S8 | Standards and `learningStandardIds`; classwork schedule and attachments; transfer certificates and documents | L |
| — | Wire the stubs whose backend now exists (not messaging) | M |

P2 needs shared-types `^0.106.0`. Ask the owner to publish it before the first S1 PR.

### P3: finance routes with no screen

| # | Work | Size |
|---|---|---|
| P3-1 | Credit notes | M |
| P3-2 | Discount rules | M |
| P3-3 | Bulk-cancel drafts, payment reconcile, fee-structure overrides, the per-student agreement list | M |
| P3-4 | Keep the stubs that still have no backend | S |

## Rules for every PR

- **Trace before editing:** URL → router (`apps/shell/src/router.tsx`, then the remote's `apps/<mfe>/src/router.tsx`) → page → tab → component. A file name is not evidence. The PR body names the trace.
- **One PR at a time.** Each is ready for review, and the owner merges.
- **No backend changes.** For a missing endpoint, use a `backendPending` stub and list the gap on the PR.
- **No archetype terms** in generic UI: "Export", not "IEMIS export".
- **No mobile-responsiveness work.** It has its own sprint.
- **No ids, emails, names or tokens** in PR text, comments or screenshots.
- **Internal test tenant and test data only.**
- **#476** (crayon sign-in) stays aside.
- **Gates:**

  ```bash
  pnpm turbo typecheck
  ```

  ```bash
  pnpm turbo lint
  ```

  ```bash
  pnpm lint:test-collection && pnpm exec vitest run
  ```

  ```bash
  pnpm --filter @edforge/<each touched app> build
  ```

  Also: en and ne keys, with the `packages/i18n` parity tests passing, and a visual check on the PR's Vercel preview against the internal test tenant.
