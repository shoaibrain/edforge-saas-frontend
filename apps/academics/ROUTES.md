# Academics: route → component trace

Traced on `main` at `51b999d` (18 Dec 2026) for the Academics build (AC-01 … AC-17).
Read this before editing any Academics screen: the file whose name looks like the
page is often not the one that renders (repo `CLAUDE.md`, "The route→component trace").
Re-check a row against the router before you edit; update this file in the same PR
when a route or the component it renders changes.

## How a URL reaches Academics

1. `apps/shell/src/router.tsx` — `academicsRoute`, path `/academics/$` (splat), lazy-loads
   `@edforge/academics/module` (`AcademicsModule`). Static Shell routes outrank the splat:
   `/academics/setup`, `/academics/setup/{rooms,classes,day,timetable,year}` are **Shell**
   pages (`apps/shell/src/pages/academics-setup/*`), not Academics.
2. `apps/academics/src/router.tsx` — `basepath: '/academics'`, root layout
   `layouts/AcademicsLayout.tsx`. Paths below are relative to `/academics`.
3. Most pages branch on `useIsPhone()`: the phone tree is a different component, so a
   change to the desktop component alone does not reach the phone.

## Approved screens → today's code

| Approved screen (manifest id) | URL today | Route component (`router.tsx`) | What renders (tab / mode → component) | Plan task |
|---|---|---|---|---|
| `academics-overview-overview` | `/academics/` | `routes/overview.tsx` → `routes/OverviewToday.tsx` | Phone: `MobilePageFrame` + same blocks. Desktop: `PageHero`, `TermStrip` (`components/overview/AcademicsRollup`), `AttendanceToday`, `NeedsYou`, `ExamsThisYear`, `ComingUpList` (`components/overview/LandingBlocks`), `SetUp` | AC-15 |
| `academics-students-list` | `/academics/students` | `routes/students/index.tsx` `StudentsModule` | Phone: `components/school/students/PhoneStudents.tsx` (`?tab=families` → `phone/PhoneFamilies`/`PhoneFamily`, `?tab=enrollments` → `phone/PhoneEnrollments`). Desktop: `StudentsPage` → `Tabs`: default `StudentsTab` (`components/school/students/StudentsTab.tsx`), `enrollments` → `EnrollmentsTab`, `families` → `FamiliesTab` / `?view=people` → `GuardiansTab` | AC-03 (Enrollments, Families, Guardians tabs go: D2) |
| `academics-students-record` | `/academics/students/$studentId` | `routes/students/$studentId.tsx` `StudentProfilePage` | Desktop `?tab=`: `overview` (also `classes`, `results`) → `components/students/profile/OverviewTab.tsx`; `profile` → `ProfileTab`; `enrollment` → `EnrollmentTab`; `family` → `FamilyTab`; `documents` → `DocumentsTab`; `demographics` → `DemographicsTab` (6 desktop tabs in `TabId`; `classes` and `results` are phone-only, 8 in all). Phone: no tab → `profile/phone/PhoneStudent`; `results` → `PhoneResults`; other tabs → `PhoneStudentSection` wrapping the desktop tab content. Loading on phone is a `MobilePageFrame` | AC-04 (8 tabs → 4) |
| `academics-students-admit` | `/academics/students/new` | `components/school/students/AddStudentPage.tsx` (1,005 lines; imported directly by the router) | One page, no tabs | AC-05 |
| `academics-students-import` | `/academics/students/import` | `components/school/students/ImportStudentsPage.tsx` (673 lines) | One page | AC-06 |
| `academics-classes-list` | `/academics/classrooms` | `routes/classrooms/index.tsx` `ClassroomsModule` | `?tab=attendance` → `components/school/attendance/AttendanceTab` (whole page, both sizes). Phone + `classrooms` → `components/school/classrooms/PhoneClassrooms`. Desktop `ClassroomsPage` tabs: `classrooms` → `components/school/classrooms/ClassroomsTab`, `gradebook` → `components/school/gradebook/GradebookTab`, `policies` → `components/school/policies/PoliciesTab` | AC-07 (policies → Settings: D4) |
| `academics-classes-classroom-stream` | `/academics/classrooms/$sectionId` | `routes/classrooms/$sectionId.tsx` `ClassroomDetailPage` | Phone: `components/classrooms/classroom-page/PhoneClassroom` (pushed tabs: `people` → `PeopleTab`, `progress` → `ProgressTab`, `classwork` → `ClassworkTab`). Desktop tabs: `overview` → `components/classrooms/overview/OverviewTab` (not the student-profile `OverviewTab` of the same name), `classwork` → `classwork/ClassworkTab`, `people` → `people/PeopleTab`, `progress` → `progress/ProgressTab`. `?mode=close` → `people/CloseClassroomPage`. Header action `classroom-page/EnterMarksAction` | AC-08 |
| `academics-classes-rollcall` | `/academics/classrooms/$sectionId?tab=progress&mode=attendance` | via `ClassroomDetailPage` → `ProgressTab` | `ProgressTab` `search.mode === 'attendance'` → `progress/steps/TakeAttendanceStep.tsx` → phone `steps/attendance/PhoneRollCall`, desktop `DesktopRollCall` (local function in the same file) | AC-09 (own task screen; FS-16) |
| `academics-meetings` | `/academics/meetings` | `routes/meetings.tsx` `MeetingsRoute` → `components/meetings/MeetingsPage` | Board: `MeetingBoard` (desktop) / `MeetingRows` (phone); `OpenTimesPanel` and `DayForm` are drawers. Off when `acadPtm` is off (entry `MeetingsLink` on the Classes head is hidden too) | pending batch 4-7 |
| `academics-meetings-outcomes` | `/academics/meetings/$ptmId/outcomes` | `routes/meetings.tsx` `MeetingOutcomesRoute` → `components/meetings/OutcomesPage` | `?teacher=` picks a room (managers) | pending batch 4-7 |
| `academics-student-papers` | `/academics/students/$studentId/papers` | `routes/papers.tsx` `StudentPapersRoute` → `components/papers/PapersPage` | Shelf of `PaperThumb` cards + open paper beside it (desktop) or in a drawer (phone); `AddPaperSheet`, `ReplacePaperSheet`, `HoldSheet` are drawers. Entry: "Open papers" in `components/students/profile/DocumentsTab`. Off when `acadStudentDocuments` is off | pending batch 4-7 |
| `academics-student-leaving` | `/academics/students/$studentId/leaving` | `routes/leaving.tsx` `StudentLeavingRoute` → `components/leaving/LeavingPage` | Form on the left; `TransferCertificate` (school paper) on the right when `acadTransferCertificate` is on, else a "What changes" list. Entry: Transfer out and Withdraw in `components/school/students/StudentQuickLook` → `StudentsTab`. Leaders only | pending batch 4-7 |
| `academics-classes-marks` | `/academics/classrooms/$sectionId?tab=progress&mode=marks` and `/academics/exams/$examId?tab=marks` | `ProgressTab` / `ExamDetailPage` | Classroom: `ProgressTab` `mode === 'marks'` → `progress/steps/RecordMarksStep`; `mode === 'finalize'` → `steps/FinalizeStep`. Exam: `tab === 'marks'` → `components/exams/detail/MarksTab` (phone renders it full screen) | AC-10 |
| `academics-classes-marks-bring` | none | — | No code. Photo reading (Bedrock) is out of V1 (errata E-6) | AC-10, hidden in V1 |
| `academics-exams-list` | `/academics/exams` | `routes/exams/index.tsx` `ExamsModule` | Phone → `components/exams/phone/PhoneExams`; desktop → `routes/exams/ExamsPage.tsx` | AC-11 |
| `academics-exams-exam` | `/academics/exams/$examId` | `routes/exams/$examId.tsx` → `routes/exams/ExamDetailPage.tsx` | `ExamHero` (`components/exams/detail/ExamHero`) over tabs: `overview` → `ExamOverviewTab`, `subjects`, `marks` → `MarksTab`, `cards` → `ResultCardsTab`. Phone with no tab → its own overview branch. `/exams/$examId/edit` → `routes/exams/$examId.edit.tsx` | AC-12 |
| `academics-exams-new` | `/academics/exams/new`, `/academics/exams/plan` | `routes/exams/new.tsx`, `routes/exams/plan.tsx` | `new` → `components/exams/form/ExamFormPage` (`mode="create"`); `plan` → `components/exams/plan/PlanYearPage` | AC-13 |
| `academics-exams-check-marks` | none | — | No checking desk today; nearest is the exam `MarksTab`. A per-paper checking desk is out of V1 (one sitting per paper) | AC-10 |
| `academics-exams-results` | `/academics/exams/$examId?tab=cards` | `ExamDetailPage` | `tab === 'cards'` → `components/exams/detail/ResultCardsTab` | AC-13 (gets its own route) |
| `academics-curriculum-courses` | `/academics/curriculum` | `routes/curriculum/index.tsx` `CurriculumModule` | Phone in portrait (`useIsPhonePortrait`) with no tab or `?tab=courses` → `components/school/curriculum/PhoneCurriculum` (a plain list, no tabs). Otherwise `CurriculumTabs`: `courses` → `components/school/curriculum/CoursesTab`, `grade-map` → `GradeMapTab`, `standards` → `StandardsTab`. Course pages: `/curriculum/$courseId`, `/create`, `/$courseId/edit` | AC-14 |
| `academics-library-desk` | none | — | No route or code. Library v1 backend exists behind `acadLibrary` (off for Scoggins); types in shared-types 0.125.0 `schemas/academics/library.schema` | AC-17 |

## Routes with no approved screen

- `/academics/students/reports` → `components/school/students/StudentReportsPage`
- `/academics/students/enrollment` → `routes/enrollment` `EnrollmentModule`
- `/academics/classrooms/create`, `/academics/classrooms/$sectionId/edit` → `routes/classrooms/create.tsx`, `$sectionId.edit.tsx`
- `/academics/classrooms?tab=attendance|gradebook|policies` (see Classes above)

Each needs a decision in its AC task: fold into an approved screen, move (policies → Settings), or delete.

## Name traps found while tracing

- Two `OverviewTab`s: `components/classrooms/overview/OverviewTab.tsx` (classroom) and `components/students/profile/OverviewTab.tsx` (student).
- `AttendanceTab` under `components/school/attendance/` is the Classes list's attendance tab, not Take attendance; Take attendance is `progress/steps/TakeAttendanceStep.tsx`.
- `DesktopRollCall` has no file of its own; it lives inside `TakeAttendanceStep.tsx`.
- Curriculum switches on phone *portrait*, not `useIsPhone()`: a phone in landscape gets the desktop tabs.
- The URL says `classrooms`; the UI says "Classes". URLs stay as they are.
