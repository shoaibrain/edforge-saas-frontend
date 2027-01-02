/**
 * Academics MFE mock layer — deterministic `page.route` mocks for the endpoints
 * the academics remote pages call on load (overview, students, classrooms,
 * curriculum, exams, teachers). Layer this ON TOP of the shell mocks
 * (mockShellApi) — routes registered later win, so these override the shell
 * catch-all. Reuses the E2E tenant/school/AY constants from role-data.mjs and
 * mirrors the endpoint map documented in docs/testing/rollout-playbook.md.
 *
 * The academics remote reads the active school from the `edforge-app` cookie
 * (seeded by seedRoleSession) + the shared school-context-channel, and gates
 * most pages on GET /schools/:id/academic-years/current — so that endpoint is
 * mocked first and is the one every page needs.
 *
 * Shapes follow apps/academics/src/services/academics.service.ts + school.service.ts.
 * Assertions in the specs stay on stable chrome (headings/tabs/aria-labels), so
 * the mocks only need to be valid enough for each page to render its shell.
 */

import type { Page } from '@playwright/test'
import { E2E_TENANT } from './role-data.mjs'
import { schoolDay } from './school-day'

const { schoolId: SCHOOL_ID, academicYearId: AY_ID, academicYearName: AY_NAME } = E2E_TENANT

// The school's day, not the UTC day: from 18:15 UTC Kathmandu is on tomorrow.
const today = () => schoolDay()
function json(body: unknown) {
  return { status: 200, contentType: 'application/json', body: JSON.stringify(body) }
}

/**
 * Deterministic roster shared across students/sections mocks. `fullName` is the
 * field StudentTable actually renders (accessorKey 'fullName') — include it
 * alongside first/last so both consumers resolve. `currentGradeLevel` is the
 * StudentResponseDto grade the Students list groups its rows by.
 */
export const ACADEMICS_ROSTER = [
  { id: 'stu-aarav', studentId: 'stu-aarav', firstName: 'Aarav', lastName: 'Sharma', fullName: 'Aarav Sharma', gradeLevel: '9', currentGradeLevel: '9', status: 'active', studentNumber: '001' },
  { id: 'stu-bhavna', studentId: 'stu-bhavna', firstName: 'Bhavna', lastName: 'Poudel', fullName: 'Bhavna Poudel', gradeLevel: '9', currentGradeLevel: '9', status: 'active', studentNumber: '002' },
  { id: 'stu-chandra', studentId: 'stu-chandra', firstName: 'Chandra', lastName: 'Thapa', fullName: 'Chandra Thapa', gradeLevel: '10', currentGradeLevel: '10', status: 'active', studentNumber: '003' },
]

/**
 * The seeded classroom's id. A UUID because the classroom page refuses any other
 * id as "Classroom not found" before it reads (routes/classrooms/$sectionId.tsx),
 * as the server's ids always are.
 */
export const ACADEMICS_SECTION_ID = '3f6c1a2e-8b4d-4c7a-9e21-5d0b7f3a9c64'

const SECTION = {
  sectionId: ACADEMICS_SECTION_ID,
  id: ACADEMICS_SECTION_ID,
  schoolId: SCHOOL_ID,
  sectionName: 'Grade 9 Math',
  sectionNumber: 'A',
  subjectArea: 'mathematics',
  courseId: 'course-math',
  courseName: 'Mathematics',
  primaryTeacherId: 'teacher-1',
  currentEnrollment: 3,
  maxEnrollment: 30,
  isActive: true,
}

const COURSE = {
  courseId: 'course-math',
  id: 'course-math',
  schoolId: SCHOOL_ID,
  name: 'Mathematics',
  // CourseTable renders `courseName` (accessorKey 'courseName').
  courseName: 'Mathematics',
  courseCode: 'MATH-9',
  subjectArea: 'mathematics',
  courseType: 'core',
  creditType: 'standard',
  isActive: true,
}

export interface AcademicsMockOptions {
  /** Empty datasets (exercise empty states) instead of the seeded roster. */
  empty?: boolean
  /** Override the student list (bulk specs seed a specific roster). */
  students?: Array<Record<string, unknown>>
  /** Override the section list (bulk specs seed active/inactive mixes). */
  sections?: Array<Record<string, unknown>>
}

/**
 * Install academics load-endpoint mocks. Call AFTER the shell fixture has run
 * (it does, when specs import from e2e/fixtures/test.ts and add this in a
 * beforeEach), so these take precedence over the shell catch-all.
 */
export async function mockAcademicsApi(page: Page, opts: AcademicsMockOptions = {}): Promise<void> {
  const students = opts.students ?? (opts.empty ? [] : ACADEMICS_ROSTER)
  const sections = opts.sections ?? (opts.empty ? [] : [SECTION])
  const courses = opts.empty ? [] : [COURSE]
  const totalEnrolled = students.length

  // Universal gate — every academics page waits on the current AY.
  await page.route('**/api/schools/*/academic-years**', (r) =>
    r.fulfill(json({ items: [{ yearId: AY_ID, id: AY_ID, schoolId: SCHOOL_ID, name: AY_NAME, startDate: '2025-04-14', endDate: '2026-04-13', isCurrent: true, status: 'active', terms: [] }] })),
  )
  // Registered after the list glob, which also matches /current (later routes win).
  await page.route('**/api/schools/*/academic-years/current**', (r) =>
    r.fulfill(json({ yearId: AY_ID, schoolId: SCHOOL_ID, name: AY_NAME, startDate: '2025-04-14', endDate: '2026-04-13', isCurrent: true, status: 'active' })),
  )
  // GradingPeriodResponseDto (shared-types): termId, dates, sequence and isActive are always sent.
  await page.route('**/api/schools/*/academic-years/*/grading-periods**', (r) =>
    r.fulfill(json({
      items: [{
        termId: 'term-1', id: 'term-1', gradingPeriodId: 'term-1', yearId: AY_ID, academicYearId: AY_ID, schoolId: SCHOOL_ID,
        name: 'Term 1', termType: 'year', sequence: 1, startDate: '2025-04-14', endDate: '2026-04-13', isActive: true,
        createdAt: '2025-04-01T00:00:00.000Z', updatedAt: '2025-04-01T00:00:00.000Z',
      }],
    })),
  )

  // Overview dashboard + enrollment summary.
  await page.route('**/api/academics/dashboard/overview**', (r) =>
    r.fulfill(json({
      schoolId: SCHOOL_ID,
      academicYearId: AY_ID,
      date: today(),
      enrollment: { totalEnrolled, byGradeLevel: { '9': 2, '10': 1 }, byStatus: { active: totalEnrolled }, recentEnrollments: 0, recentWithdrawals: 0 },
      activeSectionsCount: sections.length,
      attendance: { date: today(), totalStudents: totalEnrolled, totalRecorded: totalEnrolled, present: totalEnrolled, absent: 0, late: 0, excused: 0, attendanceRate: 100 },
    })),
  )
  await page.route('**/api/academics/schools/*/years/*/enrollments/summary**', (r) =>
    r.fulfill(json({ totalEnrolled, byGradeLevel: { '9': 2, '10': 1 }, byStatus: { active: totalEnrolled } })),
  )
  await page.route('**/api/academics/schools/*/years/*/enrollments**', (r) =>
    r.fulfill(json({ items: [], hasMore: false, lastEvaluatedKey: undefined, total: totalEnrolled })),
  )

  // Students.
  await page.route('**/api/academics/students?**', (r) =>
    r.fulfill(json({ items: students, hasMore: false, lastEvaluatedKey: undefined, total: students.length })),
  )
  await page.route('**/api/academics/attendance/student-trends**', (r) => r.fulfill(json({ trends: {} })))
  // The Students page's other reads on open: possible duplicates and the school's families
  // (DuplicateCandidatesResponse / FamilyListResponse, both `items` lists), none seeded.
  await page.route('**/api/academics/students/duplicate-candidates**', (r) => r.fulfill(json({ items: [], hasMore: false })))
  await page.route('**/api/academics/schools/*/families?**', (r) => (r.request().method() === 'GET' ? r.fulfill(json({ items: [], hasMore: false })) : r.fallback()))
  await page.route('**/api/academics/schools/*/contacts**', (r) => (r.request().method() === 'GET' ? r.fulfill(json({ items: [], hasMore: false })) : r.fallback()))
  // Who joined and left in the year (the New and Left presets): none seeded.
  await page.route('**/api/academics/schools/*/movements?**', (r) => r.fulfill(json({ schoolId: SCHOOL_ID, items: [], hasMore: false, counts: { entries: 0, exits: 0 } })))

  // Sections (classrooms) — some consumers read `items`, the attendance
  // fixture reads `sections`; provide both to be shape-agnostic.
  await page.route('**/api/academics/sections?**', (r) => r.fulfill(json(new URL(r.request().url()).searchParams.get('view') === 'timetable' ? { isSchoolDay: true, periods: [] } : { items: sections, sections, total: sections.length })))
  // SectionRosterResponseDto: each roster row names its student in `studentName`.
  const roster = students.map((st) => ({ ...st, studentName: (st as { studentName?: string }).studentName ?? st.fullName }))
  await page.route('**/api/academics/sections/*/students**', (r) => r.fulfill(json({ sectionId: SECTION.sectionId, students: roster, total: roster.length })))
  // The class list's one-read summary (SectionsSummaryResponseDto) and its grade-mismatch report:
  // every seeded classroom with its roster count, nothing marked today, no gradebook term asked.
  await page.route('**/api/academics/sections/summary**', (r) => {
    const params = new URL(r.request().url()).searchParams
    return r.fulfill(json({
      schoolId: SCHOOL_ID,
      date: params.get('date') ?? today(),
      termId: params.get('termId'),
      items: sections.map((s) => ({
        sectionId: s.sectionId,
        sectionName: s.sectionName ?? undefined,
        sectionNumber: s.sectionNumber ?? undefined,
        courseName: s.courseName ?? undefined,
        courseCode: s.courseCode ?? undefined,
        studentCount: Number(s.currentEnrollment ?? 0),
        attendance: { recordedCount: 0, byStatus: {}, state: Number(s.currentEnrollment ?? 0) ? 'not_started' : 'empty' },
        gradebook: params.get('termId')
          ? { gradedStudentCount: 0, finalizedCount: 0, passingCount: 0, averagePercentage: null, assessmentCount: 0, totalCells: 0, enteredCells: 0, blankCount: 0, zeroOnEverythingCount: 0, ready: false }
          : null,
      })),
    }))
  })
  await page.route('**/api/academics/sections/grade-mismatches**', (r) => r.fulfill(json({ schoolId: SCHOOL_ID, academicYearId: AY_ID, sectionsChecked: sections.length, studentsChecked: totalEnrolled, mismatchCount: 0, sections: [] })))
  // The classroom page reads its classroom by id (GET /academics/sections/:id); the glob's `*`
  // stops at `/`, so the roster and the other sub-resources above keep their own mocks.
  await page.route('**/api/academics/sections/*', (r) => {
    if (r.request().method() !== 'GET') return r.fallback()
    const id = new URL(r.request().url()).pathname.split('/').pop()
    const found = sections.find((s) => s.sectionId === id)
    // Not a seeded classroom: leave it to the rest (/sections/summary, /sections/grade-mismatches, …).
    return found ? r.fulfill(json(found)) : r.fallback()
  })

  // Courses (curriculum).
  await page.route('**/api/academics/courses?**', (r) =>
    r.fulfill(json({ items: courses, hasMore: false, lastEvaluatedKey: undefined, total: courses.length })),
  )
  // The year's use of each course (Courses tab). Without it the shell catch-all
  // answered with no `items` and the tab fell to its error screen (S14-06).
  await page.route('**/api/academics/courses/usage?**', (r) =>
    r.fulfill(
      json({
        academicYearId: AY_ID,
        items: courses.map((c) => {
          const mine = sections.filter((s) => s.courseId === c.courseId)
          return {
            courseId: c.courseId,
            offeringCount: mine.length,
            activeSectionCount: mine.filter((s) => s.isActive).length,
            teacherCount: new Set(mine.map((s) => s.primaryTeacherId)).size,
            enrolledStudentCount: mine.reduce((n, s) => n + s.currentEnrollment, 0),
          }
        }),
      }),
    ),
  )

  // Grading policies + grades overview (classrooms gradebook/policies tabs).
  await page.route('**/api/academics/grading-policies**', (r) => r.fulfill(json({ items: [] })))
  await page.route('**/api/academics/grades/overview**', (r) => r.fulfill(json({ schoolId: SCHOOL_ID, academicYearId: AY_ID, sections: [] })))

  // Exams.
  // Pattern keys, as the server returns them (wave-4 plan §10.2); exams.ts has the full exam layer.
  await page.route('**/api/academics/exams/exam-pattern**', (r) => r.fulfill(json({ archetype: E2E_TENANT.archetype, examPattern: ['unit_test', 'terminal', 'send_up', 'pre_board', 'final'] })))
  await page.route('**/api/academics/exams?**', (r) => r.fulfill(json({ items: [], total: 0 })))

  // Attendance surfaces (classrooms attendance tab shares these; the dedicated
  // attendance.spec.ts fixture is more thorough — this keeps the tab from erroring).
  await page.route('**/api/academics/attendance/overview**', (r) =>
    r.fulfill(json({ schoolId: SCHOOL_ID, date: today(), totalStudents: totalEnrolled, totalRecorded: totalEnrolled, attendanceRate: 100, todaySummary: { date: today(), totalStudents: totalEnrolled, totalRecorded: totalEnrolled, present: totalEnrolled, absent: 0, late: 0, excused: 0, attendanceRate: 100 }, sectionCompletion: { totalSections: sections.length, sectionsWithAttendance: sections.length, sections: [] } })),
  )
  await page.route('**/api/academics/attendance/summary**', (r) =>
    r.fulfill(json({ date: today(), schoolId: SCHOOL_ID, totalStudents: totalEnrolled, totalRecorded: totalEnrolled, present: totalEnrolled, absent: 0, late: 0, excused: 0, attendanceRate: 100 })),
  )
  await page.route('**/api/academics/attendance/alerts**', (r) => r.fulfill(json({ alerts: [], totalAtRiskCount: 0 })))
  await page.route('**/api/academics/attendance/trend**', (r) => r.fulfill(json([])))
  // A classroom's day (its glance and the roll-call step): nothing marked yet, one register
  // per classroom, an ordinary school day. attendance-phone.spec.ts layers its own on top.
  await page.route('**/api/academics/section-attendance?**', (r) => r.fulfill(json({ items: [], hasMore: false })))
  await page.route('**/api/academics/attendance/policy**', (r) => r.fulfill(json({ effectiveMode: 'per_section_granular' })))
  await page.route('**/api/schools/*/calendar-dates/**', (r) => r.fulfill(json({ isInstructionalDay: true, calendarEvents: [] })))

  // Staff (overview staff-roster card + teachers page).
  await page.route('**/api/schools/*/staff**', (r) => r.fulfill(json({ items: [], total: 0 })))
}

// ---------------------------------------------------------------------------
// Bulk-action fixtures (#237 — students archive / sections status)
// ---------------------------------------------------------------------------

/** A StudentResponseDto-shaped record (StudentTable reads fullName/currentGradeLevel/status). */
export function student(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    studentId: 'stu-x',
    fullName: 'Student X',
    studentNumber: '000',
    currentGradeLevel: '9',
    status: 'active',
    ...overrides,
  }
}

/** A SectionResponseDto-shaped record (SectionTable/modal read isActive/currentEnrollment/…). */
export function section(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    sectionId: 'sec-x',
    sectionNumber: 'A',
    sectionName: 'Section A',
    courseName: 'Course',
    isActive: true,
    currentEnrollment: 0,
    maxEnrollment: 30,
    ...overrides,
  }
}

/** Captured bulk writes so specs can assert the exact fan-out the UI sent. */
export interface BulkCapture {
  /** studentIds hit by DELETE /academics/students/:id (one per archived student). */
  studentDeletes: string[]
  /** { id, isActive } per PATCH /academics/sections/:id (one per eligible section). */
  sectionPatches: Array<{ id: string; isActive: unknown }>
}

export interface CaptureOptions {
  /** studentIds that should return 409 (EnrollmentLocked) instead of 204. */
  failStudentIds?: string[]
  /** sectionIds that should return 409 instead of 200. */
  failSectionIds?: string[]
}

/**
 * Capture the bulk write fan-out. Register AFTER mockAcademicsApi (later routes
 * win). DELETE has no body, so we capture the id from the URL; section PATCH
 * carries `{ isActive }`. Non-target methods fall through via route.fallback()
 * so the list/roster GET mocks still apply.
 */
export async function captureBulkWrites(page: Page, opts: CaptureOptions = {}): Promise<BulkCapture> {
  const failStudents = new Set(opts.failStudentIds ?? [])
  const failSections = new Set(opts.failSectionIds ?? [])
  const captured: BulkCapture = { studentDeletes: [], sectionPatches: [] }

  await page.route('**/api/academics/students/*', async (route) => {
    if (route.request().method() !== 'DELETE') return route.fallback()
    const id = new URL(route.request().url()).pathname.split('/').pop()!.split('?')[0]
    captured.studentDeletes.push(id)
    if (failStudents.has(id)) {
      return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'EnrollmentLocked' }) })
    }
    return route.fulfill({ status: 204, body: '' })
  })

  await page.route('**/api/academics/sections/*', async (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback()
    const url = new URL(route.request().url())
    const id = url.pathname.split('/').pop()!.split('?')[0]
    const body = route.request().postDataJSON?.() as { isActive?: unknown } | undefined
    captured.sectionPatches.push({ id, isActive: body?.isActive })
    if (failSections.has(id)) {
      return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'Conflict' }) })
    }
    return route.fulfill(json({ sectionId: id, isActive: body?.isActive }))
  })

  return captured
}

/** The classroom's old attendance list, the way back while the drawn page is new: its switch off, for this page alone. */
export async function switchToOldAttendanceList(page: import('@playwright/test').Page) {
  await page.addInitScript(() => localStorage.setItem('edforge-flag-overrides', JSON.stringify({ acadTakeAttendancePage: 'off' })))
}
