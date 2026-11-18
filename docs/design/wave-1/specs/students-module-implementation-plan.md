# Students module: implementation plan

Nov 18, 2026

## Summary

Nine stacked frontend tickets (S0 to S8) rebuild Students on the approved [canvas](../students/index.html). The work runs in the academics app, one PR per ticket into the UI epic (`theme/s1/P1-tokens`, PR #526), with no backend deploy.

- **What ships:** three tabs (Students, Families, Enrollments), a one-page Add student with a Welcome screen, Import students and Student reports. They replace the legacy student table, the six-step wizard, Enrollment records, the IEMIS import page and Govt. Reports.
- **How it ships:** each ticket is checked on its own PR preview before merging, in order, the way Classrooms and Curriculum shipped. S0 holds the rules and data, and every other ticket builds on it.
- **Backend:** anything the backend cannot do yet goes behind the waiting-on-backend notice, never inline text. The feature requests are filed on shoaibrain/edforge and listed under Backend feature requests.
- **Out of scope:** mobile layouts, the student profile page (only its Family tab is linked), and admissions before a student is admitted (enquiries, entrance tests).

## What exists today and what is wrong

The Students pages work, but they load one page of 50 and count from it, and several actions do something other than what their labels say. Every item below was checked in code on the epic branch, or live on the preview with the Scoggins tenant (261 active students, 13 grades).

| Area | Today (file) | Problem |
| --- | --- | --- |
| Students list | `routes/students/index.tsx`, `StudentTable.tsx`, `useStudents.ts:78` | Loads one page of 50; presets (Active, At-risk, Pending) filter that page only; "of 50+" because the server sends no total |
| At-risk KPI | `useAcademicsOverview.ts:606`, `academics.service.ts:1914` | Alerts are sliced to 20 and `totalAtRiskCount` is dropped, so critical and warning are counted from 20 |
| Today's attendance KPI | `StatBand` in `routes/students/index.tsx` | 23.4% is 61 present over all 261; only 63 were marked |
| Row Withdraw | `useDeleteStudent` → `DELETE /academics/students/:id` | A soft delete (status inactive); no exit date, the enrollment stays open |
| Export CSV | `useAcademicsOverviewV2.ts:135` | Exports this year's enrollments, not the filtered student list |
| Status filter | `StudentsFilterRow.tsx:30` | No Pending option, though the backend has one |
| Row drawer | `StudentQuickProfile.tsx` | Empty GPA and attendance tiles; no guardians |
| Enrollment records | `routes/enrollment/index.tsx`, `EnrollmentTable.tsx:214` | Grades sort as text; unlabeled 60% year bar; header says Enroll student / Cancel enrollment; every row shows Enrolled · New |
| Withdraw and Transfer | `academics.service.ts:1357`, `:1373` | Call `…/enrollments/:studentId/withdraw`; the backend route is `…/students/:studentId/withdraw` |
| Registration wizard | `RegistrationWizard.tsx`, `schemas/student.form.ts` | AD date inputs for a BS school; US Suffix; "Required for EdFi" sidebar; duplicate check once, dismissable; a failed enrollment leaves a pending student; reporting ID never captured; age from year difference only; default dates in UTC |
| Import | `components/students/iemis/` | Government register only, no template or column matching; the generic import endpoint exists but nothing calls it (`CSVImport.tsx` is unmounted) |
| Govt. Reports | `components/reports/GovernmentReportsExport.tsx` | Breadcrumb says Financial Reports; sidebar highlights Overview |

The hidden Guardian column (`GuardianCell.tsx`) is good and is kept: stacked avatars with the primary guardian first.

## Data sources, rules and definitions

Every count on the new pages comes from the whole roster, loaded page by page through existing endpoints until the backend adds a total. Rules live in `lib/school/students.ts` so pages and tests share one implementation.

| Data | Source today | Notes |
| --- | --- | --- |
| Roster | `GET /academics/students` with `cursor` until `hasMore` is false, `limit` 200 | Statuses fetched: active, pending, suspended; Left on demand. Guardians come embedded, slimmed (name, relationship, primary, pick-up, portal) |
| Counts per grade | `GET /academics/students/grade-counts` | Grade chips and the Enrolled band |
| Attendance, 30 days | `GET /academics/attendance/student-trends`, batched by 50 ids | Shown only after it loads; the list never waits on it |
| Low attendance | `GET /academics/attendance/alerts` using `totalAtRiskCount` | Fixes the cap of 20 in the count; the list of names stays capped until the backend changes |
| Here today | `GET /academics/dashboard/overview` summary | "61 present · 198 of 261 not marked" |
| Classrooms per student | This year's sections and rosters (shared cache with Classrooms) | "In no classroom" flag |
| Families | `useFamilies`, `useStudentFamily` (behind `FAMILY_GROUPS_ENABLED`; 404 when off) | Families tab shows a notice when the feature is off |
| Enrollments | `GET …/years/:y/enrollments` and `/summary` | Stages and movements |
| Duplicates | `POST /academics/students/check-duplicate` (name and birthday) | Add student, on blur, debounced |

**Rules**

- **Attendance colour:** 90% and up teal, 80–89% gold, under 80% red; no records shows a dash, never 0%.
- **May be a duplicate or re-admitted:** same normalised name and birthday as another record, or same name and the same primary guardian phone. When the other record has left, the line reads "Re-admitted?" and offers merge (backend).
- **No guardian phone:** no guardian on the student has a phone. The list leaves phones out on purpose, so this check, the phone column and phone search stay off until #1257 adds a non-PII marker and a permitted phone read; guardian names are searched meanwhile.
- **Looks like a test record:** name or ID contains test, smoke, demo, sample, or matches the import test patterns seen live (Zz Costredesign, Import\_49159); the school can clear it per record.
- **In no classroom:** active student with no section this year.
- **Sibling suggestion:** two students whose guardians share a phone and who are not in the same family. Never by surname; never linked automatically.
- **Status filter:** Active and pending by default; Active, Pending, Suspended, Left, All.
- **Dates:** BS first with AD under it, through `@aibrains/shared-types` `gregorianToBs` and `BsDatePicker` from `@edforge/ui`. School day counts come from the school calendar.
- **Grade order:** `sortGradeCodes`, never string sort.
- **Labels:** no IEMIS or government names in general screens; "Reporting ID" for `emisStudentId`, "Enrollment census" and "Outcomes and attendance" for the official returns, the format chosen by archetype.

## Frontend tickets

S0 comes first; S1 → S2 and S3 → S4 stack on it, then S5, S6 and S7, and S8 removes what is left. Each ticket is one PR into `theme/s1/P1-tokens`, with en and ne text and tests, and passes typecheck, lint, vitest and the academics build. Each is checked on its PR preview before merging.

### S0 — Students rules and data

- `lib/school/students.ts`: attendance band, the five check flags (low attendance, in no classroom, may be a duplicate or re-admitted, no guardian phone, looks like a test record), search across name, ID, guardian name and phone, grouping by grade and by family, CSV rows.
- `components/school/students/useStudentsData.ts`: whole roster across pages, grade counts, attendance batches, alert total, classrooms per student, families when enabled.
- `lib/school/students-search.ts`: URL state (`tab`, `grade`, `check`, `group`, `status`, `sel`), numbers accepted as strings.
- `school.students.*` text in en and ne; `backendPending` entries for each backend request; unit tests for every rule.
- **Done when:** no UI change; rules and the hook are tested; the build passes.

### S1 — Students tab: roster

- Page shell like Classrooms: line tabs Students · Families · Enrollments (pending count), and header actions Import students (soft blue), Reports (soft teal), Add student (solid violet), each by permission.
- Hero band: Enrolled by band; Here today (61 present · 198 not marked, link to attendance); To check flags filtering through the URL.
- Toolbar: search, classroom, status (Active and pending default), By grade / By family, Export of the filtered list (client CSV, replacing the enrollments export). Grade chips with counts; colour key.
- List grouped by grade: student (avatar, name, ID, flag note), classrooms, primary guardian with stacked avatars (`GuardianCell` look) and phone, siblings chip, 30-day meter, status, quick-look chevron. Group header rows use `th scope=rowgroup`.
- Removes from this page: `StatBand`, `AttentionCorner`, `StudentTable`, `StudentsFilterRow`.
- **Done when:** all 261 load, counts match the whole roster, flags and chips filter, Export matches what is shown.

### S2 — Selection and quick look

- Selection bar (announced politely): Message guardians (waits on backend), Put in a classroom (opens the classroom picker and the existing add-students flow), Export these, Clear.
- Quick look beside the list (`?sel=`), replacing `StudentQuickProfile`: name, ID, gender, age, grade, status, here today; one-line re-admission note with Merge (waits on backend); Family block with stacked guardian avatars linking to the profile's Family tab, the primary guardian with call and message, "Link a sibling"; This year (attendance, classrooms, enrolled date, section and roll when available, reporting ID).
- More menu, each by permission: Change grade, Suspend, Transfer out, Withdraw. Withdraw and Transfer out open a dialog with a BS date and a reason, and call the per-year student routes (fixes the URL bug). The old soft-delete Withdraw goes.
- **Done when:** Esc closes and returns focus to the row; no action shows without its permission; Withdraw sets an exit date.

### S3 — Enrollments tab

- Replaces Enrollment records (`?tab=enrollments`): year chip, "school day 134 of 222" line, stage strip Pending · Enrolled · Left · Finished · No-show (each a filter), table with student, grade (sorted by `sortGradeCodes`), what happened (with exit reason), BS and AD date, how they came (New, Returning, Transfer in), next step.
- Next steps: Finish admission (opens Add student with the record filled in), Put in a classroom, Remove record (test records, by permission).
- Pending note: a returning child is re-enrolled on their earlier record.
- Removes the unlabeled year bar and the Enroll student / Cancel enrollment header from this tab.
- **Done when:** grades sort by grade; stage counts match the enrollment summary; Finish admission opens prefilled.

### S4 — Add student and Welcome

- One page (`/students/new`) replacing `RegistrationWizard`: colour section strip (The child, Family, Grade and start, Documents, Health) with a "checks run as you type" pill.
- **The child:** names, gender (radio group), BS birthday with AD and age, Reporting ID (optional). Official-return fields from the existing schema: father's and mother's names (prefilled from guardians), mother tongue, ethnicity, disability. The duplicate check runs on blur and includes students who left; it offers "Re-enroll" for a left record, and "A different child" asks why (twin, or same name).
- **Family:** "Joins a family already here" (default) or "First child from this family". One search by guardian name or phone, a sibling's name or student ID, over the loaded roster (server search later). Result cards show children, guardians and why they matched, with Quick view and Join. The carry-over panel lists guardians (primary, pick-up), address, fees together and sibling discount, each can be unticked. The emergency contact is the primary contact unless changed. A new family gets the guardian form with relationship (incl. local guardian), legal guardian, pick-up, and the four role tips.
- **Grade and start:** grade radio buttons with current counts, age-fit hint, BS start date inside the year, joining as (New, Returning, Transfer in → previous school and last grade), stays as (Day scholar, Boarder) and transport (wait on backend), classrooms to join.
- **Documents and Health:** colour tiles; photo and documents wait on backend; health uses the existing medical fields.
- **Live card and checks:** a real Admit button, disabled until the checks pass, `aria-describedby` on the checks; Save as pending (gold). Admit makes the student, then the enrollment; if the second call fails, the page says so and offers Finish admission (atomic admit is a backend request). Drafts keep the existing local save.
- **Welcome** screen: student ID, grade, family, classrooms; Set up fees (link to Finance), Print admission slip, Open profile, Add a brother or sister (opens this page with the family chosen).
- **Done when:** a returning child can't be added twice; the census fields save; Admit never leaves a hidden half-made student.

### S5 — Families tab

- Hero (families, reachable %, to check), "May be the same family" suggestions from a shared guardian phone with Review and Not a family, family cards (guardians, children with grades, billed together).
- When `FAMILY_GROUPS_ENABLED` is off: a short notice in place of the cards, and the tab still lists sibling suggestions.
- **Done when:** nothing links without a person's choice; Not a family is remembered (waits on backend; session-only until then).

### S6 — Import students

- `/students/import` replacing `IemisImport`: steps Choose a file → Match columns → Check → Import. Sources: EdForge template (download), Government student register (PABSON uses the existing dry-run import), Another system (CSV or Excel, column matching).
- The check table comes from the dry run: New student, Update existing, Needs a fix, Skip, with the reason per row; Download the rows to fix. Returning children are matched to their earlier record (backend). The generic import has no dry run yet, so its check runs in the browser and its import shows the waiting notice for the server check.
- Options: admit new students into the year in their grade; suggest siblings by shared phone.
- **Done when:** nothing is saved before Import; job progress shows on the page.

### S7 — Student reports

- `/students/reports` replacing `/reports/government` (old route redirects): official returns as cards (Enrollment census, Outcomes and attendance) with year labels, the snapshot preflight shown as "Before you generate" (pending admissions and test records left out), Make a new version with its warning, and status made → downloaded → submitted → verified.
- Everyday lists built in the browser: class lists, guardian contacts, joined and left (from enrollments between two dates).
- Fixes the breadcrumb and sidebar highlight.
- **Done when:** the old route redirects; the census is never generated with test records unless the user includes them.

### S8 — Cleanup and redirects

- Redirects: `/students/enrollment?tab=registration` → `/students/new`; `?tab=dashboard` → `/students?tab=enrollments`; `/students/import/iemis` → `/students/import`; `/reports/government` → `/students/reports`.
- Delete the replaced components and unused text: `StudentTable`, `StudentsFilterRow`, `StudentQuickProfile`, `RegistrationWizard` and its steps, `EnrollmentDashboard`, `EnrollmentTable`, `IemisImport`, `GovernmentReportsExport`, `CSVImport`, and the stores and hooks only they use. Check the Module Federation exposes (`StudentsModule`, `EnrollmentModule`) with the academics build.
- **Done when:** no route 404s; the build passes; no orphan files.

## Backend feature requests

Seven requests are filed on shoaibrain/edforge. None blocks a frontend ticket: each ticket ships with a stopgap, and the waiting-on-backend notice marks what is missing.

| Request | Issue | Unblocks | Stopgap until then |
| --- | --- | --- | --- |
| B1 Student list: total, sort, guardian search, attendance per student, full low-attendance list | [#1257](https://github.com/shoaibrain/edforge/issues/1257) | S0, S1 | Page the whole roster; count, sort and search guardians in the browser; trends in batches of 50 |
| B2 Returning students and duplicates: re-enroll, wider duplicate check, merge, test-record flag | [#1258](https://github.com/shoaibrain/edforge/issues/1258) | S2, S3, S4, S7 | Flag likely duplicates from the roster; reason required to add a same-name child; Merge and Re-enroll wait |
| B3 Admit in one call | [#1259](https://github.com/shoaibrain/edforge/issues/1259) | S4 | Two calls in order; on failure, say so and offer Finish admission |
| B4 Student fields: section and roll, boarder, transport, parents' names, documents | [#1260](https://github.com/shoaibrain/edforge/issues/1260) | S1, S2, S4 | Fields shown, waiting; parents' names filled from guardians |
| B5 Guardians and families: roles, shared guardians, family search | [#1261](https://github.com/shoaibrain/edforge/issues/1261) | S2, S4, S5 | Search families over the roster; copy guardians onto the new child; emergency contact = primary |
| B6 Enrollment movements: exit reasons, transfer certificate, joined-and-left read | [#1262](https://github.com/shoaibrain/edforge/issues/1262) | S2, S3, S7 | Reason kept in notes; movements built from the year's enrollments |
| B7 Student import: generic dry run, returning match, saved mappings | [#1263](https://github.com/shoaibrain/edforge/issues/1263) | S6 | Generic rows checked in the browser; server check and import wait |

Already filed and reused: messaging guardians ([#1251](https://github.com/shoaibrain/edforge/issues/1251)) for the selection bar, guardian directory and search ([#1207](https://github.com/shoaibrain/edforge/issues/1207)), and the masked duplicate check ([#1005](https://github.com/shoaibrain/edforge/issues/1005)).

## Risks, open questions, rollout and testing

The main risk is loading the whole roster in the browser until #1257 lands; it is fine at 261 students and needs a check above about 2,000.

**Risks**

- **Roster size:** pages of 200 with a progress state; filters wait for the full load. Revisit when a school passes about 2,000 students or #1257 ships.
- **Duplicate flags are guesses:** they show as "may be" and never block the roster; only Add student blocks, and only until a reason is given.
- **Families flag off:** the Families tab and the family search degrade to suggestions and copied guardians.
- **Two calls on Admit:** until #1259, a failed enrollment leaves a pending record; the page says so and offers Finish admission.
- **Wrong-file edits:** each ticket traces route → page → tab before editing (house rule), and keeps Module Federation exposes intact.

**Open questions for the owner** (also on the canvas)

- Delete or archive the test records (Zz Costredesign, Import\_49159)?
- Is Families on for this school?
- Who may Withdraw and Transfer out: office staff or principal only?
- Photo and documents at admission, or later on the profile?
- Should a boarder need a local guardian before admitting?
- Track enquiries, entrance tests and offers before admission, or only admitted students?

**Rollout and testing**

1. One PR per ticket into `theme/s1/P1-tokens`, stacked, each with en and ne text and unit tests for every rule.
2. Gates per PR: typecheck, lint, vitest, academics `pnpm build` (Module Federation). No full-fleet e2e locally.
3. Each PR checked on its Vercel preview with live data, without saving on the preview; test writes only where the owner agrees.
4. Merge in order; S8 runs last and confirms every old route redirects.
