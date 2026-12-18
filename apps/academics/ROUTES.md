# Academics: route → component trace

Traced on the Academics stack (AC-03 … AC-15) on 18 Dec 2026, from
`apps/shell/src/router.tsx` and `apps/academics/src/router.tsx`. A row whose code is still on
its own branch names it (`…-acNN` stands for `claude/project-thread-qky611-academics-acNN`).
Read this before editing any Academics screen: the file whose name looks like the
page is often not the one that renders (repo `CLAUDE.md`, "The route→component trace").
Re-check a row against the router before you edit; update this file in the same PR
when a route or the component it renders changes.

## How a URL reaches Academics

1. `apps/shell/src/router.tsx` — `academicsRoute`, path `/academics/$` (splat), renders
   `AcademicsRemote`: `RequirePermission` on `staff:view` (Parent and Student get Access
   Denied), then lazy `@edforge/academics/module` (`AcademicsModule`). Static Shell routes
   outrank the splat: `/academics/setup`, `/academics/setup/{rooms,classes,day,timetable,year}`
   are **Shell** pages (`apps/shell/src/pages/academics-setup/*`), not Academics.
2. `apps/academics/src/router.tsx` — `createRemoteRouter`, basepath `/academics`, root layout
   `layouts/AcademicsLayout.tsx`. Paths below are relative to `/academics`.
3. Families never enter `/academics`: their class opens under their own Today in the Shell
   (errata E-14), through `@edforge/academics/family` (see the classroom stream rows).
4. Pages draw their frame through `components/common/AcademicsPage` (phone: the kit's
   `MobilePageFrame`); where a page still branches on `useIsPhone()` the row says so.

## Approved screens → today's code

| Approved screen (manifest id) | URL | Route component (`router.tsx`) | What renders (tab / mode → component) | Plan task |
|---|---|---|---|---|
| `academics-overview-overview` | `/academics/` | `indexRoute` → `routes/overview.tsx` `Overview` → `routes/OverviewToday.tsx` | `AcademicsPage` with `SetupSteps` (empty school), `RoadCard` (the next exam), `AttendanceToday` (the Register; one line and its actions above 30 classes; not for a teacher), `AlsoWaiting`, all in `components/overview/` | AC-15 |
| `academics-students-list` | `/academics/students` | `studentsRoute` → `routes/students/index.tsx` `StudentsModule` | `components/school/students/StudentsList.tsx` at every size: the `DataTable` with presets (All, Active, Needs review, Left this year, Absent 5+ days), a row's quick look `StudentQuickLook` beside it on wide screens, a pushed record on a phone. The count line counts enrolled students | AC-03 |
| `academics-students-record` | `/academics/students/$studentId` | `studentProfileRoute` → `routes/students/$studentId.tsx` `StudentProfilePage` | `?tab=` (`lib/school/student-record-search` `RECORD_TABS`): `overview` → `components/students/record/OverviewPane`, `attendance` → `AttendancePane`, `results` (`&card=`) → `ResultsPane`, `family` → `FamilyPane`. The ⋯ More menu: Edit (phone), Add to a class, Add a guardian, Enrollment, Give a login, Re-enroll, Transfer, No show, Remove; on `…-rulings` also Documents → `record/DocumentsSheet` and Demographics → `record/DemographicsSheet` | AC-04 |
| `academics-students-admit` | `/academics/students/new` | `studentNewRoute` → `components/school/students/admit/AddStudentPage.tsx` (on `…-ac05`; before it, `components/school/students/AddStudentPage.tsx`) | One task screen: `admit/AdmitSteps` (five steps), `admit/AdmitPreview` beside it on wide screens, `admit/AdmitDone` after Admit; the model is `admit/useAdmission` | AC-05 |
| `academics-students-import` | `/academics/students/import` (`?step=match\|check`) | `studentImportRoute` → `components/school/students/ImportStudentsPage.tsx` | The SK-4 step kit (`ImportStepFrame`): Bring → Match → Check → Add, the stages in `students/import/ImportStages` (`BringStage`, `MatchStage`, `CheckStage`), the model `import/useImportFlow` | AC-06 |
| `academics-classes-list` | `/academics/classrooms` | `classroomsIndexRoute` → `routes/classrooms/index.tsx` `ClassroomsModule` | No `scheduling:view` → `ClassesDeniedPage`. Default → `components/school/classes/ClassesPage.tsx`: leads and counselors get `ClassesTable` (`DataTable` grouped by grade, `ClassQuickLook` beside it), a teacher gets `TeacherClasses` cards. `?tab=policies` → `PoliciesPage` (same file) → `components/school/policies/PoliciesTab`. `?tab=attendance&mode=report` → `components/school/attendance/AttendanceTab` → `MonthlyReport` (phone `PhoneMonthlyReport`); `?tab=attendance` without `mode=report` goes to the Overview | AC-07 |
| `academics-classes-classroom-stream` | `/academics/classrooms/$sectionId` | `classroomDetailRoute` → `routes/classrooms/$sectionId.tsx` `ClassroomDetailPage` | No tab: `components/classrooms/stream/ClassroomStreamPage` (`StreamView`, `StaffRail`, `SchedulePattern`; `?view=progress` → `StaffProgress`). Pushed workspaces: `?tab=classwork` → `classwork/ClassworkTab`, `people` → `people/PeopleTab`, `progress` → `progress/ProgressTab`. `?mode=close` → `people/CloseClassroomPage`. Header action `classroom-page/EnterMarksAction`. A family is refused here (`ClassesDenied`) on `…-followups` | AC-08 |
| `academics-classes-classroom-stream` (parent, student) | `/parent-portal/class/$sectionId`, `/student-portal/class/$sectionId` (Shell, under the family's Today; on `…-followups`) | Shell `parentPortalClassRoute` / `studentPortalClassRoute` → `apps/shell/src/pages/portal-shared/FamilyClassroomPage.tsx` `ParentClassroomPage` / `StudentClassroomPage` (only a class of the child's own, from `useStudentSections`) → lazy `@edforge/academics/family` (`src/family.tsx`) | `ClassroomStreamPage` with `FamilyRail`; `?view=progress` → `FamilyProgress`. Opened from the class names on Today (`apps/shell/src/pages/portal-shared/TodayTimeline` `classTo`) | AC-08 (errata E-14) |
| `academics-classes-rollcall` | `/academics/classrooms/$sectionId?tab=progress&mode=attendance` | `ClassroomDetailPage` (`search.mode === 'attendance'`, no class head) → `ProgressTab` | `ProgressTab` `mode === 'attendance'` → `progress/steps/TakeAttendanceStep.tsx` → phone `steps/attendance/PhoneRollCall`, desktop `DesktopRollCall` (local function in the same file) | AC-09 |
| `academics-classes-marks` | `/academics/exams/$examId/marks` (`?paper=&grade=&section=`) on `…-ac10`; classroom marks at `/academics/classrooms/$sectionId?tab=progress&mode=marks` | `examMarksRoute` → `routes/exams/$examId.marks.tsx` `ExamMarksModule` → `routes/exams/ExamMarksPage.tsx` | `components/exams/marks/`: `MarkLedger` (computer and iPad), `MarkBook` (a phone, one answer book at a time), `MarkRail` (`ShapeCard`, `LooksCard`), `MarkMenu`, `MarkSaveNotes`, `BringMarks`; old `/exams/$examId?tab=marks` links are sent here. Classroom: `ProgressTab` `mode === 'marks'` → `progress/steps/RecordMarksStep`, `mode === 'finalize'` → `steps/FinalizeStep` | AC-10 |
| `academics-classes-marks-bring` | none | — | No code. Photo reading (Bedrock) is out of V1 (errata E-6) | AC-10, hidden in V1 |
| `academics-exams-list` | `/academics/exams` | `examsRoute` → `routes/exams/index.tsx` `ExamsModule` → `routes/exams/ExamsPage.tsx` | One page at every size: `NextExam` and `EarlierYears` (`components/exams/list/YearParts`), the exams `DataTable` with `components/exams/list/ExamQuickLook` beside it; a phone opens the exam | AC-11 |
| `academics-exams-exam` | `/academics/exams/$examId` | `examDetailRoute` → `routes/exams/$examId.tsx` `ExamDetailModule` → `routes/exams/ExamDetailPage.tsx` | `components/exams/detail/ExamHero` (the lifecycle card), then `components/exams/routine/ExamRoutine`. Until `…-ac10` lands, `?tab=marks` → `components/exams/detail/MarksTab` (a phone: full screen); on `…-ac10` it redirects to `/exams/$examId/marks`. `/exams/$examId/edit` → `routes/exams/$examId.edit.tsx` `ExamEditPage` | AC-12 |
| `academics-exams-new` | `/academics/exams/new`; `/academics/exams/plan` | `examCreateRoute` → `routes/exams/new.tsx` `ExamCreatePage`; `examPlanRoute` → `routes/exams/plan.tsx` | Stack: `new` → `components/exams/form/ExamFormPage`, `plan` → `components/exams/plan/PlanYearPage`. On `…-ac13`: `new` → `components/exams/plan/PlanExamPage` (the Plan an exam task screen; `PlanStep`, `PaperDays`, `RoutinePaper`) and `/exams/plan` redirects to `/exams/new` | AC-13 |
| `academics-exams-check-marks` | `/academics/exams/$examId/check` on `…-ac10` | `examCheckRoute` → `routes/exams/$examId.check.tsx` `ExamCheckModule` → `routes/exams/ExamCheckPage.tsx` | The coordinator's desk: every paper by class, a cell opens that class's ledger at `/exams/$examId/marks`. Opened from the exam page's Check marks | AC-10 |
| `academics-exams-results` | `/academics/exams/$examId/results` | `examResultsRoute` → `routes/exams/$examId.results.tsx` `ExamResultsModule` → `routes/exams/ExamResultsPage.tsx` | `ExamHero`, then `components/exams/results/ResultSheet`; printing through `components/exams/ReportCardPrint` | AC-13 |
| `academics-curriculum-courses` | `/academics/curriculum` | `curriculumRoute` → `routes/curriculum/index.tsx` `CurriculumModule` | No tab or `?tab=courses` → `components/school/curriculum/CurriculumPage` at every size. `?tab=grade-levels` → `GradeMapTab`, `?tab=standards` → `StandardsTab`, each pushed in an `AcademicsPage`. Course pages: `/curriculum/$courseId` (`CourseDetailPage`), `/curriculum/create`, `/curriculum/$courseId/edit` | AC-14 |
| `academics-library-desk` | none | — | No route or code. Library v1 backend exists behind `acadLibrary` (off for Scoggins) | AC-17 |

## Routes with no approved screen

- `/academics/students/reports` → `components/school/students/StudentReportsPage`
- `/academics/students/enrollment` → `routes/enrollment` `EnrollmentModule`
- `/academics/classrooms/create`, `/academics/classrooms/$sectionId/edit` → `routes/classrooms/create.tsx` `SectionCreatePage`, `$sectionId.edit.tsx` `SectionEditPage`
- `/academics/classrooms?tab=policies` and `?tab=attendance&mode=report` (see Classes above), until Settings takes them (D4)

## Name traps found while tracing

- `ClassroomsModule` renders `ClassesPage` (`components/school/classes/`), not anything under `components/school/classrooms/`.
- `AttendanceTab` under `components/school/attendance/` is the monthly attendance report, not Take attendance; Take attendance is `progress/steps/TakeAttendanceStep.tsx`.
- `DesktopRollCall` has no file of its own; it lives inside `TakeAttendanceStep.tsx`.
- Two `AddStudentPage.tsx` until `…-ac05` lands: the router imports `students/admit/AddStudentPage.tsx` there and the old one goes.
- The record's panes are `components/students/record/*Pane`; `components/students/profile/` holds only its dialogs (Add a guardian, Add to a class…).
- The family classroom is the same `ClassroomStreamPage`, reached from the Shell, never through `ClassroomDetailPage`.
- The URL says `classrooms`; the UI says "Classes". URLs stay as they are.
