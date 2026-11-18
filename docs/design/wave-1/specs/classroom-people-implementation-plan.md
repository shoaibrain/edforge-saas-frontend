# Classroom People: implementation plan

Nov 17, 2026

## Summary

Four frontend tickets rebuild the classroom People tab and the actions around it, as designed on the [EdForge Classroom People canvas](../classroom-people/index.html). Everything on the People tab uses data the backend already serves. What needs new backend work (enroll checks, batch enroll, move, drop reason, roster PDF, close and reopen) goes in one request issue on the backend repo and is stubbed on the page with the "waiting on the backend" notice, as for Courses and Classrooms.

| Ticket | Delivers | Backend needed |
| --- | --- | --- |
| P1 | People tab: class view and list view, Teachers with co-teachers, "Needs a look" ribbon, grade chips, sort | None |
| P2 | Student panel (attendance, marks, family, other classrooms) and remove with a reason | Drop reason only (stubbed) |
| P3 | Add students workspace replacing the modal: only students who can join, every other one with its reason | Enroll checks, batch enroll, move (stubbed; checks run in the browser first) |
| P4 | Roster PDF options page, Close classroom flow, new actions menu; the broken Deactivate toggle removed | Roster PDF, close and reopen (stubbed) |

P1 comes first; P2, P3 and P4 build on it and don't depend on each other. Branches cut from `origin/theme/s1/P1-tokens` as `design/acad-s3-P<n>-<slug>`, each a PR into the epic branch (#526 preview). No backend deploy is part of this plan.

## What we found on the live page

Walked through the epic preview on the test school (Scoggins Middle School), classroom "World Around US" (ECD program, UKG Section A), on 17 Nov 2026. The test enroll and remove below left the roster as it was.

| Area | Finding | Severity |
| --- | --- | --- |
| Deactivate | Sends `isActive` through the section update, which drops the field. Shows "Section updated successfully" twice and the classroom stays Active. Same pattern as the course toggle (#530). | High: a false success |
| Add students | The modal lists every student in the school. A Grade 12 student was accepted into the ECD classroom (then removed). | High: breaks Ed-Fi grade integrity |
| Data | 13 of the classroom's 16 students are not ECD (Grades 1–10), enrolled before any grade check existed. | High: reports miscount |
| Enroll | One request per student, one toast per student; no reasons shown before a failure. | Medium |
| Remove | Generic confirm, no reason, no word on what happens to attendance and marks. The service can store a reason; the endpoint doesn't pass it. | Medium |
| Print roster | `window.print()` of the whole web page. | Medium |
| Teachers | Co-teachers are stored but never shown on People. | Medium |
| Overview | The grade breakdown counts grade entries (33) as if they were students (16). "Quizs" typo. | Low |
| Classwork | The edit drawer doesn't close on Escape. | Low, out of scope here |
| Progress | Its Overview view repeats the Overview tab's grade and attendance cards. | Low, out of scope here |

What the server enforces on enroll today: classroom active, seats left, student active, an active school enrollment for the classroom's year, not already in this classroom. Not enforced: the course's grades (T2, built but not deployed), the same course twice in a year, timetable clashes.

## P1 · People tab: class view, list view, "Needs a look"

Replaces the table on `?tab=people` (today `components/scheduling/SectionRoster.tsx`) with `components/classrooms/people/PeopleTab.tsx`. The banner and tabs stay as they are.

**Data, all existing:**

| Shown | Source |
| --- | --- |
| Students, student ID, grade, joined date | `useSectionRoster` |
| Attendance rate, 10-point sparkline, trend (30 days) | `useAttendanceStudentTrends` with the roster's ids |
| Today's status (present, absent, late) | `useSectionAttendanceRecords` for today |
| Average and letter in this classroom | `useSectionGrades`, weighted by the school's default grading policy, with its pass mark |
| Whether the grade is one of the course's | `useCourse` → `gradeLevels`, same normalising as the course rules |
| Teacher of record and co-teachers | the section's `primaryTeacherId`, `coTeacherIds` + `useSchoolStaff` names |

**Pieces:**

- **Teachers:** the teacher of record (teal chip) and each co-teacher (violet chip); an empty co-teacher card links to step 3 of Edit classroom.
- **Students header:** seat meter (16 of 30), Roster PDF, Add students. When students aren't in the course's grades, one banner says how many, with Review, which opens the list grouped by fit. Grade mismatch stays out of the ribbon, the sort and the tiles.
- **Needs a look:** three filters, each a button with `aria-pressed`: today's attendance (or "not taken yet" on school days, linking to Take attendance), under the school's attendance alert line (from the attendance policy; only students with at least 5 recorded days), and below the grading policy's pass mark. The ribbon hides when nothing needs a look. Counts come from one pure function, `lib/people-insights.ts`.
- **Grade chips** (course grades solid, other grades dashed), sort (needs a look first by default), Class / List toggle.
- **Class view:** a tile per student: avatar with today's status as a ring and a letter badge (not colour alone), name, student ID, grade chip, attendance sparkline and percentage, mark pill (neutral; red only below the pass mark; hidden when nothing is graded). The tile's accessible name carries the student ID and today's status. The tile opens the student panel (P2), or ticks the student in Select mode; a live line says "Showing 4 of 16".
- **List view:** grouped into "In the course's grade" and "Not in the course's grade"; checkbox per row; selecting shows a bar with Roster PDF for these and Remove from classroom.

URL keeps the state: `?tab=people&view=list&filter=attendance&grade=7`. Strings in en and ne. `SectionRoster` stays for the other routes that use it.

## P2 · Student panel and remove with a reason

Clicking a student opens a panel beside the roster: not a modal, so the class stays in view, and the next tile can be opened without closing anything. `?student=<id>` keeps it in the URL; Escape and the close button return focus to the tile.

| Panel part | Source | Loaded |
| --- | --- | --- |
| Name, student ID, grade, joined date, grade warning | roster + course grades | already on the page |
| Attendance at school, 30 days: rate, absent days, trend line | the trend already loaded in P1 | on open |
| Marks here: average and each graded item | gradebook (P1) | already on the page |
| Family: primary guardian, relationship, Call | `useStudentFamily` | on open, one call |
| Other classrooms this year | `GET /academics/students/{id}/sections` (live and routed; needs a client in `services/academics.service.ts`) | on open, one call |
| Open full profile | `/students/{id}` | link |

One panel open at a time means at most two extra calls per open, cached by React Query.

**Remove from classroom** happens inside the panel:

- Reason chips (a radio group, none picked by default): Moved to another classroom, Added by mistake, Other. Leaving the school links to withdrawal on the student profile instead, so every classroom ends together.
- One line on what happens: attendance and marks stay on the record; the student leaves the roster from today; the seat frees up.
- Calls today's `DELETE /sections/{id}/students/{studentId}`. Until the endpoint stores a reason (backend request, item 4) the chips stay hidden, so nothing chosen is thrown away.

The list view's bulk Remove uses the same step for several students, with one reason for all.

## P3 · Add students workspace

`?tab=people&mode=add` turns the People tab into a two-pane workspace; the modal (`components/common/StudentSelector.tsx`) is removed from this page. Left: who can join. Right: the classroom after the change, with the seat meter, the students joining and the Enroll button.

**Who is listed, and why**, computed in the browser from existing endpoints until the server does it (backend request, item 1):

| Group | Rule | Data |
| --- | --- | --- |
| Can join | Grade is one of the course's grades, student active, not here, not in another classroom of this course this year, free at this classroom's periods | `useStudents` filtered per course grade |
| Check first · same course | Already in another classroom of this course this year; a tickable row, "moves from UKG Section B" | rosters of the course's other classrooms this year (`useAllSchoolSections` + `useBulkSectionRosters`) |
| Check first · busy | In a classroom that meets at one of this classroom's periods | rosters of only the classrooms that share a period, found with `busyCells` / `meetingsOf` from the classroom rules |
| Can't join | Admission pending, inactive or withdrawn | the student's `status` |
| Can't join · other grades | Not listed; a note under the list says only the course's grades can join and links to search all students | none |

**Seats:** ticking stops at the free seats; the next row says "Classroom full: raise the capacity in Edit classroom".

**Enroll:** today's endpoint, one student at a time, then one summary instead of a toast per student: "3 joined" or "2 joined, 1 couldn't: no 2083 enrollment". The server's message is shown per student. A batch endpoint with per-student results is in the backend request (item 2).

**Move here:** needs an atomic move (backend request, item 3); until then it shows the "waiting on the backend" notice rather than a drop followed by an enroll that could half-fail.

Keyboard: each row is a label around a real checkbox named by the student; a full classroom says "Classroom full" in the row's description; Select all ticks only students who can join, up to the free seats; rows that can't be picked have no checkbox.

## P4 · Roster PDF, Close classroom, actions menu

**Actions menu** (banner ⋯): Edit classroom, Roster PDF, Close classroom…, and Delete, which is enabled only for a classroom that never had students (today's `DELETE /sections/{id}` already refuses one with students). The Deactivate / Activate toggle is removed early, in P1, because it reports success and changes nothing. "Section" wording becomes "classroom".

**Roster PDF** (`?tab=people&mode=roster`): a class list (other layouts later, if schools ask): include student ID, grade, BS dates with AD beneath; no phone numbers; all students or the selected ones; order. A live preview of the first page on the school letterhead. Download uses the shared `PdfAction`, as Finance does; until the server renders it (backend request, item 5) the button shows the "waiting on the backend" notice. `window.print()` is gone.

**Close classroom** (`?mode=close`), a page step rather than a dialog:

1. Where each group goes: students in the course's grades move to a classroom of the same course with seats free (or end their place here); students from other grades end their place here and keep their other classrooms.
2. Closing date (school calendar, BS; today by default) and a reason: End of the year, Merged with another classroom, Made by mistake.
3. What stays: attendance, marks and classwork stay on every record; the classroom turns read-only and moves to Closed; it can be reopened.

The Close button calls the backend stub (item 6). After closing, the banner shows Closed with the date and a Reopen action, and every tab is read-only.

**Small fixes in the same ticket:** "Quizs" → "Quizzes"; the Overview grade breakdown counts students, not grade entries.

## Backend request (GitHub issue on the backend repo)

Filed as [shoaibrain/edforge#1246](https://github.com/shoaibrain/edforge/issues/1246) for the backend team, labelled `platform-core`. It builds on the classroom create/edit proposal already sent to Platform Core ([spec](classroom-create-edit-rules-and-referential-integrity.md)).

| # | Request | Shape | Why |
| --- | --- | --- | --- |
| 1 | Enroll checks on `POST /academics/sections/{id}/students` | Refuse a grade outside the course's grades (T2's check, deploy it), the same course twice in a session (`SECTION_COURSE_ALREADY_TAKEN`, meta `{ sectionId }`) and a timetable clash (`SECTION_STUDENT_CLASH`, meta `{ sectionId, dayOfWeek, classPeriodId }`) | Ed-Fi StudentSectionAssociation integrity; today a Grade 12 student joins an ECD classroom |
| 2 | Batch enroll | `POST /academics/sections/{id}/students:batch { studentIds[] }` → `{ results: [{ studentId, status, code?, message? }] }`; partial success allowed | One request and one honest summary instead of N calls |
| 3 | Move between classrooms of the same course | `POST /academics/sections/{id}/students/{studentId}/move { toSectionId, reason }`, one transaction: end here, begin there | No half-done move |
| 4 | Drop with a reason | `DELETE .../students/{studentId}` accepts `reason` (the service already writes `dropReason`); store an end date on the association | History says why and when |
| 5 | Roster PDF | `GET /academics/sections/{id}/roster.pdf?include=studentId,grade&order=name\|studentId&students=` rendered with `@aibrains/pdf-renderer` on the school letterhead (a new roster document beside Invoice and Receipt) | Replaces printing the web page |
| 6 | Close and reopen | `POST /academics/sections/{id}/close { endDate, reason, moveToSectionId? \| endEnrollments: true }`, `POST /{id}/reopen`; a closed classroom is read-only and listed as Closed | Today's Deactivate silently does nothing |
| 7 | Stop silent field drops | `PATCH /academics/sections/{id}` rejects unknown fields like `isActive` with 400 instead of stripping them and returning 200 | The false "Section updated successfully" |
| 8 | Eligible-students query (later) | `GET /academics/sections/{id}/eligible-students?search=` returning each candidate with `{ eligible, reason }` | Moves P3's browser checks to the server for large schools |
| 9 | Data report | A one-off report of students in classrooms whose course doesn't include their grade | The 13 students in the ECD classroom, and any like them |

The frontend ships first with stubs; each item, once live, is a small wiring change in one place (`CLASSROOM_PENDING` in `lib/classroom-checks.ts`).

## Tests, gates, risks and decisions

**Gates per ticket:** `pnpm typecheck`, `pnpm lint`, `pnpm lint:test-collection`, `pnpm exec vitest run`, then a check on the PR's Vercel preview with the test school's real classroom before asking to merge.

| Ticket | Tests |
| --- | --- |
| P1 | `people-insights` unit tests (thresholds, course-grade match incl. ECD/PPC aliases, no-data cases); page tests for the ribbon filters, grade chips, view toggle, URL state, tiles named for screen readers |
| P2 | Panel opens and closes with focus return; family and other-classrooms calls only on open; remove sends today's DELETE and the reason stub |
| P3 | Eligibility grouping for each rule with fixtures (other grade, same course, period clash, pending, full); summary after partial failure; Move here stub |
| P4 | Menu items and Delete only when empty; roster options; close steps and stubs; Deactivate gone |

| Risk | Mitigation |
| --- | --- |
| Many rosters fetched for the clash check | Only classrooms that share a period with this one, cached; the server check (item 1, 8) replaces it |
| Trends call with a long id list | Roster size is capped by capacity (up to 500); the endpoint already takes a CSV of ids |
| 13 existing off-grade students look alarming | One banner explains why, and Review groups them; nothing is changed for them automatically |
| Teachers rely on the old table | List view keeps a dense, sortable layout with the same columns plus attendance and marks |

**Decisions needed:**

- [ ] Thresholds come from school settings: the attendance alert line (90% today) and the grading policy's pass mark (40% assumed until read from the policy). Are these the right sources?
- [ ] Default view: Class view, remembered per teacher?
- [ ] Confirm the independent review's changes (green note on the canvas): one grade banner, policy thresholds, calmer colours, class list only, close by group.
- [ ] Approve the canvas (with the review's changes), then P1 starts on `design/acad-s3-P1-people-tab`.
