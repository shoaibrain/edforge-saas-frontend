/**
 * Academics Router Configuration
 *
 * Defines the internal routing for the Academics micro-frontend.
 *
 * Route consolidation:
 * - /classrooms → Unified Classrooms module (replaces /scheduling, /grades, /attendance)
 * - /classrooms/create → Section create page
 * - /classrooms/$sectionId → Classroom detail page
 * - /classrooms/$sectionId/edit → Section edit page
 * - /curriculum → Curriculum module (courses, grade levels, standards)
 * - /curriculum/create → Add course page
 * - /curriculum/$courseId/edit → Edit course page
 * - /students → Students module
 *
 * Old URLs (/scheduling, /grades, /attendance, etc.) are redirected by the
 * shell's legacy table before this router sees them (S2-02).
 */

import {
    createRoute,
    lazyRouteComponent,
    createRootRoute,
    Outlet,
} from '@tanstack/react-router'
import { createRemoteRouter } from '@edforge/config/remote-router'
import { LOADING_DELAY_MS, LoadingState, MfeNotFoundBoundary } from '@edforge/ui'
import { AcademicsRouteError } from './components/common/AcademicsRouteError'
import { z } from 'zod'
import { AcademicsLayout } from './layouts/AcademicsLayout'
import { Overview } from './routes/overview'
import { parseStudentsSearch } from './lib/school/students-search'
import { parseCurriculumSearch } from './lib/school/curriculum-search'
import { validateExamsSearch, validateExamDetailSearch, validateExamFormSearch } from './lib/exams/search'

// Classrooms — consolidated Scheduling + Grades + Attendance
import { parseClassroomsSearch } from './lib/school/classrooms-search'
import { parseClassroomSearch } from './lib/classroom-search'
import { parseClassroomGuide } from './lib/school/classroom-guide'
import { parseTakeAttendanceSearch } from './lib/take-attendance'

// One chunk per area (named below), not one for the whole module: a phone on a slow
// link fetches the area it opens. Finer than this, the extra chunks cost more than they save.
const StudentReportsPage = lazyRouteComponent(() => import(/* webpackChunkName: "academics-students" */ './components/school/students/StudentReportsPage'), 'StudentReportsPage')
const ImportStudentsPage = lazyRouteComponent(() => import(/* webpackChunkName: "academics-students" */ './components/school/students/ImportStudentsPage'), 'ImportStudentsPage')
const AddStudentPage = lazyRouteComponent(() => import(/* webpackChunkName: "academics-students" */ './components/school/students/AddStudentPage'), 'AddStudentPage')
const StudentsModule = lazyRouteComponent(() => import(/* webpackChunkName: "academics-students" */ './routes/students'), 'StudentsModule')
const StudentProfilePage = lazyRouteComponent(() => import(/* webpackChunkName: "academics-students" */ './routes/students/$studentId'), 'StudentProfilePage')
const EnrollmentModule = lazyRouteComponent(() => import(/* webpackChunkName: "academics-students" */ './routes/enrollment'), 'EnrollmentModule')
const CurriculumModule = lazyRouteComponent(() => import(/* webpackChunkName: "academics-curriculum" */ './routes/curriculum'), 'CurriculumModule')
const ExamsModule = lazyRouteComponent(() => import(/* webpackChunkName: "academics-exams" */ './routes/exams'), 'ExamsModule')
const ExamDetailModule = lazyRouteComponent(() => import(/* webpackChunkName: "academics-exams" */ './routes/exams/$examId'), 'ExamDetailModule')
const ExamCreatePage = lazyRouteComponent(() => import(/* webpackChunkName: "academics-exams" */ './routes/exams/new'), 'ExamCreatePage')
const ExamPlanPage = lazyRouteComponent(() => import(/* webpackChunkName: "academics-exams" */ './routes/exams/plan'), 'ExamPlanPage')
const ExamEditPage = lazyRouteComponent(() => import(/* webpackChunkName: "academics-exams" */ './routes/exams/$examId.edit'), 'ExamEditPage')
const CourseDetailPage = lazyRouteComponent(() => import(/* webpackChunkName: "academics-curriculum" */ './routes/curriculum/$courseId'), 'CourseDetailPage')
const CourseCreatePage = lazyRouteComponent(() => import(/* webpackChunkName: "academics-curriculum" */ './routes/curriculum/create'), 'CourseCreatePage')
const CourseEditPage = lazyRouteComponent(() => import(/* webpackChunkName: "academics-curriculum" */ './routes/curriculum/$courseId.edit'), 'CourseEditPage')
const EnterScoresPage = lazyRouteComponent(() => import(/* webpackChunkName: "academics-classrooms" */ './routes/classrooms/$sectionId.marks'), 'EnterScoresPage')
const BringScoresPage = lazyRouteComponent(() => import(/* webpackChunkName: "academics-classrooms" */ './routes/classrooms/$sectionId.marks.bring'), 'BringScoresPage')
const ClassroomsModule = lazyRouteComponent(() => import(/* webpackChunkName: "academics-classrooms" */ './routes/classrooms'), 'ClassroomsModule')
const ClassroomDetailPage = lazyRouteComponent(() => import(/* webpackChunkName: "academics-classrooms" */ './routes/classrooms/$sectionId'), 'ClassroomDetailPage')
const SectionCreatePage = lazyRouteComponent(() => import(/* webpackChunkName: "academics-classrooms" */ './routes/classrooms/create'), 'SectionCreatePage')
const TakeAttendancePage = lazyRouteComponent(() => import(/* webpackChunkName: "academics-classrooms" */ './components/attendance/take-attendance/TakeAttendancePage'), 'TakeAttendancePage')
const SectionEditPage = lazyRouteComponent(() => import(/* webpackChunkName: "academics-classrooms" */ './routes/classrooms/$sectionId.edit'), 'SectionEditPage')

// ============================================================================
// ROOT ROUTE
// ============================================================================

const rootRoute = createRootRoute({
    component: () => (
        <AcademicsLayout>
            <Outlet />
        </AcademicsLayout>
    ),
})

// ============================================================================
// ROUTES
// ============================================================================

// Overview (Index)
const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: Overview,
})

// Students
const studentsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/students',
    component: StudentsModule,
    validateSearch: parseStudentsSearch,
})

const studentNewRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/students/new',
    component: AddStudentPage,
    validateSearch: (search: Record<string, unknown>) => ({
        finish: z.string().uuid().optional().catch(undefined).parse(search.finish),
        sibling: z.string().uuid().optional().catch(undefined).parse(search.sibling),
    }),
})

const studentImportRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/students/import',
    component: ImportStudentsPage,
})

const studentReportsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/students/reports',
    component: StudentReportsPage,
})

const studentEnrollmentRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/students/enrollment',
    component: EnrollmentModule,
})

const STUDENT_TABS = ['overview', 'profile', 'enrollment', 'family', 'documents', 'demographics', 'results', 'classes'] as const

interface StudentProfileSearch {
    tab?: (typeof STUDENT_TABS)[number]
    /** Phones: the result card the results screen opens. */
    card?: string
    /** Phones: the family the record was opened from, for its back. */
    family?: string
}

const studentProfileRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/students/$studentId',
    component: StudentProfilePage,
    validateSearch: (search: Record<string, unknown>): StudentProfileSearch => ({
        tab: z
            .enum(STUDENT_TABS)
            .optional()
            .catch(undefined)
            .parse(search.tab),
        card: z.string().min(1).max(64).optional().catch(undefined).parse(search.card),
        family: z.string().min(1).max(64).optional().catch(undefined).parse(search.family),
    }),
})

// ============================================================================
// CLASSROOMS — Nested route tree
// ============================================================================

// Layout route: /classrooms (passthrough)
const classroomsLayoutRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/classrooms',
    component: () => <Outlet />,
})

// Index: /classrooms (list page)
const classroomsIndexRoute = createRoute({
    getParentRoute: () => classroomsLayoutRoute,
    path: '/',
    component: ClassroomsModule,
    validateSearch: parseClassroomsSearch,
})

// Create: /classrooms/create
const classroomsCreateRoute = createRoute({
    getParentRoute: () => classroomsLayoutRoute,
    path: '/create',
    component: SectionCreatePage,
    validateSearch: (search: Record<string, unknown>): { grade?: string } =>
        typeof search.grade === 'string' && search.grade.trim() ? { grade: search.grade.trim() } : {},
})

// Detail: /classrooms/$sectionId
const classroomDetailRoute = createRoute({
    getParentRoute: () => classroomsLayoutRoute,
    path: '/$sectionId',
    component: ClassroomDetailPage,
    validateSearch: parseClassroomSearch,
})

// Edit: /classrooms/$sectionId/edit. A sibling of the detail route, not its child: the edit page
// replaces the detail page instead of rendering under it.
const classroomEditRoute = createRoute({
    getParentRoute: () => classroomsLayoutRoute,
    path: '/$sectionId/edit',
    component: SectionEditPage,
    validateSearch: parseClassroomGuide,
})

// Enter scores: /classrooms/$sectionId/marks?exam=. A sibling of the detail route, as the edit page is.
const classroomMarksRoute = createRoute({
    getParentRoute: () => classroomsLayoutRoute,
    path: '/$sectionId/marks',
    component: EnterScoresPage,
    validateSearch: (search: Record<string, unknown>): { exam?: string } =>
        typeof search.exam === 'string' && search.exam.trim() ? { exam: search.exam.trim() } : {},
})

// Take attendance: /classrooms/$sectionId/attendance, a sibling of the detail route like edit.
const takeAttendanceRoute = createRoute({
    getParentRoute: () => classroomsLayoutRoute,
    path: '/$sectionId/attendance',
    component: TakeAttendancePage,
    validateSearch: parseTakeAttendanceSearch,
})

// Bring scores in: /classrooms/$sectionId/marks/bring?exam=
const classroomBringRoute = createRoute({
    getParentRoute: () => classroomsLayoutRoute,
    path: '/$sectionId/marks/bring',
    component: BringScoresPage,
    validateSearch: (search: Record<string, unknown>): { exam?: string } =>
        typeof search.exam === 'string' && search.exam.trim() ? { exam: search.exam.trim() } : {},
})

// Old academics URLs (scheduling, gradebooks, courses…) are answered by the
// shell's legacy table (apps/shell/src/router/legacy-redirects.ts, S2-02).

const examsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/exams',
    component: ExamsModule,
    validateSearch: validateExamsSearch,
})

// Wave 4: full-page create and edit. Static /exams/new outranks /exams/$examId;
// the routes always exist (safe to deep-link).
const examCreateRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/exams/new',
    component: ExamCreatePage,
    validateSearch: validateExamFormSearch,
})

const examPlanRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/exams/plan',
    component: ExamPlanPage,
})

const examEditRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/exams/$examId/edit',
    component: ExamEditPage,
})

const examDetailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/exams/$examId',
    component: ExamDetailModule,
    validateSearch: validateExamDetailSearch,
})

// Curriculum - Consolidated view of courses, grade levels, and standards
const curriculumRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/curriculum',
    component: CurriculumModule,
    validateSearch: parseCurriculumSearch,
})

// Course detail - individual course view
const courseDetailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/curriculum/$courseId',
    component: CourseDetailPage,
    validateSearch: (search: Record<string, unknown>) => ({
        tab: z
            .enum(['overview', 'sections', 'standards'])
            .optional()
            .catch(undefined)
            .parse(search.tab),
    }),
})

// Add course - full page (replaces the drawer's create mode)
const courseCreateRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/curriculum/create',
    component: CourseCreatePage,
})

// Edit course - full page (replaces the drawer's edit mode)
const courseEditRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/curriculum/$courseId/edit',
    component: CourseEditPage,
})

// ============================================================================
// ROUTE TREE
// ============================================================================

const routeTree = rootRoute.addChildren([
    indexRoute,
    studentsRoute,
    studentNewRoute,
    studentImportRoute,
    studentReportsRoute,
    studentEnrollmentRoute,
    studentProfileRoute,
    // Classrooms (nested tree)
    classroomsLayoutRoute.addChildren([
        classroomsIndexRoute,
        classroomsCreateRoute,
        classroomEditRoute,
        classroomMarksRoute,
        takeAttendanceRoute,
        classroomBringRoute,
        classroomDetailRoute,
    ]),
    examsRoute,
    examCreateRoute,
    examPlanRoute,
    examEditRoute,
    examDetailRoute,
    // Other routes
    curriculumRoute,
    courseCreateRoute,
    courseDetailRoute,
    courseEditRoute,
])

/**
 * createRouter Factory
 * Uses 'memory' history by default to behave well within Shell,
 * but syncs with browser URL if basepath allows.
 */
export const router = createRemoteRouter({
    routeTree,
    basepath: '/academics', // IMPORTANT: Matches Shell mount point
    defaultNotFoundComponent: () => <MfeNotFoundBoundary mfe="academics" />, // M0.5 — was () => null which hid cross-MFE nav bugs
    defaultErrorComponent: AcademicsRouteError,
    defaultPendingMs: LOADING_DELAY_MS,
    defaultPendingComponent: () => <LoadingState delayMs={0} className="px-4 py-6 sm:px-6" />,
})

declare module '@tanstack/react-router' {
    interface Register {
        router: typeof router
    }
}
