# Course create & edit: implementation plan

Nov 17, 2026

## Summary

One sprint, five tickets, one deploy PR per repo: the backend ships dark first, then the course pages release behind it. The result is `/academics/curriculum/create` and `/academics/curriculum/:courseId/edit` as designed on the [EdForge Curriculum canvas](../courses-create-edit/index.html), with every rule in the [spec](course-create-edit-rules-and-referential-integrity.md) checked live before the person presses Create.

| Ticket | Repo | What it delivers |
| --- | --- | --- |
| T1 | edforge | Shared error codes and rule helpers in `@aibrains/shared-types`, published |
| T2 | edforge | Rules 1–5, `/validate`, `/code-availability`, `/impact` in the academics service |
| T3 | edforge-saas-frontend | Guided-form primitives in `@edforge/ui`, reusable by every create page |
| T4 | edforge-saas-frontend | Course create and edit routes on those primitives; the drawer retired |
| T5 | edforge-saas-frontend | List fixes: Level column, school-wide totals, themed subject chips, land on the new course |

Routes use `create` and `:id/edit` to match Classrooms (`routes/classrooms/create.tsx`, `$sectionId.edit.tsx`); the spec's `/new` changes to `/create`.

## How we work

Each batch of interfaces runs the same five steps, and this plan is step 4 for Add and Edit course.

1. **Prototype and design** on the canvas, from production structure and real data.
2. **Revise** on comments until the screens are right.
3. **Approve**: the owner signs off the screens and the spec. Frontend tickets stay provisional until then.
4. **Implementation plan**: this doc, tickets cut as sub-issues of one sprint issue.
5. **PR**: ticket branches merge into the sprint branch; one deploy PR per repo goes to `main`, merged by the owner.

Branches: `sprint/acad-s1-course-pages` in both repos, cut from `origin/main`; tickets on `acad/s1/T<n>-<slug>`, each in its own worktree. The sprint issue's Release section is the deployer's runbook.

## Delivery

&#91;embedded content: sprint plan · 5 tickets, 3 gates\]

T3 starts with T1 because it needs no API; T4 and T5 wait for the backend to be live, so the pages are built against real responses.

**Prerequisite: palette sprint.** A separate sprint ([palette sprint plan](palette-sprint-crayon-colours-in-edforge-theme.md)) rolls the approved crayon values into `packages/theme/src/base.css`, `.dark` and the shell's `--shell-*` tokens (same names, new values, per the [EdForge design system](../design-system/index.html)). This course sprint starts after it ships, so T3–T5 build on final colours.

## Backend (T1, T2)

All rules live in one `CourseRulesService` that create, update and `/validate` share, so the form's live checks and the save can never disagree.

**T1 · shared-types** (`packages/shared-types/src/schemas/academics/`)

- `courseErrorCodeSchema`: the 7 codes in the spec, plus the 2 warning codes.
- `courseRuleIssueSchema` = `{ code, severity, field, message, meta }`; `validateCourseResponseSchema` = `{ errors[], warnings[] }`; `courseImpactResponseSchema`.
- Pure helpers with unit tests: `allowedCreditTypes(courseType)`, `subjectGradeBand(academicSubject, archetype)` read from the PABSON catalog, `suggestCourseCode(subject, grades)` in the `NCF-<SUBJ>-G<grades>` form.
- Minor version bump and `npm publish`; same-PR pin bumps in `server/application/package.json`, `server/package.json` and the root lockfile.

**T2 · academics service** (`server/application/microservices/academics/src/courses/`)

| Piece | Implementation |
| --- | --- |
| Rule 1 grades vs school | Read the school's `enabledGradeLevels` once per request (identity read already used for archetype). On update, check only grades being added, so legacy courses stay editable |
| Rule 2 grade removal | Query active sections of the course, group by grade; refuse removals that hit a non-zero group |
| Rule 3 cycles | Load the school's course graph (prereq + coreq edges) once, DFS from the edited course, stop at 10 hops |
| Rule 4 overlap | Set intersection, no I/O |
| Rule 5 type vs credit | `allowedCreditTypes` from T1; empty creditType defaults from courseType |
| Rules 6–7 warnings | Name normalised (case, spaces) + grade overlap over the school's active courses; band from T1. Only in `/validate` |
| `GET /courses/code-availability` | One key lookup; returns a suggestion when taken |
| `POST /courses/validate` | Runs the full rule set on a create or update body; never writes |
| `GET /courses/:courseId/impact` | Active sections by grade, exam count, timetable slots |

Data access stays within the school partition: one course list query (hundreds of rows per school) serves rules 3 and 6, cached for the request. Sections, exams and courses share the academics table, so no cross-service IAM grant is needed. Rule 1's identity read already has its `GetItem` grant.

Per route, three files change: the controller, `server/lib/tenant-api-prod.json` + `route-map.json`, then `npm run openapi:generate`. The new provider registers in `__tests__/module-wiring.spec.ts`. Errors leave through the existing exception filter as `{ code, ...meta }`, and the frontend reads `code`.

## Frontend (T3, T4, T5)

The guided-form pattern becomes shared primitives first, so Courses is the first consumer and Agreements, Invoices and future create pages can adopt the same pieces later.

**T3 · primitives in `@edforge/ui`**

| Primitive | Role |
| --- | --- |
| `GuidedFormLayout` | Two columns (sections + 360px summary rail), stacks under 1024px, rail sticky on desktop |
| `FormStep` | Numbered section card with title, one-line help, state: idle · done · error |
| `SummaryRail` | Preview slot, `CheckList`, record slot, actions slot |
| `CheckList` | Rule rows: ok · warn · error · pending, each with a word, never colour alone |
| `ErrorSummary` | role=alert list; each link focuses its field and scrolls it into view |
| `OptionCardGroup` | Radio cards with title + hint (course type), arrow-key navigation |
| `ChipMultiSelect` | Toggle chips with optional lock + reason tooltip (grades) |
| `ChangeDiff` | Old → new rows for edit mode |

All on semantic tokens only (`background-*`, `text-*`, `state-*`, `action-*`), so they repaint when the crayon palette lands.

**T4 · course pages** (`apps/academics/src/routes/curriculum/`)

- `create.tsx` and `$courseId.edit.tsx` render one `CourseForm` with `mode`; RHF + `createCourseSchema` / `updateCourseSchema` from shared-types (one source of truth).
- `useCourseValidation`: debounced 400ms `POST /validate` on change, results drive field errors, step states and the `CheckList`. `useCodeAvailability` on the code field. `useCourseImpact` once on edit load.
- Field order follows the design: subject and grades, name and code, type/credit/schedule, description and materials. Prerequisites are left off the form: the server treats them as optional and they took too much space (decided 2026-11-17); the API still guards cycles and overlaps. Under the grades, an info callout says only students in those grades can join the course's sections, the Ed-Fi rule reports rely on. Code is suggested from subject + grades until the person edits it.
- Submit: run client schema, then server; on failure render `ErrorSummary` and focus it. On success go to the course page with a toast. No "Create and add another" (removed 2026-11-17).
- Edit: code read-only; locked grade chips from `/impact`; `ChangeDiff` in the rail; leaving with unsaved changes asks first.
- i18n keys in `en` and `ne`; the quick-view drawer's Edit links to the edit route; `CourseDrawer` and its form are deleted.

**T5 · list fixes**: Type column → Level; summary band always school-wide with "N of M match" in the footer; `subject-colors.ts` maps subjects to tokens; after create, land on the new course.

## Quality gates and tests

Every ticket PR passes its repo's gates before review; the spec's 18 acceptance scenarios are the test list.

| Ticket | Tests | Gates |
| --- | --- | --- |
| T1 | Unit tests for each helper and schema | shared-types build, lint |
| T2 | Service tests per rule and code; controller tests for 3 endpoints; module-wiring spec | `nest build academics`, `npm run lint`, `lint:routes`, `openapi:check`, `typecheck:cdk` |
| T3 | Component tests: keyboard paths, focus from `ErrorSummary`, lock tooltips, contrast in light and dark | `pnpm turbo typecheck`, `lint`, `vitest` |
| T4 | Route tests for create and edit; `/validate` mocked at the `apiGet`/`apiPost` boundary with the real `{ code, ...meta }` envelope; route-shape guard tests pin the 3 URLs | same, plus `dev:shell` visual check against the canvas |
| T5 | List tests: column label, totals unchanged by search, chip tokens | same |

End-of-sprint design review compares the built pages with the approved canvas in Daylight and Dusk, desktop and 390px phone width. Full-fleet e2e stays in CI.

## Release, rollback and risks

The backend goes first and dark: new endpoints are additive and nothing calls them until the frontend ships.

- **Phase A, backend.** Publish shared-types, then `scripts/deploy.sh` for `tenant-template-stack-basic` (service code) and `shared-infra-stack` (the 3 routes), after an expected-shape `cdk diff` for each. Smoke with a real tenant JWT in the Scoggins test school: `/validate` returns each error code, existing create and update still work.
- **Phase B, frontend.** Build against the live API, validate on a Vercel preview, then the owner merges the frontend deploy PR. Smoke: the acceptance scenarios on edforge.app.
- **Rollback.** Revert the deploy PR in the affected repo. The backend rules stay compatible with the current drawer, so a frontend rollback alone is safe.

| Risk | Mitigation |
| --- | --- |
| Rule 1 blocks edits of legacy courses whose grades aren't enabled | On update, check only grades being added |
| Rule 2 refuses a grade change operators expect to work | The edit page locks those chips with section counts before submit |
| `/validate` on every keystroke loads the service | 400ms debounce, one request in flight, request-scoped course list cache |
| A shared-types minor bump breaks Docker builds | Same-PR pin bumps in `server/application/package.json` and `server/package.json` |
| Wrong component edited in the dense academics app | Trace URL → route → component before each edit; `dev:shell` check before review |
| Exception filter strips `meta` | Fixtures mock the real wire envelope; one smoke asserts `meta` arrives |

## Decisions needed before PR 1

Decided 2026-11-17:

| Question | Decision |
| --- | --- |
| Likely duplicate | Warn and allow save; the warning names and links the matches |
| Colour timing | Palette sprint first: the crayon palette lands in `@edforge/theme` before this sprint, so the course pages launch in final colours |
| After create | Open the new course's page with a toast |
| Subject change on a course with sections | Allowed, with an impact warning listing affected sections; past report cards keep the old subject |

Still open:

- [ ] Approve the Add, errors and Edit screens on the canvas (step 3)
