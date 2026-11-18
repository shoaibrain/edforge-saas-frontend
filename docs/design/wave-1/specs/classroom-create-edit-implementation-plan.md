# Classroom create & edit: implementation plan

Nov 17, 2026

## Summary

Four frontend tickets, each its own PR into the design epic branch. They rebuild `/academics/classrooms/create` and `/academics/classrooms/:sectionId/edit` as designed on the [EdForge Classrooms canvas](../classrooms-create-edit/index.html), with the rules in the [spec](classroom-create-edit-rules-and-referential-integrity.md). No backend change or deploy is part of this plan: the pages save through today's section endpoints, and everything else is a `backendPending` stub.

| Ticket | Package | What it delivers |
| --- | --- | --- |
| C1 | `@edforge/ui` | `WeekGrid`: a days × periods timetable picker with busy cells, plus `LockedValue` for read-only fields with a reason |
| C2 | `apps/academics` | `classroom-rules.ts` (pure rule functions) and `classroom-checks.ts` (rail checks + the stub list), with unit tests |
| C3 | `apps/academics` | `ClassroomFormPage` in create mode on the guided-form primitives; `SectionForm` stays for the edit route until C4 |
| C4 | `apps/academics` | Edit mode: locks, change list, teacher change from a date, close classroom; co-teacher clearing bug fixed |

C1 and C2 have no dependency on each other. C3 needs both, and C4 builds on C3.

## How we work

The same loop as Courses: design, approve, plan (this doc), implement, check on the preview.

- **Branches:** each ticket is cut from `origin/theme/s1/P1-tokens` as `design/acad-s2-C<n>-<slug>`, in its own worktree, and opened as a PR into `theme/s1/P1-tokens`. The owner merges.
- **Preview:** PR shoaibrain/edforge-saas-frontend#526 (epic branch → `main`) is the one Vercel preview. Each ticket is checked there after it merges.
- **No backend work here.** Backend needs from the spec go to the Platform Core epic agent and wait for its acknowledgement. Nothing in these tickets deploys a backend.
- **Ask before commit and PR**, as for Courses.
- **Out of scope:** phone layouts (separate sprint), the Classrooms list and detail pages, enrollment screens.

## C1 · WeekGrid and LockedValue in `@edforge/ui`

Two new pieces in `packages/ui/src/components/guided-form/`, exported beside the Courses primitives. Neither knows about classrooms, so attendance or exam timetables can reuse them later.

**`WeekGrid`**: the step 4 timetable.

| Prop | Meaning |
| --- | --- |
| `days: { id, label }[]` | Columns, in the school's week order (Sun–Fri for a Nepal workspace) |
| `periods: { id, label, time? }[]` | Rows, from the school's class periods |
| `value: { dayId, periodId }[]` | Placed meetings |
| `busy: { dayId, periodId, reason, label }[]` | Cells already taken; `reason` is `teacher` or `room`, `label` names the other classroom |
| `target?: number` | Periods the course needs a week; drives the "4 of 6 placed" counter |
| `onChange`, `disabled?` | Standard |

- A free cell toggles on click or Space/Enter. A busy cell can still be chosen, but it shows as a clash in the checks (the server makes the final call).
- Busy cells are striped and also carry a word ("Teacher busy", "Room busy"), so colour is never the only signal. Their tooltip and accessible name give the other classroom.
- Keyboard: `role="grid"`, one tab stop, arrow keys move between cells, Home/End jump within a row.
- Tokens only: placed cells use the module accent with ink text; striping uses `state-warning` and `state-danger` at 3:1 or better against the cell.

**`LockedValue`**: a read-only field showing its value, a lock icon and a one-line reason ("Set when the classroom was created", "Attendance has been taken"). The course page's locked code adopts it in the same PR, so it has two users from day one.

## C2 · Classroom rules and checks

The spec's rules as pure functions, so the page, the rail and the tests all share one implementation. They mirror `course-rules.ts` and `course-checks.ts`.

**`apps/academics/src/lib/classroom-rules.ts`**, no React, no fetching:

| Function | Spec rule | Notes |
| --- | --- | --- |
| `nextIdentifier(used)` | R1 | Next free letter (A, B… Z, then AA), or the next number when existing identifiers are numeric |
| `isIdentifierTaken(id, sections, courseId, yearId, selfId?)` | R1 | Exact, case-insensitive match among active classrooms; fixes today's prefix match on the page side |
| `findClashes(draft, sections)` | R2, R3 | Returns busy cells for every teacher on the draft and its room, excluding the classroom itself. Today's single-period classrooms count as that period on every school day (decision 7) |
| `capacityIssues(capacity, enrolled, seats?)` | R4, R5 | Blocking below enrollment; warning above seats |
| `meetingsIssue(placed, periodsPerWeek?)` | R8 | Warning when they differ |
| `teacherLoad(staffId, sections, draft)` | R9 | Periods a week; warning above 30 |
| `duplicateStaff(primaryId, coTeachers)` | R10 | Blocking |

**`apps/academics/src/lib/classroom-checks.ts`** turns those results into `CheckItem`s for the rail, and holds the stub list: one `CLASSROOM_PENDING` map from feature to the endpoints it waits on (`meetings`, `staffRoles`, `effectiveDate`, `identifierLock`, `impact`, `close`, `availability`, `environment`). Each stub calls `backendPending(feature, endpoints)`, so the later wiring pass starts from this one file.

**`useSchoolDays(schoolId)`** (new hook): the week's days come from the school configuration's `schoolDays`, the same source the academics service uses for its school-hours check. If the frontend has no reader for it yet, the hook falls back to the workspace week start and logs a `backendPending` note.

## C3 · Create page

`routes/classrooms/create.tsx` renders `ClassroomFormPage mode="create"` from a new `components/classrooms/classroom-page/` folder, built on `GuidedFormLayout`, `FormStep`, `SummaryRail`, `CheckList` and `ErrorSummary`, like `CourseFormPage`.

| Step | Fields | Data it reads |
| --- | --- | --- |
| 1 Course and term | Course (searchable, active only), year, term; the course's other classrooms listed; "Only Grade 7 students can join" hint | `useCourses`, `useAcademicYears`, `useSections` |
| 2 Name and size | Identifier (suggested from C2), name, capacity, learning environment, teaching language (Ed-Fi InstructionLanguage) | Room seats once a room is chosen |
| 3 Teachers | Teacher of record, up to 5 co-teachers each with a role (Assistant, Support); weekly load beside each name | `useSchoolStaff`, `useSections` |
| 4 Room and week | Room picker with seats, `WeekGrid` with busy cells, "Suggest free times" | `useSchoolLocations`, `useSchoolClassPeriods`, `useSchoolDays` |

**Rail:** a live classroom card (course, identifier, teachers, room, "4 of 6 periods"), the `CheckList` from C2, and the Ed-Fi Section record (`SummaryRecord`).

**Form schema:** a new `schemas/classroom.form.ts` holds the form schema with `meetings[]`, `coTeachers: { staffId, role }[]`, `educationalEnvironment` and `instructionLanguage`. Required fields and messages stay as today. The old form schema leaves `section.form.ts`, but its capacity helpers stay there: eight list and roster files import them.

**Saving today:** the `POST /sections` body carries what the server accepts: the first meeting as `classPeriodId`, co-teachers as `coTeacherIds`, no offering. Extra meetings, roles, environment and language call their stubs, and the success toast says which parts are waiting on the backend. On success the page opens the new classroom, and the 409 for a taken identifier lands on the identifier field.

**Retired:** `components/scheduling/SectionForm.tsx` and its export move to C4: the edit route still uses it until then. The shell's generated `@mf-types` copies update on the next build.

## C4 · Edit page

`routes/classrooms/$sectionId.edit.tsx` renders `ClassroomFormPage mode="edit"` with the loaded classroom. Same steps and rail as create, plus:

- **Locks:** course, year and term show as `LockedValue` with their reason. The identifier lock after attendance is a stub until `/impact` exists; until then the identifier stays editable, as the server allows today.
- **Change list:** `ChangeDiff` in the rail lists old → new for every field changed. Leaving with unsaved changes asks first (`isDirty` read during render, the Courses fix).
- **Teacher, room or week change:** a "From" date picker appears beside the change, default today. The save sends the change as of today and calls the `effectiveDate` stub when another date was picked.
- **Close classroom:** a danger zone at the foot of the page. With students enrolled the button is off and says how many; otherwise it calls the `close` stub. Deleting stays where it is today.
- **Bug fix:** today the edit page sends `coTeacherIds: undefined` when every co-teacher is removed, so the removal is silently dropped. It now sends `[]`, which the update schema accepts.
- **Clashes on edit** exclude the classroom itself, and capacity can't go below current enrollment (R4, already a server rule).

## Tests and gates

Every ticket passes the frontend gates before review: `pnpm typecheck`, `pnpm lint`, `pnpm lint:test-collection`, `pnpm exec vitest run`. GitHub Actions is billing-blocked, so these run locally; full-fleet e2e stays out.

| Ticket | Tests |
| --- | --- |
| C1 | `WeekGrid`: toggling, arrow-key movement with one tab stop, busy cells named with the other classroom, counter text. `LockedValue`: reason is the accessible description. The guided-form contrast test covers the new colour pairs in both themes. |
| C2 | Unit tests per rule function, including "1" vs "10" (no prefix match), soft-deleted classrooms ignored, self excluded on edit, single-period classrooms treated as every school day |
| C3 | Route test for create: step order, course hint, identifier suggestion, a teacher clash and a room clash shown in the checks, the 409 landing on the identifier, and the POST body pinned with a route-shape guard test. Errors mocked at the `apiPost` boundary with the real `{ code, message, meta }` envelope. |
| C4 | Route test for edit: locks, change list, discard prompt, clearing co-teachers sends `[]`, close disabled with students |
| All | en/ne i18n parity test; every new string in both |

**Visual check:** each ticket runs `dev:shell` locally against the canvas, then the merged epic branch is checked on the #526 preview: Daylight and Dusk, contrast at 4.5:1 for text and 3:1 for borders and striping. The spec's acceptance checks A1–A13 are the test list.

## Backend handoff, risks, open items

**Handoff to Platform Core:** the spec's API section goes to the Platform Core epic agent as a proposal, with the weak spots it found: the prefix match on identifiers, missing periods or rooms saved silently, no clash checks, co-teachers unchecked on update, and the offering left blank. Nothing is built until they acknowledge, and their answer lands as a PR comment. Once their endpoints are live, one wiring pass replaces each entry in `CLASSROOM_PENDING`.

| Risk | Mitigation |
| --- | --- |
| Browser clash checks miss classrooms beyond the loaded page | Load the school's classrooms for the chosen year in full (hundreds per school); the server check replaces it later |
| Single-period classrooms read as every day overstate clashes | Matches decision 7 and how those classrooms actually run today; the check names the other classroom so the coordinator can judge |
| Saving only the first meeting surprises the coordinator | The success toast says which parts are waiting on the backend; the preview is not production |
| Wrong component edited in the dense academics app | Trace URL → route → component before each edit; `dev:shell` check before review |
| No reader for the school's working days | `useSchoolDays` falls back to the workspace week start and logs the gap |

**Open:**

- [ ] Approve this plan, then C1 and C2 start (they don't depend on each other)
- [ ] Platform Core acknowledges the API proposal
- [ ] Owner confirms the earlier Courses handover to Platform Core (#1164, #1180)
