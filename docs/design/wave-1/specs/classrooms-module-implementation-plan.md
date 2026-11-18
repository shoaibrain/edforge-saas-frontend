# Classrooms module: implementation plan

Nov 18, 2026

## Summary

Seven tickets, C0 to C6, ship the approved Classrooms module design as pull requests into the epic branch `theme/s1/P1-tokens` ([PR #526](https://github.com/shoaibrain/edforge-saas-frontend/pull/526)), one page at a time. Contracts the backend lacks today go to GitHub feature requests in `shoaibrain/edforge`; until each lands, the control shows a "Waiting on the backend" toast.

| Ticket | Ships | Depends on |
| --- | --- | --- |
| C0 | Shared helpers and components: school day and BS month, policy letters and pass mark, pre-primary check, the hero band, year switcher, colour key, toast stub | — |
| C1 | Classrooms tab: class view, list view, selection bar, quick look | C0 |
| C2 | Gradebook tab: classwork marks across classrooms, term pills, quick panel | C0 |
| C3 | Gradebook insights: letters, attendance and marks, by grade, by category, by course | C2 |
| C4 | Grading policies: list with scale ruler and Try a score; full-page editor with live validation | C0 |
| C5 | Attendance tab: date bar, hero band, classrooms today, watch list, recent trend, weekday and grade | C0 |
| C6 | Monthly attendance report: year and month picker, month check, grades and students table, download | C5 |

Rules every ticket follows:

- Branch off `origin/theme/s1/P1-tokens` in its own worktree; one PR per ticket into the epic; the owner merges; each is checked on the PR's Vercel preview before asking to merge.
- Frontend only. No backend deploy. A control whose contract is missing calls `classroomBackendPending` (toast + console log); pages carry no "waits on the backend" text.
- No archetype-specific names in the UI (no IEMIS): one Export, format chosen by the school's archetype.
- Every number has one definition, from the school's own policies (pass mark, letters, attendance thresholds), its time zone and its calendar. Blanks are left out; seats and students are never mixed.
- Every string in English and Nepali (parity tests), design tokens only, `@edforge/ui` controls, keyboard and screen-reader labels as drawn on the canvas.
- Gates per ticket: `pnpm typecheck`, `pnpm lint`, `pnpm lint:test-collection`, `pnpm exec vitest run` for touched apps. No full-fleet local e2e.

Design: [Classrooms canvas](../school-classrooms/index.html).

## Data sources and definitions

Every page reads endpoints that exist today; nothing waits on the backend to render. Numbers are computed in pure helpers (C0) so each page and its tests share one definition.

| Page | Reads today | Interim gap |
| --- | --- | --- |
| Classrooms | `GET /academics/sections` (every page, not just 50), courses (grade levels), staff, `GET /academics/attendance/overview?date`, `GET /academics/grades/section/:id?termId` per classroom, grading policies, grading periods | Meeting days per classroom; overview counts other years' classrooms |
| Gradebook | The same per-classroom grades and rosters, policies, periods | Term-exam status per classroom; one grade read stops at 500 records |
| Insights | Per-classroom grades for the term, roster grade levels, `GET /academics/attendance/student-trends` (50 ids a call) | School overview endpoint uses 60% and A–F, so it is not used |
| Grading policies | `GET/POST/PATCH /academics/grading-policies` | GPA scale, drop-lowest, NG and display names don't save; stored grades don't recalculate |
| Attendance | Attendance overview, attendance policy, sections, student trends, `GET /schools/:id/calendar-dates` | Overview ignores holidays and policy thresholds; who took it and when |
| Monthly report | `POST /academics/attendance/iemis-export?yearMonth` (Gregorian month), calendar dates, academic years | BS-month window, calendar school days, reporting ID, official template |

Definitions used on every page:

- **Today** is the school's calendar day in its time zone (`schoolToday`), shown BS first with AD beside it.
- **Expected today**: active classrooms of the selected year that meet today; until meeting days exist, every active classroom.
- **Taken / in progress / not taken**: recorded students equal the roster, more than zero, or zero, from the overview's per-classroom counts.
- **At school so far**: unique students marked attending (present, tardy, remote; half day 0.5) over unique students marked, per the attendance policy.
- **Missing 10% or more**: absent on at least the policy's chronic threshold of school days since the student joined this year; fewer than 10 school days recorded is "too new to judge".
- **Seats filled**: the sum of classroom enrolment over the sum of seat limits; never called students.
- **Marks entered**: marks recorded over students × assessments in the term; **blank** = no mark, left out of averages; **missing** counts zero; **excused** is left out.
- **Classwork average / below pass**: the term's classwork only, blanks left out, letters and pass mark from the default policy; pre-primary grades (canonical ECD or PPC) are shown without pass or fail.
- **Ready to finalize**: every weighted category has an assessment, every student is marked or excused, and the grades-due window is open.

## Tickets, in order

Each ticket is one branch and one PR into the epic. Paths are under `apps/academics/src/`. New code lives in `lib/school/` and `components/school/` so it doesn't collide with the classroom Progress work in `components/classrooms/`.

### C0 · Shared helpers and components

- `lib/school/calendar.ts`: school day in the school's time zone, BS month list and spans for an academic year, AD span labels, school-week order from settings. Uses `gregorianToBs` / `bsToGregorian` from `@aibrains/shared-types`; no second converter.
- `lib/school/policy.ts`: default policy, letter for a mark with the policy's rounding, pass mark, passing letters, weights; pre-primary check from the canonical grade descriptor (ECD, PPC).
- `lib/school/attendance.ts`: classroom status (taken, in progress, not taken), at-school rate (students, tardy present), missing-share and "too new" rule.
- `lib/school/marks.ts`: per-classroom marks summary for a term (assessments, entered, blank, missing, excused, classwork average, below pass, zero-on-everything, readiness).
- `components/school/`: `PulseBand` (the one hero layer, with its year strip), `YearSwitcher`, `ColourKey`, `Flag`, `TodayChip`, `SeatMeter`, `ColumnChart`, `DotPlot`, `ScatterPlot`, `GroupedTable`. The page heading becomes screen-reader only; New classroom moves to the tab row.
- Tests: every helper (time zones UTC+5:45 and UTC−5, BS month edges, rounding at 0.005, pre-primary aliases PG/NUR/LKG/UKG), chart accessibility labels.
- Done when: helpers and components are merged with tests and no page uses them yet.

### C1 · Classrooms tab

- Replace `OverviewTab` in `routes/classrooms/index.tsx` with `components/school/classrooms/ClassroomsTab`; remove the Attention Corner and the KPI band.
- Hero band: attendance today (expected classrooms), classwork marks this term, seats with Full and Under 40% flags that filter the cards.
- Toolbar: search, teacher, course, status, year (current by default), sort; grade chips with counts from course grade levels (a two-grade classroom counts in both); Class / List switch kept in the URL.
- Class view: the new card (subject cover, grade, Full flag, teacher, seats, today, first-term marks; Take attendance, Record marks, Open with the classroom's name in their labels); colour key above; colour-coded notes below.
- List view: grouped table (teacher, grade, course or none), selection bar (Roster PDFs, Export these, Message their teachers → toast), quick-look panel (teachers, seats, today, term marks, meets, Open, People, menu).
- URL: `?tab=classrooms&view=list&group=teacher&grade=5&focus=full&sel=<id>`; old `?tab=overview` lands here.
- Tests: filters and counts, two-grade chips, focus flags, export rows and columns, permission-gated menus, URL round trip.
- Done when: class and list views match the canvas on the preview with live data, and every old control is reachable.

### C2 · Gradebook tab

- Replace `GradebookTab` and `GradebookLaunchpad` with `components/school/gradebook/GradebookTab`.
- Hero: year switcher with term pills (current term first, grades-due date), band with classwork marks progress, To check flags (blank marks, zero on everything), term exams status.
- Table: classroom, assessments, marks entered, classwork average, below pass ("not judged" for pre-primary), term exam, status; status chips with counts; teacher filter; export. Row opens the quick panel (letters, assessments with blanks, zero-on-everything callout); Open marks goes to the classroom's Progress page on the Marks view.
- Record, Finalize and the grid stay on the classroom page; the section switcher and modals leave this tab.
- Tests: readiness rule, blank and zero counts, term scoping, pre-primary handling, status chips.
- Done when: every classroom loads for the chosen term and numbers match the classroom page.

### C3 · Gradebook insights

- Replace the Grade Analytics view (`routes/grades/overview.tsx`) with `Insights`, built from per-classroom grades, never the school overview endpoint.
- Band: students with marks out of unique students, classwork average, below pass in Grades 1 and up, zero on everything.
- Charts: letters (pass divider, Grades 1 and up / Pre-primary toggle), attendance and marks scatter (90% and pass lines), by grade (each student's own grade), by category (weight chips), by course table; side lists: below pass (empty state), zero on everything, blank marks to fill.
- Course filter, export, hover readouts.
- Tests: letter counts from marks, denominators, scatter points, empty states.
- Done when: the numbers agree with C2 for the same term.

### C4 · Grading policies

- Replace `GradingPolicyList` and `GradingPolicyForm` with `components/school/policies/`.
- List: policy card with scale ruler and pass line, letter tiles, weights bar, pass mark, rounding, missing-work rule, health line; Try a score (rounds first, then matches); dashed "Another scale" card.
- Editor page (`?tab=policies&mode=edit&policy=<id>`, `mode=new`): name with naming hint, default switch (can't leave the school with none), letters and GPA with live ruler and inline errors (gap, overlap, start 0, reach 100), pass mark tied to the lowest passing letter, NG row, categories with usual purpose, rounding examples, Before you save panel, unsaved-changes prompt.
- Unsupported saves (GPA scale on a saved policy, drop lowest, NG beside E, display names) → toast, not silently dropped.
- Tests: validation messages, Try a score at boundaries, default switch rule, payload shape.
- Done when: create and edit round-trip on the preview and every server error shows on its field.

### C5 · Attendance tab

- Replace the dashboard in `routes/attendance/index.tsx` (inside the Classrooms tab only; check other mounts first).
- Date bar in the school's time zone (fixes the skip and stick), policy chip, Mark today closed, Export menu.
- Band: year strip, taken today, at school so far, missing 10% or more.
- Classrooms today grouped by status, grade or teacher; tiles open the classroom's Take attendance view for that date; "Doesn't meet today" group when meeting days exist.
- Right column: watch list (this year, since joining, too-new rule), by weekday and by grade dot plots; recent 18 school days line with the classrooms-taken strip; Text guardians → toast.
- The recording drawer leaves this tab; recording happens in the classroom.
- Tests: date stepping in UTC+5:45, status grouping, rate never over 100%, too-new rule.
- Done when: today, a past day and a holiday read correctly on the preview.

### C6 · Monthly attendance report

- `?tab=attendance&mode=report`: year switcher with the twelve months and download status, month check calendar with missing classroom-days and Fill links, grades and students grouped table with presets and chips, download panel with format "Set for your school" and the missing-days confirmation.
- Interim data: the existing monthly export by Gregorian month, labelled with its BS span, until the BS-month request lands; then the picker switches to BS months with no other change.
- Tests: month spans, grouped totals, presets, download gating.
- Done when: a month downloads with the same totals the page shows.

## Backend feature requests

Five requests are filed in `shoaibrain/edforge`, each checked against `origin/main` first; the pages ship before them, using what exists and a toast where a contract is missing.

| Issue | What it asks | Unblocks | Until then |
| --- | --- | --- | --- |
| [#1247](https://github.com/shoaibrain/edforge/issues/1247) | Attendance overview: this year's classrooms only, per-classroom recording with who and when, holiday status, policy-driven rates, chronic list since joining, meetsToday and daily-register flag | C1 hero, C5 band, tiles and watch list | Client filters to the year's classrooms; watch list from student trends with the policy thresholds; every classroom expected |
| [#1248](https://github.com/shoaibrain/edforge/issues/1248) | Complete classroom grade reads (500-record cap); policy-correct school grade summary | C2, C3 accuracy in large schools | Per-classroom reads; the summary endpoint is not used |
| [#1249](https://github.com/shoaibrain/edforge/issues/1249) | Policy PATCH saves GPA scale, scheme and divisions; NG beside E; neutral default name; letters follow the policy; always one default | C4 editor | Toast on those fields; default switch can only move |
| [#1250](https://github.com/shoaibrain/edforge/issues/1250) | Monthly report by school-calendar month, calendar school days, reporting ID and grade names, format by archetype, download log | C6 | Gregorian month with its BS span labelled |
| [#1251](https://github.com/shoaibrain/edforge/issues/1251) | Message classroom teachers; text guardians of absent students | C1 selection bar, C5 watch list | Toast |

Not filed, because the frontend can do them: drop-lowest (the form sends the wrong field; C4 sends `dropLowestScores`), term-exam status (exams already list by term and status; C2 reads them). Meeting days per classroom stay with the classroom create/edit proposal already sent to Platform Core.

## Bugs fixed on the way

The redesign replaces the code these live in, so each is fixed and tested inside its ticket.

| Ticket | Today | Fix |
| --- | --- | --- |
| C1 | Only the first 50 classrooms load; signals and KPIs count those 50 | Load every page before counting |
| C1 | "Today" is the UTC date | The school's day in its time zone |
| C1 | Export's Section column holds the course name; selection ignored | Classroom name; export the shown rows or the selection |
| C1 | Row menu shows Edit without permission and does nothing | Menus show only permitted actions |
| C1 | Card and table use different seat colours (33/66 vs 75/90) | One rule: Full and Under 40% |
| C2 | Pass mark fixed at 60; empty placeholders count as graded; GPA can read NaN | Policy pass mark; placeholders and blanks left out |
| C2 | No term picked mixes every term; completion over 100% | Current term preselected |
| C2 | Columns matched by name; editing gated on the wrong permission | Moved to the classroom page (R work) |
| C3 | Pass rate at 60%, A–F buckets, students counted twice, blanks read as 0% | Built from classroom grades with the policy |
| C4 | GPA scale change reports success but isn't saved | Toast; backend request |
| C4 | Drop lowest saved but ignored; unticking default leaves no default | Toast; default can only move, not vanish |
| C4 | No unsaved-changes prompt, no Esc, no focus trap | Full page with the prompt |
| C5 | Date steps skip or stick in UTC+ zones (`addDays`) | School-day stepping |
| C5 | Rate among recorded can pass 100% (late and remote added to present) | Students, policy categories |
| C5 | Chronic fixed at 70%, at-risk at 90%, weekday chart drops Saturday regardless of the school week | Policy thresholds; the school's week |
| C5 | Bulk All present ignores the chip filter; partial save errors show Saved | Recording moves to the classroom step |
| C6 | Gregorian month only; school days = recorded days | BS span labelled now; backend request for the rest |

## Risks, coordination and rollout

| Risk | Mitigation |
| --- | --- |
| The classroom Progress work (R1–R4) edits the same app at the same time, notably `packages/i18n/.../academics.json` | New strings go under their own key block; new code in `lib/school/` and `components/school/`; rebase on the epic before each PR |
| One gradebook read per classroom (N calls) on Classrooms, Gradebook and Insights | Shared react-query keys, so the three tabs reuse the same reads; cached per term |
| Student trends read 50 ids a call | Chunked like the People tab; only for students with marks (Insights) |
| Removing the recording drawer and the section grid from the list tabs | Both live on the classroom page today; links go straight there |
| Monthly report on a Gregorian month until the backend lands | Labelled with its BS span; switches to BS months with no other change |
| A backend item lands mid-epic | Each request is wired behind its toast stub, so turning it on is a small PR |

Rollout: C0 first, then C1 to C6 in order, each checked on the PR's Vercel preview with live data before the owner merges. Nothing reaches production until the epic PR #526 merges.
