# Course create & edit: rules and referential integrity

Nov 17, 2026

## Summary

Add course and Edit course move from the side drawer to full pages at `/academics/curriculum/new` and `/academics/curriculum/:courseId/edit`, and five integrity rules the backend does not enforce yet get built. The pages follow the New agreement pattern: numbered sections on the left, a live summary with rule checks and the Ed-Fi record on the right. Designs are on the [EdForge Curriculum canvas](../courses-create-edit/index.html) (create, validation errors, edit).

Scope: the course catalog entry (Ed-Fi Course) only. Course offerings and sections are referenced where they constrain edits, not redesigned.

## Data model

A course is keyed by `schoolId` + `courseCode`, mirroring Ed-Fi Course (CourseCode + EducationOrganization). Source: `packages/shared-types/src/schemas/academics/course.schema.ts`.

| Field | Rule today | Ed-Fi | Editable after create |
| --- | --- | --- | --- |
| courseCode | 2–20 chars, `[A-Za-z0-9_-]`, unique per school | CourseCode (key) | No |
| courseName | 2–200 chars | CourseTitle | Yes, propagates to sections |
| academicSubject | CDC descriptor (15 values) | via AcademicSubject rollup | Yes |
| subjectArea | derived from academicSubject, or set directly | AcademicSubjectDescriptor | Derived |
| curriculumRef | CDC\_NCF\_2076 · CAMBRIDGE\_IGCSE · IB\_MYP · TEKS · CCSS; defaults from archetype | extension | Yes |
| gradeLevels | 1–15 values, ≤10 chars each | OfferedGradeLevels | Yes, with limits (new rule 2) |
| courseType | 9 values (required … vocational) | CourseLevelCharacteristic | Yes |
| credits | 0–12 | MaximumAvailableCredits | Yes, future report cards |
| creditType | 6 values, optional | CourseLevelCharacteristic | Yes |
| typicalDuration | semester · year · quarter · trimester | AcademicTerm | Yes |
| periodsPerWeek | integer 1–20, optional | extension | Yes |
| prerequisites / corequisites | ≤10 / ≤5 course ids, same school | extension | Yes |
| stateSubjectCode | ≤20 chars, optional (CDC/NEB code) | CourseIdentificationCode | Yes |
| description / objectives | ≤2000 chars / ≤20 × 500 chars | CourseDescription | Yes |
| textbooks | ≤20 materials, ISBN ≤17 | extension | Yes |
| isActive | soft-delete flag | (none) | Via deactivate only |

## Rules already enforced

Seven rules exist in `server/application/microservices/academics/src/courses/courses.service.ts`; the new pages surface each one before submit rather than after.

| Rule | Where | Failure today |
| --- | --- | --- |
| School must exist | createCourse | 404 |
| Course code unique within the school | assert-unique helper | 409 Conflict |
| Course code immutable | updateCourseSchema omits it | field ignored |
| Subject area or academic subject required; area derived from subject | createCourse, updateCourse | 400 |
| Prerequisites exist in the same school | validatePrerequisites | 400 |
| A course is not its own prerequisite | updateCourse | 400 |
| Deactivate blocked while active sections exist | deleteCourse | 400 |

Also in place: a rename propagates to denormalized sections (non-blocking), and curriculumRef defaults from the tenant archetype (PABSON → CDC\_NCF\_2076).

## New rules to build

Five rules block a save (backend, returned as typed errors) and three only warn (shown on the page, never block). Every blocking rule is also checked in the form so the person sees it before pressing Create.

| # | Rule | Kind | When |
| --- | --- | --- | --- |
| 1 | Every grade in gradeLevels is one of the school's enabledGradeLevels | Block | Create, edit |
| 2 | A grade can't be removed while the course has an active section in that grade | Block | Edit |
| 3 | Prerequisites and corequisites form no cycle (A→B→A), checked across the chain | Block | Create, edit |
| 4 | A course can't be both a prerequisite and a corequisite of the same course | Block | Create, edit |
| 5 | Course type and credit type don't contradict (e.g. type AP with credit type honors) | Block | Create, edit |
| 6 | Another active course has the same name and overlapping grades | Warn, names the matches | Create, rename |
| 7 | Grades fall outside the subject's CDC band (e.g. Physics in Grade 7; Optional Mathematics outside 9–10) | Warn | Create, edit |
| 8 | Edit impact: changing name, credits, periods, duration or grades lists what it touches (N sections, exams, timetables) and what stays (issued report cards) | Inform | Edit |

Notes on each:

1. **Grades vs school.** The school's labels are the design (school-first); rule 1 checks membership only, never against the archetype's canonical taxonomy. The picker only offers enabled grades, so this mostly guards the API.
2. **Grade removal.** Query active sections for the course grouped by grade; refuse with the grades and section counts. The edit page locks those chips and says why.
3. **Cycles.** A depth-first walk over prerequisite + corequisite edges in the same school, max 10 hops. Self-reference stays as today.
4. **Pre/co overlap.** Set intersection on the two arrays.
5. **Type vs credit.** Allowed pairs: honors→honors/academic; ap→ap; ib→ib; dual\_enrollment→dual\_enrollment; elective→elective/academic; others→academic/elective. Empty creditType defaults from courseType.
6. **Duplicates.** Case- and space-insensitive name match plus any shared grade, among active courses in the school. Today's data already has two "Algebra I" for Grades 6–7 (MATH-08476, MATH-37587).
7. **Bands.** Read from the CDC catalog (`packages/shared-types/src/archetype/pabson-courses.ts`) and the academic-subject descriptor notes; archetype-aware, so a GENERIC school sees no CDC warning.
8. **Impact.** Name changes already propagate to sections; credits and periods change future report cards and timetables only. The page shows the counts before save, and the save confirmation repeats them.

## Frontend fixes

Six defects seen on edforge.app (Scoggins test school, 2026-11-16) are fixed by the new pages or need a small change on the list.

| Defect | Fix |
| --- | --- |
| Course type and Duration are labelled "optional" but are required by the schema | Required markers match `createCourseSchema` exactly |
| On submit, errors sit above the fold; the button seems to do nothing | Error summary at the top with links that focus each field; section numbers turn red |
| A newly created course doesn't appear at the top of the list | After create, go to the new course's page (or highlight its row with a toast link) |
| The list's Type column shows the level ("Standard") not courseType | Rename the column "Level" or show courseType |
| The summary band recounts to the search results | Keep school-wide totals; show "12 of 30 match" in the table footer |
| Subject chips use fixed hex colours (Mathematics #7F77DD is 3.9:1 on white) | Map subjects to the crayon tokens (`subject-colors.ts`) |

Routes and components:

- New `routes/curriculum/new.tsx` and `routes/curriculum/$courseId.edit.tsx` replace `CourseDrawer`; both render one `CourseForm` with a `mode`.
- The row click quick-view drawer stays for reading; its Edit button goes to the edit route.
- Code suggestion keeps today's behaviour (from subject + grades), formatted like the catalog (`NCF-<SUBJ>-G<grades>`), with a live availability check.

## API contract

Two new read endpoints feed the live checks and the edit impact; create and update keep their routes and add typed error codes. The frontend branches on `code`, never on the message.

| Endpoint | Purpose | Returns |
| --- | --- | --- |
| `GET /courses/code-availability?schoolId&code` | Live code check | `{ available, suggestion? }` |
| `POST /courses/validate` | Dry run of create or update; runs every rule, saves nothing | `{ errors[], warnings[] }`, each `{ code, field, message, meta }` |
| `GET /courses/:courseId/impact` | What an edit would touch | `{ activeSectionsByGrade, examCount, timetableSlots }` |

Error codes (400 unless noted):

| Code | Rule | meta |
| --- | --- | --- |
| `COURSE_CODE_TAKEN` (409) | Unique code | `existingCourseId` |
| `COURSE_GRADE_NOT_OFFERED` | Rule 1 | `grades[]` |
| `COURSE_GRADE_HAS_SECTIONS` | Rule 2 | `{ grade, sectionCount }[]` |
| `COURSE_PREREQ_CYCLE` | Rule 3 | `path[]` (course codes) |
| `COURSE_PREREQ_COREQ_OVERLAP` | Rule 4 | `courseIds[]` |
| `COURSE_CREDIT_TYPE_MISMATCH` | Rule 5 | `{ courseType, creditType }` |
| `COURSE_HAS_ACTIVE_SECTIONS` | Deactivate guard (exists) | `sectionCount` |

Warnings (rules 6–7) come only from `/validate`, as `COURSE_POSSIBLE_DUPLICATE` (`matches[]`) and `COURSE_GRADE_OUTSIDE_BAND` (`band`).

Each new route is a three-file change: the Nest controller, `server/lib/tenant-api-prod.json` + `route-map.json`, then `npm run openapi:generate`. Rule 2 and `/impact` read sections from the same academics table, so no cross-service IAM grant is needed.

## Acceptance criteria

Done when each scenario below passes as a unit test (service), a component test (form) and one prod smoke in the Scoggins test school.

- [ ] Create Computer Science (Optional Computer Science, Grades 6–8, Elective, 1 credit, 4 periods): saves, opens the new course page, code NCF-OCS-G68
- [ ] Code `MATH 08476` is refused in the form and by the API with the character rule
- [ ] Code `MATH-08476` returns `COURSE_CODE_TAKEN` and links the existing course
- [ ] Credits 15 and periods 0 are refused with their ranges
- [ ] Course type or duration left empty is refused, and both are marked required
- [ ] Name "Algebra I" with Grades 6, 7 warns with both matches and still saves on confirm
- [ ] A grade outside the school's enabled grades returns `COURSE_GRADE_NOT_OFFERED`
- [ ] Physics with Grade 7 in a PABSON school warns; the same in a GENERIC school does not
- [ ] Prerequisite chain A→B, then B→A returns `COURSE_PREREQ_CYCLE` with the path
- [ ] Same course as prerequisite and corequisite returns `COURSE_PREREQ_COREQ_OVERLAP`
- [ ] Type AP with credit type honors returns `COURSE_CREDIT_TYPE_MISMATCH`
- [ ] Edit: code field is read-only and the API ignores a sent code
- [ ] Edit: removing a grade with active sections returns `COURSE_GRADE_HAS_SECTIONS`; the chip is locked with the count
- [ ] Edit: renaming shows the section count before save and updates those sections after
- [ ] Edit: the summary lists every changed field, old → new
- [ ] Deactivate stays disabled while sections are active and names how many
- [ ] Error summary links move focus to each field; screen readers announce it (role=alert)
- [ ] All new text meets 4.5:1 in Daylight and Dusk

## Open questions

- Should a likely duplicate (rule 6) block for non-admins, or always only warn?
- Should changing the subject on a course with sections be allowed? It changes the Ed-Fi subject area on future reports.
- Is the type–credit pairing in rule 5 right for PABSON schools, or should creditType be hidden for them?
- After create, open the new course page, or return to the list with the row highlighted?
- Do the two existing Algebra I courses (MATH-08476, MATH-37587) get merged, or is one a deliberate second track?
