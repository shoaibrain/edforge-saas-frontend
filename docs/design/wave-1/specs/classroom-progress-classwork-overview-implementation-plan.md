# Classroom Progress, Classwork, Overview: implementation plan

Nov 18, 2026

## Summary

Progress becomes one page with no sub-tabs, Classwork gains topics, filters, an item panel and marks linked to Progress, and Overview leads with what needs doing today. Everything is drawn in the People tab's style: [EdForge Classroom Progress, Classwork, Overview](../classroom-detail/index.html) (7 boards).

The pages use endpoints that exist today. What they cannot do yet shows the waiting-on-the-backend notice, and goes to one backend request (section 7). Four tickets ship in order: Progress page, Progress steps, Classwork, Overview.

Decisions for the owner:

- [ ] Approve the canvas, with the independent review's changes.
- [ ] One student table with two lenses, Marks and Register, instead of separate gradebook and attendance pages.
- [ ] Marked classwork creates its own Progress column: one item, one assessment.
- [ ] Ask Platform Core to let a classroom's teachers create classwork and enter marks (today classwork writes need `scheduling:create`, which teachers lack).
- [ ] Finalizing stays one-way until the backend can reopen a term.

## Progress as one page

`?tab=progress` shows four bands top to bottom, and `?view=` goes away. Old links (`view=attendance`, `view=gradebook`, legacy `tab=grades|attendance`) land on the page and scroll to the matching band, so the home dashboard and People links keep working.

| Band | What it shows | Data (exists today) |
| --- | --- | --- |
| Header | Term pills from the year's grading periods, current term first; Record marks; Take attendance | `GET /schools/:id/academic-years/current`, `…/grading-periods` (`isCurrent`) |
| Needs a look | Today; blank marks; below the pass mark; under the attendance line (at school, 30 days). Each tile opens the right lens, filtered. A tile with nothing to show is hidden | today's section records, student trends, gradebook, attendance and grading policies |
| Attendance card | The last ten school days: class rate per day, days not taken, holidays, today. Labelled by source and window (at school or this class, 30 days). A day opens Take attendance on that date | section records for ten dates; `GET /schools/:id/calendar-dates?startDate&endDate` for holidays |
| Marks card | Term average, letters from the policy's scale as plain text (only below the pass mark is red, as on People), assessments, marks entered and blank, grades due, Finalize | `GET /academics/grades/section/:id?termId=`, grading policy `letterGrades`, `minimumPassingGrade`, period `gradesDueDate` |
| Students table | One row per student. Marks lens: each assessment, term %, letter. Register lens: the last ten school days | gradebook; section records for ten dates |

URL state: `term`, `lens=marks|register`, `focus`, `student` (the People student panel opens here too, with the report card in its footer). One `mode` at a time opens a step: `attendance`, `marks` or `finalize`; an unknown mode falls back to the page. The Marks lens keeps the gradebook's keyboard editing: a mark cell is a button, Enter edits and saves, Tab and arrows move, Esc cancels. Students who left the classroom sit at the end under Left this classroom, with their marks kept.

The Register lens and the attendance strip share one set of ten date reads (cached) until the backend returns a date range.

Edge cases: a year with no terms shows that in the marks card, with a link to the school's academic setup; no grading policy shows percentages only, with no letters and no pass-mark tile; a finalized term reads only; without permission to record, the page reads normally and the step buttons are hidden. Assessments recorded before classwork linking show unlinked and keep working. The school-wide gradebook page becomes a launchpad: pick a classroom and land on its Marks lens.

## Progress page steps

Three steps open in place of the page, as Add students does on People. Leaving one with unsaved changes asks first.

**Take attendance** (`?mode=attendance&date=`): the roll call, one card per student with Present, Absent, Tardy, Excused and Remote as a real radio group.

- Keeps every current control: P/A/T/E/R keys, ↑↓ for the next student and ←→ to change status, search, sort, Class and List views, the chips, notes, offline save and retry, with the save state in the save bar. A reason for absent or excused has no default: the row shows Needs a reason until one is chosen.
- Mark the students shown: Present, Absent or Clear, applied only to the rows the search and chips leave (today All present ignores the filter).
- The date bar steps school days in the school's time zone; a holiday or other non-instructional day shows the calendar's reason and stays read-only.
- Presence locks from other classrooms (`GET /academics/attendance/presence-locks`) show who set them. In daily-presence schools they hold only the attending statuses; Tardy and Excused can still be set on a locked row.
- A past day opens the same step in correct mode: changed rows are badged, a save by someone else in the meantime shows before saving, and the button counts the corrections. Save: `POST /academics/section-attendance/bulk`; a single change: `PATCH …/:date/:sectionId/:studentId`.

**Record marks** (`?mode=marks&assessment=`): one assessment, every student. It replaces both Record and + add assignment.

- Choose an assessment: a classwork item (linked), one of this term's assessments, or a new one. A linked one takes its name and points from the item, shown read-only.
- Category comes from the default policy's categories, never a hard-coded `homework`. Purpose: Formative (the category's default), Summative or Not set.
- Paste from a spreadsheet opens a preview first: rows matched by student number, then those that didn't match or are above the maximum, before anything fills. The live average, middle, highest, lowest and below-pass counts stay.
- Each row has a status: Marked, Blank (left out of the average, to fill later), Missing (counts zero, sent as `isMissing`) or Excused (left out). A mark above the maximum shows on its row; Save stays enabled and jumps to the first one.
- Save: `POST /academics/grades/record/bulk` with `assignment.assignmentId` and `assignment.dueDate` (Assessed on) set, so columns are keyed by id and dated. Saving with no marks adds the assessment for later.

**Finalize a term** (`?mode=finalize&term=`): check the marks, the grades to be posted, what finalizing does.

- Below-pass uses the policy's pass mark, not 60. Letters are plain text; only below the pass mark is red. Students with no marks are left out and named.
- Blank marks are named, with a warning that blanks are left out (which can raise a grade) and a link back to Record marks to fill them or mark them Missing.
- The danger button stays disabled until the "can't be undone yet" box is ticked. `POST /academics/grades/finalize/bulk`; Esc does nothing while it runs; the result names any student that failed, with Try again. Reopening waits on the backend.

## Classwork

The stream keeps topics and the four types, and adds what the backend already allows but the page never offered: delete, topic rename, delete and reorder, and drag to reorder items.

- **Header:** Classwork, New topic, Create. Needs a look: marks still to enter on marked items, due in the next 7 days, drafts. A tile with nothing to count is hidden.
- **Toolbar:** search; type chips with counts; sort by topic, due date or newest.
- **Topics:** sections in `sortOrder`. Empty topics show (today a new topic stays hidden until it has an item); No topic last. New topic is an inline name field. Topic menu: rename, delete (its items move to No topic), reorder. Deleting a marked item keeps its column in Progress.
- **Rows:** type tile, title, due date in BS with AD, points, Draft/Published, and for marked items "14 of 17 marked". Rows are real buttons; drag handles have keyboard alternatives.
- **Item panel** (side, not a drawer): due, points, category, topic, marks in Progress with Record marks, instructions. Actions: Edit, Move to topic, Publish/Unpublish, Delete.
- **Create and edit** (`?mode=new&type=`, `?mode=edit&item=`): type (locked in edit), title (255), instructions (5000), topic or a new one, due and points (hidden for questions and materials), category and purpose from the policy, a Record marks for this checkbox, then Save as draft or Publish. Schedule shows disabled and attachments show as waiting on the backend.

Link to marks: Record marks for this records with `assignmentId` = the item's id, so the Progress column and the item are one assessment. Unmarked types (question, material) never get a column.

Permissions: Create, Edit and Delete show only with `scheduling:create` / `scheduling:edit`; everyone else gets a read-only stream. Teachers lack those today, so the backend item in section 7 decides who can write.

APIs used: `GET /academics/classwork`, `POST`, `PATCH /classwork/:id`, `DELETE /classwork/:id`, topic `POST`, `PATCH`, `DELETE`, `PATCH /classwork/reorder`.

## Overview

Overview answers "what do I do in this classroom today" and points to the tab that does it; it stops repeating the banner and the Progress numbers in its own way.

- **Today:** the date in the school's calendar, one line with the period and room from the timetable, and up to three to-dos with one action each: attendance not taken today, blank marks to fill in, students outside the course's grades.
- **Coming up:** the term's grades-due date and the next classwork due; when nothing is due, one plain line.
- **At a glance:** one line of three stats whose headings open their tab: at school over 30 days, the term's class average with the below-pass count, classwork items and drafts. They read the same helpers as Progress, so the numbers match.
- **Recent classwork:** the four most recently changed items, with Draft badges, linking to Classwork.

Removed: the quick-action row and the info card (the banner and tabs already do both), the teacher card and the week grid (the banner names the teacher; the period line says when), the fixed 90/80/70/60 letters, the UTC "today", and the second copies of the grade and attendance widgets.

## Bugs fixed on the way

The redesign replaces the code these live in, so each is fixed and tested in its ticket rather than separately.

| Where | Today | Fix |
| --- | --- | --- |
| Attendance date stepping | Previous day skips a day and Next sticks in Nepal (`addDays` mixes local and UTC) | School calendar days in the school's time zone, shared with People's `schoolToday` |
| "Today" in Progress and Overview | UTC date: wrong from midnight to 05:45 in Nepal | The school's today |
| Letters and pass mark | Fixed 90/80/70/60 and 60 in the grid, widgets and finalize | The policy's `letterGrades` and `minimumPassingGrade`; the server's `letterGrade` where it exists |
| Gradebook before a term is picked | Mixes every term | Current term preselected; never unscoped |
| Class average | Two copies, one not deduped per student | One helper (`latestByStudent`) |
| Presence locks | Classroom view ignores locks set elsewhere | Locks fetched and held, as on the board |
| Bulk All present/absent | Ignores the active filter | Applies to the rows shown |
| Marks | Above the maximum accepted; a mark can't be cleared; columns merge by name | Refused with a reason; clear waits on the backend; columns keyed by id |
| Read-only attendance | The whole grid is inert, even search | Controls disabled, reading and search still work |
| Classwork edit | A scheduled item saves as published; a cleared description isn't sent | Status kept; cleared fields sent as null |
| Classwork dates | `YYYY-MM-DD` shown a day early west of UTC | The UTC-safe date helper from People |

## Backend request

Six items for a new backend issue next to [shoaibrain/edforge#1246](https://github.com/shoaibrain/edforge/issues/1246); filed as shoaibrain/edforge#1252. The frontend ships first with notices; each item, once live, is a small wiring change.

| # | Request | Shape | Why |
| --- | --- | --- | --- |
| 1 | Teachers of the classroom can write its classwork and marks | Authorize classwork writes and grade recording by StaffSectionAssociation (teacher of record, co-teacher), not only `scheduling:create/edit` | Today a teacher's Create is refused with 403 |
| 2 | Section attendance for a date range | `GET /academics/section-attendance?sectionId&from&to` → records by date | The Register lens and the ten-day strip without ten calls |
| 3 | Change an assessment | Rename an assessment or change its points or date after marks are saved (the date is already accepted when it is created); delete one | No way to fix a typo'd column or a wrong mark today |
| 4 | Reopen a finalized term | `POST /academics/grades/unfinalize/bulk {sectionId, termId}` | A mistake after finalizing can't be undone |
| 5 | Classwork schedule and files | Write `scheduledAt` and publish on time; upload attachments | Both exist in the schema but are never written |
| 6 | Clear a saved attendance mark | `DELETE /academics/section-attendance/:date/:sectionId/:studentId` | A wrong mark can be changed, not undone. (Clearing one gradebook mark already works: a record with no points replaces it with a blank.) |

Also to confirm, no change expected: the bulk grade endpoint keeps `assignment.assignmentId` as sent, so a classwork item and its column share an id.

## Tickets, tests and risks

Four tickets, each a branch off `theme/s1/P1-tokens` and a PR into the epic (#526 preview), checked on the preview before asking to merge. No backend deploy is part of this plan.

| Ticket | Scope | Tests |
| --- | --- | --- |
| R1 Progress page | Header and terms, ribbon, attendance and marks cards, student table with both lenses, old-link redirects, shared date and policy helpers | Rules: term pick, policy letters, pass mark, ten-day register, focus filters, time-zone dates. Page: lenses, filters, URL state, inline mark edit keys, redirects |
| R2 Progress steps | Take attendance, Record marks, Finalize | Roll call: keys, bulk for the students shown, locks (attending statuses only), past-day correction, holiday, reason required, unsaved-changes prompt. Marks: max refused, Blank/Missing/Excused, paste preview, linked column id and date. Finalize: policy pass mark, blank warning, confirm box, partial failure and retry |
| R3 Classwork | Stream, filters, topics (rename, delete, reorder), item panel, create and edit, delete, permission gating, mark linking | Grouping incl. empty topics, filters, panel focus return, status kept on edit, cleared fields as null, read-only without permission |
| R4 Overview | Today, coming up, at a glance, recent classwork | To-dos from real counts, numbers matching Progress, school-day today |

Gates per ticket: `pnpm typecheck`, `pnpm lint`, `pnpm lint:test-collection`, `pnpm exec vitest run`.

| Risk | Mitigation |
| --- | --- |
| Ten date requests for the register and the ten-day strip | Cached per date, parallel, only the visible range; backend item 2 replaces them |
| One long page feels dense | Ribbon and cards are compact; the table is the page's body; bands are reachable from old links |
| Teachers see a read-only Classwork until backend item 1 | Read-only state says why; Principal and Vice Principal keep writing |
| Old deep links (home dashboard, People "not taken yet") | Redirect each `view` to its band, covered by tests |
