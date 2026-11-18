# Curriculum module: implementation plan

Nov 18, 2026

## Summary

Five tickets, K0 to K4, ship the approved [Curriculum designs](../curriculum/index.html) as PRs into the UI epic branch `theme/s1/P1-tokens`, one page at a time, each built on the one before. Four backend feature requests cover what the API lacks; until each lands, the control shows the waiting-on-the-backend toast.

| Ticket | Ships | Depends on |
| --- | --- | --- |
| K0 | Curriculum rules and data: subject groups, requirement, grade bands, checks, coverage per band, one data hook | — |
| K1 | Courses tab: hero band, toolbar, catalog view | K0 |
| K2 | Courses list view, selection bar, quick look | K1 |
| K3 | Grade levels: grade map and grade quick look | K0 |
| K4 | Standards tab: framework shell, empty state, import entry (toast) | K0 |

Rules every ticket follows:

- Branch off the previous ticket in its own worktree; one PR per ticket; check it on the PR's Vercel preview before asking to merge.
- Frontend only, no backend deploy. A missing contract calls `backendPending` (toast + console log); no "waits on the backend" text on pages.
- No archetype-specific names in generic UI; compulsory-subject rules and requirement labels come from the archetype (PABSON: NCF 2076).
- Every string in English and Nepali; design tokens and `@edforge/ui` controls; keyboard and screen-reader labels as on the canvas.
- Gates per ticket: typecheck, lint, test collection, vitest for academics, and the academics build (it caught the federation break in C5).

## Data sources and definitions

Every page renders from endpoints that exist today; numbers come from pure helpers in `lib/school/curriculum.ts` so pages and tests share one definition.

| Page | Reads today | Interim gap |
| --- | --- | --- |
| Courses | Every page of `GET /academics/courses` (limit 200), this year's sections (`useAllSchoolSections`), school grade options | Grade filter and search applied client-side over the full catalog; no course offerings, so "Offered" = has a classroom this year |
| Grade levels | School `enabledGradeLevels`, all courses, this year's sections and rosters, `enrollmentByGradeLevel` | Compulsory subjects per band are a frontend archetype table until the backend serves them |
| Standards | `course.standards[]` (empty for every course today) | No framework or outcome data; import and alignment show the toast |

Definitions:

- **Subject group**: the course's academic subject; no academic subject → Unclassified.
- **Requirement**: Compulsory, Optional (NCF Optional I/II, Grades 9–10 only) or School-added; derived from courseType and academic subject until the backend splits the field.
- **Grade band chips**: a course counts in every band it teaches.
- **Outside your grades**: a course grade code that is not one of the school's enabled grades (e.g. 06, 07).
- **May be duplicates**: same name (case-insensitive) and overlapping grades.
- **Looks like a test**: name or code matches a test pattern (test, smoke, demo, delete me).
- **Offered this year**: at least one active classroom of the course in the current academic year; students = their enrolment.
- **Compulsory subject missing**: a grade with students lacks an active course for a subject its band requires.
- **Credit hours**: shown as stored; pre-primary courses show "Not credit-bearing".

## Tickets

Paths are under `apps/academics/src/`. New code lives in `lib/school/` and `components/school/curriculum/`.

### K0 · Curriculum rules and data

- `lib/school/curriculum.ts`: subject groups (with Unclassified), requirement, grade-band chips (multi-band), outside-grade codes, duplicate and test detection, compulsory subjects per band (PABSON table, keyed by archetype), grade coverage, credit text.
- `components/school/curriculum/useCurriculumData.ts`: every course (all pages), this year's classrooms per course with students, school grades, students per grade.
- `curriculum.*` strings in English and Nepali; `backendPending` entries for the four backend requests.
- Tests: every rule above, including 06/07 against Grades 6/7, a course spanning bands, Algebra I as a duplicate pair, Grades 1–3 integrated rules.

### K1 · Courses tab: hero and catalog

- Replace the KPI band, page header and table in `routes/curriculum/index.tsx` with `components/school/curriculum/CoursesTab`; Add course moves to the tab row.
- Hero band: catalog (active of total, inactive and test count), grades covered, To check flags (no academic subject, outside your grades, may be duplicates, looks like a test) filtering the page.
- Toolbar: search, subject, grade, requirement, status, sort; grade-band chips; colour key; Catalog / List in the URL.
- Catalog view: subject groups of course cards (code, requirement, grades, credit text, offered this year, warnings), notes.
- Done when: every course shows (not the first 50) and the old controls are reachable.

### K2 · Courses list and quick look

- Grouped table (subject, grade band, requirement, none), selection bar (Export these; Make inactive waits on the backend while the toggle no-ops, shoaibrain/edforge-saas-frontend#530), quick look (`?sel=`): classrooms offered this year with teacher and seats, classification, credit hours and periods, prerequisites, standards (Soon), description, Open course / Edit / menu.
- Row menu and quick look show Edit and Make inactive only with `courses` edit permission (fixes the always-visible menu).
- Done when: list and quick look match the canvas on the preview.

### K3 · Grade levels: grade map

- Replace `GradeLevelsTab` and `GradeLevelDrawer` with the grade map: hero (grades with students, compulsory-subject coverage, To check flags), bands down, subjects across per the archetype table, students and course classes, the ECD/PPC overlap note, grade quick look with its courses and missing subjects.
- "Mark local subject replaced" and "Change grades" wait on the backend (toast) until request B4 lands; Change grades links to school settings meanwhile.
- Done when: counts match the Courses tab for the same data, and a Courses filter no longer changes them.

### K4 · Standards tab

- Replace the placeholder with the framework shell: framework header, hero sections with empty values, an empty state that explains alignment and assessment, Import a framework (toast), and the outcomes tree and course-alignment panel built against the B3 contract but rendered only when data exists.
- Course quick look and course page show Standards as Soon until B3 lands.
- Done when: the tab reads clearly with no data, and the tree renders from a test fixture.

## Backend feature requests

`Filed in shoaibrain/edforge after checking origin/main: B1 #1253, B2 #1254, B3 #1255, B4 #1256. Two draft claims were dropped: search already works (the controller maps search to searchTerm), and course offerings already exist (/academics/course-offerings), so "Offered this year" reads them today. The pages ship before these requests.`

| Request | What it asks | Unblocks | Until then |
| --- | --- | --- | --- |
| B1 · Course list filters and usage | `GET /academics/courses` honours `gradeLevel` and `searchTerm` (the service sends `search`); a usage read per course for a year: classrooms, teachers, students; a duplicate code and name check on create | K1, K2 accuracy in large catalogs | Client-side filters over every page; usage from this year's sections |
| B2 · Course offerings and course model | CourseOffering per session (plan a course for a year before any classroom); split `courseType` into requirement and Ed-Fi level characteristic; credit hours from the curriculum, none for pre-primary; an archive flag; a working activate/deactivate | "Offered" before classrooms; Make inactive; archiving test courses | Offered = has a classroom; Make inactive shows the toast |
| B3 · Standards | ContentStandard (framework, version, publisher) and LearningStandard (code, text, subject, grade, parent: competency → outcome); framework import; CourseLearningStandard by id; classwork and exam items aligned to outcomes; a coverage read (aligned, assessed) per course and grade | K4 | Empty state; Import shows the toast |
| B4 · Grade-level rules | Compulsory subjects per band served from the archetype (NCF 2076; streams for Grades 11–12); a per-school "local subject replaced by" setting; refuse enabling a reporting band (ECD, PPC) beside the labels that map to it; students per grade without a classroom | K3 rules from the server; Change grades from Curriculum | Frontend archetype table; Change grades links to school settings |

## Bugs fixed on the way

The redesign replaces the code these live in, so each is fixed and tested inside its ticket.

| Ticket | Today | Fix |
| --- | --- | --- |
| K1 | Table holds only the first 50 courses | Every page loads |
| K1 | Grade filter runs on the loaded page only | Applied over the full catalog until B1 |
| K1 | `Grade filter ignored by the server` | `Client-side over every course until #1253` |
| K1 | Level shows the raw enum ("remedial") | Requirement labels from the archetype |
| K2 | Row menu shows Edit and Activate without permission, and they do nothing | Menus show only permitted actions |
| K2 | Course panel shows no classrooms or students | Quick look lists this year's classrooms |
| K3 | Grade counts come from the filtered first page of courses | Built from every course |
| K3 | Grade panel Edit and Export are "coming soon" toasts; enrolment says "future release" | Real counts; Change grades links to settings |
| K3 | Course codes 06/07 never match Grades 6/7 | Flagged as outside your grades |

## Risks, open questions, rollout

| Risk | Mitigation |
| --- | --- |
| The compulsory-subject table encodes NCF 2076 in the frontend | Keyed by archetype, one file, replaced by B4's served rules with no page change |
| Derived requirement (Compulsory / Optional / School-added) can mislabel a course | Shown with the stored type in the quick look; B2 makes it a real field |
| Course usage reads every section of the year | Shared react-query keys with Classrooms, so the reads are cached across tabs |
| Archived/test courses deleted by mistake | No delete in this epic; test courses are flagged, archived only once B2 lands |

Open questions (also on the canvas):

- [ ] Keep both ECD/PPC and Playgroup/Nursery/LKG/UKG enabled, or only the everyday codes?
- [ ] First standards framework: CDC NCF 2076 competencies and grade outcomes?
- [ ] Delete test courses, or archive them?
- [ ] Requirement labels for PABSON: Compulsory / Optional I–II / School-added?
- [ ] Pre-primary as one integrated course, or subject courses per grade? Does PK report as ECD or PPC?
- [ ] Which streams run in Grades 11–12?

Rollout: K0 first, then K1 → K2, with K3 and K4 after K0; each checked on its PR's preview before merging into `theme/s1/P1-tokens`. Nothing reaches production until the epic PR #526 merges.
