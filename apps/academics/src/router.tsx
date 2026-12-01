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
 * - /classrooms/report-card → Report card page
 * - /curriculum → Curriculum module (courses, grade levels, standards)
 * - /curriculum/create → Add course page
 * - /curriculum/$courseId/edit → Edit course page
 * - /students → Students module
 *
 * Legacy routes (/scheduling, /grades, /attendance, etc.) redirect to /classrooms.
 */

import {
    createRoute,
    createRootRoute,
    Outlet,
    redirect,
} from '@tanstack/react-router'
import { createRemoteRouter } from '@edforge/config/remote-router'
import { MfeNotFoundBoundary } from '@edforge/ui'
import { z } from 'zod'
import { AcademicsLayout } from './layouts/AcademicsLayout'
import { Overview } from './routes/overview'
import { StudentsModule } from './routes/students'
import { parseStudentsSearch } from './lib/school/students-search'
import { StudentProfilePage } from './routes/students/$studentId'
import { AddStudentPage } from './components/school/students/AddStudentPage'
import { ImportStudentsPage } from './components/school/students/ImportStudentsPage'
import { StudentReportsPage } from './components/school/students/StudentReportsPage'
import { TeachersModule } from './routes/teachers'
import { EnrollmentModule } from './routes/enrollment'
import { CalendarModule } from './routes/calendar'
import { CurriculumModule } from './routes/curriculum'
import { parseCurriculumSearch } from './lib/school/curriculum-search'
import { ExamsModule } from './routes/exams'
import { ExamDetailModule } from './routes/exams/$examId'
import { ExamCreatePage } from './routes/exams/new'
import { ExamEditPage } from './routes/exams/$examId.edit'
import { CourseDetailPage } from './routes/curriculum/$courseId'
import { CourseCreatePage } from './routes/curriculum/create'
import { CourseEditPage } from './routes/curriculum/$courseId.edit'
import { ReportCardPage } from './routes/grades/report-card'
import { validateExamsSearch, validateExamDetailSearch, validateExamFormSearch } from './lib/exams/search'

// Classrooms — consolidated Scheduling + Grades + Attendance
import { ClassroomsModule } from './routes/classrooms'
import { parseClassroomsSearch } from './lib/school/classrooms-search'
import { ClassroomDetailPage } from './routes/classrooms/$sectionId'
import { parseClassroomSearch } from './lib/classroom-search'
import { SectionCreatePage } from './routes/classrooms/create'
import { SectionEditPage } from './routes/classrooms/$sectionId.edit'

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
interface OverviewSearch {
    arrange?: boolean
}

const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: Overview,
    validateSearch: (search: Record<string, unknown>): OverviewSearch => (search.arrange === true || search.arrange === '1' || search.arrange === 1 ? { arrange: true } : {}),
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

// Kept as a redirect so the path doesn't fall through to /students/$studentId.
const studentProfilesRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/students/profiles',
    beforeLoad: () => {
        throw redirect({ to: '/students' })
    },
})

// The old register import moved into Import students.
const studentIemisImportRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/students/import/iemis',
    beforeLoad: () => {
        throw redirect({ to: '/students/import' })
    },
})

// The old official-returns page moved into Students › Reports.
const reportsGovernmentRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/reports/government',
    beforeLoad: () => {
        throw redirect({ to: '/students/reports' })
    },
})

// Teachers
const teachersRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/teachers',
    component: TeachersModule,
})

// Calendar
const calendarRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/calendar',
    component: CalendarModule,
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
})

// Report Card: /classrooms/report-card
const reportCardRoute = createRoute({
    getParentRoute: () => classroomsLayoutRoute,
    path: '/report-card',
    component: ReportCardPage,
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
})

// ============================================================================
// LEGACY REDIRECTS — Redirect old routes to /classrooms
// ============================================================================

const schedulingRedirectRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/scheduling',
    beforeLoad: () => {
        throw redirect({ to: '/classrooms', search: { tab: undefined } })
    },
    component: () => null,
})

const schedulingDetailRedirectRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/scheduling/$sectionId',
    beforeLoad: ({ params }) => {
        throw redirect({ to: '/classrooms/$sectionId', params: { sectionId: params.sectionId }, search: {} })
    },
    component: () => null,
})

const gradesRedirectRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/grades',
    beforeLoad: () => {
        throw redirect({ to: '/classrooms', search: { tab: 'gradebook' } })
    },
    component: () => null,
})

const attendanceRedirectRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/attendance',
    beforeLoad: () => {
        throw redirect({ to: '/classrooms', search: { tab: 'attendance' } })
    },
    component: () => null,
})

const attendanceDashboardRedirectRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/attendance/dashboard',
    beforeLoad: () => {
        throw redirect({ to: '/classrooms', search: { tab: 'attendance' } })
    },
    component: () => null,
})

const schedulesRedirectRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/schedules',
    beforeLoad: () => {
        throw redirect({ to: '/classrooms', search: { tab: undefined } })
    },
    component: () => null,
})

const timetablesRedirectRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/timetables',
    beforeLoad: () => {
        throw redirect({ to: '/classrooms', search: { tab: undefined } })
    },
    component: () => null,
})

const gradebooksRedirectRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/gradebooks',
    beforeLoad: () => {
        throw redirect({ to: '/classrooms', search: { tab: 'gradebook' } })
    },
    component: () => null,
})

const assessmentsRedirectRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/assessments',
    beforeLoad: () => {
        throw redirect({ to: '/classrooms', search: { tab: 'gradebook' } })
    },
    component: () => null,
})

const examsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/exams',
    component: ExamsModule,
    validateSearch: validateExamsSearch,
})

// Wave 4: full-page create and edit. Static /exams/new outranks /exams/$examId;
// the routes always exist (safe to deep-link), their entry points follow acadExamForm.
const examCreateRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/exams/new',
    component: ExamCreatePage,
    validateSearch: validateExamFormSearch,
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

const gradeLevelsRedirectRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/grade-levels',
    beforeLoad: () => {
        throw redirect({ to: '/curriculum', search: { tab: 'grade-levels' } })
    },
    component: () => null,
})

const coursesRedirectRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/courses',
    beforeLoad: () => {
        throw redirect({ to: '/curriculum', search: { tab: 'courses' } })
    },
    component: () => null,
})

const standardsRedirectRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/standards',
    beforeLoad: () => {
        throw redirect({ to: '/curriculum', search: { tab: 'standards' } })
    },
    component: () => null,
})

const sectionRosterRedirectRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/sections/$sectionId/roster',
    beforeLoad: ({ params }) => {
        throw redirect({ to: '/classrooms/$sectionId', params: { sectionId: params.sectionId }, search: { tab: 'people' } })
    },
    component: () => null,
})

const rosteringRedirectRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/rostering',
    beforeLoad: () => {
        throw redirect({ to: '/classrooms', search: { tab: undefined } })
    },
    component: () => null,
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
    studentProfilesRoute,
    studentIemisImportRoute,
    reportsGovernmentRoute,
    teachersRoute,
    calendarRoute,
    // Classrooms (nested tree)
    classroomsLayoutRoute.addChildren([
        classroomsIndexRoute,
        classroomsCreateRoute,
        reportCardRoute,
        classroomEditRoute,
        classroomDetailRoute,
    ]),
    // Legacy redirects
    schedulingRedirectRoute,
    schedulingDetailRedirectRoute,
    gradesRedirectRoute,
    attendanceRedirectRoute,
    attendanceDashboardRedirectRoute,
    schedulesRedirectRoute,
    timetablesRedirectRoute,
    gradebooksRedirectRoute,
    assessmentsRedirectRoute,
    examsRoute,
    examCreateRoute,
    examEditRoute,
    examDetailRoute,
    gradeLevelsRedirectRoute,
    coursesRedirectRoute,
    standardsRedirectRoute,
    sectionRosterRedirectRoute,
    rosteringRedirectRoute,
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
})

declare module '@tanstack/react-router' {
    interface Register {
        router: typeof router
    }
}
