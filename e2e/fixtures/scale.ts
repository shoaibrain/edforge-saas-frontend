/**
 * Production-scale mock layer for the request budget (S0-02) and the preview
 * and screens harnesses (S0-05, S0-06).
 *
 * The shell layer's catch-all answers `200 {}`, which hides paging: a list
 * that drains every page looks like one request. This layer serves the core
 * lists from the parity school (test-utils/fixtures/parity-school.ts) at
 * production scale, in pages of the `limit` each request asks for, so a
 * drain costs what it costs in production (272 students, 2,453 invoices in
 * 13 pages, 186 payments this month). Every endpoint the budget routes call
 * is answered here, so `captured.unmocked` stays empty.
 *
 * Install it AFTER mockShellApi (the e2e `test` fixture does that first):
 * routes registered later win in Playwright.
 */

import type { Page, Route } from '@playwright/test'
import {
  PARITY,
  PARITY_ACCOUNTS,
  PARITY_CLASSROOMS,
  PARITY_IDS,
  PARITY_INVOICES,
  PARITY_PAYMENTS,
  PARITY_STAFF,
  PARITY_STUDENTS,
  parityPage,
  paritySummary,
} from '../../test-utils/fixtures/parity-school'
import { bsOf, bsRange } from '@edforge/date-utils'
import { ROLE_USERS } from './role-data.mjs'
import type { E2ERole } from './role-data.mjs'
import { schoolDay } from './school-day'

const { schoolId: SCHOOL_ID, academicYearId: AY_ID, academicYearName: AY_NAME, tenantId: TENANT_ID } = PARITY_IDS
const NOW = '2026-12-06T04:00:00.000Z'
// The school's day, not the UTC day: from 18:15 UTC Kathmandu is on tomorrow.
const realToday = () => schoolDay()

function json(body: unknown, status = 200) {
  return { status, contentType: 'application/json', body: JSON.stringify(body) }
}

/** Serve `rows` as one page of the request's own `limit` and `cursor`. */
function paged<T>(route: Route, rows: readonly T[], fallbackLimit = 20, extra: Record<string, unknown> = {}) {
  const params = new URL(route.request().url()).searchParams
  const limit = Number(params.get('limit') ?? fallbackLimit) || fallbackLimit
  const page = parityPage(rows, limit, params.get('cursor'))
  const total = params.get('total') === 'true' ? { total: rows.length } : {}
  return route.fulfill(json({ ...page, ...total, ...extra }))
}

/**
 * An exact API path matcher: `*` stands for one path segment, a trailing `/**`
 * for any rest. Playwright's glob `?` matches any character, so a glob like
 * `sections?**` would also catch `/sections/grade-mismatches`; this does not.
 */
function api(pattern: string): (url: URL) => boolean {
  const rest = pattern.endsWith('/**')
  const body = (rest ? pattern.slice(0, -3) : pattern).replace(/\*/g, '[^/]+')
  const re = new RegExp(`^/api${body}${rest ? '(?:/.*)?' : ''}$`)
  return (url) => re.test(url.pathname)
}

/** Only GETs are served here; writes fall back to the suite's own capture layer. */
/** The invoices inside the list's date bounds (#909): inclusive AD days on the due or issue date. */
function inDays<T extends { dueDate: string; issuedDate: string }>(rows: readonly T[], params: URLSearchParams): readonly T[] {
  const [dueFrom, dueTo, issuedFrom, issuedTo] = ['dueFrom', 'dueTo', 'issuedFrom', 'issuedTo'].map((k) => params.get(k))
  return rows.filter(
    (i) =>
      (!dueFrom || i.dueDate >= dueFrom) &&
      (!dueTo || i.dueDate <= dueTo) &&
      (!issuedFrom || i.issuedDate.slice(0, 10) >= issuedFrom) &&
      (!issuedTo || i.issuedDate.slice(0, 10) <= issuedTo),
  )
}

const get = (handler: (route: Route) => unknown) => (route: Route) =>
  route.request().method() === 'GET' ? handler(route) : route.fallback()

const YEAR = {
  yearId: AY_ID,
  schoolId: SCHOOL_ID,
  name: AY_NAME,
  status: 'active',
  isCurrent: true,
  startDate: '2026-04-14',
  endDate: '2027-04-13',
  terms: [],
}

export const SCALE_SECTIONS = PARITY_CLASSROOMS.map(([name, size], i) => ({
  sectionId: `sec-${i + 1}`,
  id: `sec-${i + 1}`,
  schoolId: SCHOOL_ID,
  academicYearId: AY_ID,
  sectionName: name,
  name,
  gradeLevel: name.replace('Grade ', '').replace(' A', ''),
  sectionNumber: 'A',
  courseId: `course-${i + 1}`,
  primaryTeacherId: `staff-${String(i + 1).padStart(3, '0')}`,
  currentEnrollment: size,
  maxEnrollment: 35,
  isActive: true,
  status: 'active',
  meetings: [],
  staff: [],
}))

export const SCALE_STAFF = PARITY_STAFF.map((p) => ({
  staffId: p.staffId,
  id: p.staffId,
  tenantId: TENANT_ID,
  schoolId: SCHOOL_ID,
  staffUniqueId: `EMP-${p.staffId.slice(6)}`,
  firstName: p.firstName,
  lastName: p.lastName,
  lastSurname: p.lastName,
  displayName: p.displayName,
  role: p.jobType === 'teacher' ? 'teacher' : 'admin_staff',
  employmentType: 'full_time',
  primarySchoolId: SCHOOL_ID,
  primarySchoolName: 'EdForge E2E Secondary School',
  fullName: p.displayName,
  email: `${p.staffId}@e2e.edforge.test`,
  employmentStatus: p.away ? 'on_leave' : 'active',
  status: 'active',
  staffType: p.jobType,
  positionTitle: p.jobType === 'teacher' ? 'Teacher' : 'Office staff',
  userId: p.signIn === 'ok' ? `user-${p.staffId}` : undefined,
  hireDate: '2020-04-14',
  createdAt: NOW,
  updatedAt: NOW,
}))

const SCALE_USERS = SCALE_STAFF.filter((s) => s.userId).map((s) => ({
  id: s.userId,
  userId: s.userId,
  email: s.email,
  name: s.displayName,
  firstName: s.firstName,
  lastName: s.lastName,
  displayName: s.displayName,
  tenantId: TENANT_ID,
  status: 'active',
  globalRole: null,
  assignments: [{ schoolId: SCHOOL_ID, role: s.staffType === 'teacher' ? 'Teacher' : 'Staff' }],
  // GET /users list items (userListItemSchema): Users & access reads both.
  schoolRoles: [{ schoolId: SCHOOL_ID, roles: [s.staffType === 'teacher' ? 'Teacher' : 'Staff'] }],
  accountStatus: 'active',
  createdAt: NOW,
  updatedAt: NOW,
}))

const FAMILIES = [...new Set(PARITY_STUDENTS.map((s) => s.familyId))].sort().map((familyId) => ({
  familyId,
  id: familyId,
  schoolId: SCHOOL_ID,
  name: `Family ${familyId.slice(4)}`,
  primaryContact: { name: `Guardian ${familyId.slice(4)}`, relationship: 'parent', hasPhone: true },
  studentIds: PARITY_STUDENTS.filter((s) => s.familyId === familyId).map((s) => s.id),
  guardians: [],
  createdAt: NOW,
  updatedAt: NOW,
}))

const COURSES = PARITY_CLASSROOMS.map(([name], i) => ({
  courseId: `course-${i + 1}`,
  id: `course-${i + 1}`,
  schoolId: SCHOOL_ID,
  name: `${name} core`,
  courseName: `${name} core`,
  courseCode: `CORE-${i + 1}`,
  subjectArea: 'general',
  courseType: 'core',
  creditType: 'standard',
  gradeLevel: name.replace('Grade ', '').replace(' A', ''),
  isActive: true,
}))

const FEE_STRUCTURES = [
  { id: 'fee-tuition', feeStructureId: 'fee-tuition', schoolId: SCHOOL_ID, name: 'Tuition Fee', feeType: 'tuition', amount: 10_500, currency: 'NPR', frequency: 'monthly', isActive: true, academicYearId: AY_ID, gradeLevels: [], createdAt: NOW, updatedAt: NOW },
  { id: 'fee-exam', feeStructureId: 'fee-exam', schoolId: SCHOOL_ID, name: 'Exam Fee', feeType: 'exam', amount: 1_500, currency: 'NPR', frequency: 'one_time', isActive: true, academicYearId: AY_ID, gradeLevels: [], createdAt: NOW, updatedAt: NOW },
]

/** A student row as `?include=` answers it: the grade's classroom, and a rate (`null` with no recorded day). */
function withIncludes(s: Record<string, unknown>, include: string[]): Record<string, unknown> {
  const out = { ...s }
  if (include.includes('sections')) {
    const sec = SCALE_SECTIONS.find((x) => x.gradeLevel === s.currentGradeLevel)
    out.sections = sec ? [{ sectionId: sec.sectionId, sectionName: sec.sectionName, sectionNumber: sec.sectionNumber, courseId: sec.courseId }] : []
  }
  if (include.includes('attendanceRate')) {
    const id = String(s.id ?? s.studentId)
    const n = [...id].reduce((a, c) => a + c.charCodeAt(0), 0)
    const recordedDays = n % 17 === 0 ? 0 : 60
    const presentDays = recordedDays === 0 ? 0 : 48 + (n % 13)
    out.attendanceRate = { studentId: id, presentDays, recordedDays, rate: recordedDays === 0 ? null : Math.round((presentDays / recordedDays) * 1000) / 10 }
  }
  return out
}

/**
 * Eight closed exams with results built this year, as the exam list serves them, each with its result-card counts
 * (#976 QA P1-1): a year like the one that made 8 result-card reads per page before the counts came on the list.
 */
const SCALE_EXAMS = [
  ['First Unit Test', 'unit_test', '2026-05-10', '2026-05-12', 0, 272],
  ['First Terminal Exam', 'terminal', '2026-06-20', '2026-06-27', 0, 272],
  ['Second Unit Test', 'unit_test', '2026-07-22', '2026-07-24', 0, 272],
  ['Monthly Test (Bhadra)', 'monthly_test', '2026-08-25', '2026-08-26', 0, 272],
  ['Third Unit Test', 'unit_test', '2026-09-14', '2026-09-16', 0, 272],
  ['Monthly Test (Kartik)', 'monthly_test', '2026-10-28', '2026-10-29', 0, 272],
  ['Second Terminal Exam', 'terminal', '2026-11-20', '2026-11-27', 51, 0],
  ['Fourth Unit Test', 'unit_test', '2026-11-29', '2026-11-30', 27, 0],
].map(([examName, examType, startDate, endDate, drafts, published], i) => ({
  examId: `exam-scale-${i + 1}`,
  examName: examName as string,
  schoolId: SCHOOL_ID,
  tenantId: TENANT_ID,
  academicYearId: AY_ID,
  examType: examType as string,
  gradeLevels: PARITY_CLASSROOMS.map(([n]) => n.replace('Grade ', '').replace(' A', '')),
  status: 'closed',
  resultGenerationStatus: 'generated',
  startDate: startDate as string,
  endDate: endDate as string,
  papersTotal: 6,
  resultCardsDraftCount: drafts as number,
  resultCardsPublishedCount: published as number,
  version: 3,
  createdAt: '2026-04-20T09:00:00.000Z',
  updatedAt: `${endDate}T09:00:00.000Z`,
}))

const marked = PARITY_CLASSROOMS.filter(([, , p]) => p !== null)
const present = marked.reduce((a, [, , p]) => a + (p ?? 0), 0)
const recorded = marked.reduce((a, [, n]) => a + n, 0)

/**
 * Install the production-scale layer. `role` is the signed-in persona, so the
 * per-user reads (preferences, the user record) answer for that user.
 * `today` pins the day the attendance reads answer for; pin the page clock to
 * the same day (figure parity pins both to PARITY_TODAY).
 */
export async function mockSchoolAtScale(page: Page, role: E2ERole = 'TenantAdmin', { today: day }: { today?: string } = {}): Promise<void> {
  const today = () => day ?? realToday()
  const user = ROLE_USERS[role]

  // ── Per-user reads the shell makes on boot ─────────────────────────────────
  await page.route(api('/users/*/security/sessions'), (r) => r.fulfill(json({ ok: true }, 201)))
  await page.route(api('/users/*/preferences'), get((r) => r.fulfill(json({ tenantId: TENANT_ID, userId: user.id, theme: 'system', language: 'en' }))))
  await page.route(api(`/users/${user.id}`), get((r) =>
    r.fulfill(json({ id: user.id, email: user.email, name: user.name, firstName: user.firstName, lastName: user.lastName, displayName: user.displayName, tenantId: TENANT_ID, globalRole: user.globalRole, status: 'active', createdAt: NOW, updatedAt: NOW })),
  ))
  await page.route(api('/users/*/display-name'), get((r) => r.fulfill(json({ displayName: user.displayName }))))

  // ── School, year, configuration ────────────────────────────────────────────
  const school = { schoolId: SCHOOL_ID, tenantId: TENANT_ID, name: 'EdForge E2E Secondary School', status: 'active', calendarSystem: 'BS', currentAcademicYearId: AY_ID, enabledGradeLevels: PARITY_CLASSROOMS.map(([n]) => n.replace('Grade ', '').replace(' A', '')) }
  // The boot school list carries the same grades as the school's record (finance reads its grades from the list).
  await page.route(api('/schools'), get((r) => r.fulfill(json({ items: [{ ...school, schoolCode: 'E2E-01', schoolType: 'secondary' }], hasMore: false }))))
  await page.route(api(`/schools/${SCHOOL_ID}`), get((r) => r.fulfill(json(school))))
  await page.route(api('/schools/*/academic-years/**'), get((r) => {
    const path = new URL(r.request().url()).pathname
    if (path.endsWith('/current')) return r.fulfill(json(YEAR))
    if (path.endsWith('/grading-periods')) return r.fulfill(json({ items: [], hasMore: false }))
    return r.fulfill(json({ items: [YEAR], hasMore: false }))
  }))
  await page.route(api('/education-organizations/hierarchy'), get((r) => r.fulfill(json({ sea: null, educationServiceCenters: [], unassigned: [] }))))

  // ── Academics ──────────────────────────────────────────────────────────────
  await page.route(api('/academics/students'), get((r) => {
    const params = new URL(r.request().url()).searchParams
    const status = params.get('status')
    const search = (params.get('search') ?? '').toLowerCase()
    let rows: Record<string, unknown>[] = status && status !== 'active' ? [] : PARITY_STUDENTS.map((s) => ({ ...s }))
    if (search) rows = rows.filter((s) => String(s.fullName).toLowerCase().includes(search))
    // A1 (edforge#1615): `include=sections,attendanceRate` adds this year's classrooms and the rate.
    const include = (params.get('include') ?? '').split(',')
    if (include.includes('sections') || include.includes('attendanceRate')) rows = rows.map((s) => withIncludes(s, include))
    return paged(r, rows, 20)
  }))
  await page.route(api('/academics/students/duplicate-candidates'), get((r) => r.fulfill(json({ items: [], hasMore: false }))))
  // NET-2: `includeMembers=true` lists each family's member ids, so the Students list needs no per-family read.
  await page.route(api('/academics/schools/*/families'), get((r) => {
    const withMembers = new URL(r.request().url()).searchParams.get('includeMembers') === 'true'
    return paged(r, withMembers ? FAMILIES.map((f) => ({ ...f, memberStudentIds: f.studentIds })) : FAMILIES, 100)
  }))
  // The family's students (Students list guardian column, sibling discounts): `{ items }` of members.
  await page.route(api('/academics/schools/*/families/*/members'), get((r) => {
    const familyId = new URL(r.request().url()).pathname.split('/').at(-2)
    const items = PARITY_STUDENTS.filter((s) => s.familyId === familyId).map((s) => ({ familyId, studentId: s.id, studentName: s.fullName, addedBy: 'user-e2e-admin', createdAt: NOW }))
    return r.fulfill(json({ items }))
  }))
  await page.route(api('/academics/sections'), get((r) => paged(r, SCALE_SECTIONS, 200)))
  // A classroom's register for the day, read only on "See who": a marked classroom has a record for every student (present, then absent).
  await page.route(api('/academics/section-attendance'), get((r) => {
    const params = new URL(r.request().url()).searchParams
    const i = SCALE_SECTIONS.findIndex((sec) => sec.sectionId === params.get('sectionId'))
    const p = i < 0 ? null : PARITY_CLASSROOMS[i][2]
    if (i < 0 || p === null || params.get('date') !== today()) return r.fulfill(json({ items: [], hasMore: false }))
    const sec = SCALE_SECTIONS[i]
    const items = PARITY_STUDENTS.filter((st) => st.sectionName === sec.sectionName).map((st, k) => ({
      sectionAttendanceId: `att-${sec.sectionId}-${st.studentId}`,
      studentId: st.studentId,
      studentName: st.fullName,
      schoolId: SCHOOL_ID,
      sectionId: sec.sectionId,
      date: today(),
      status: k < p ? 'present' : 'absent',
    }))
    return r.fulfill(json({ items, hasMore: false }))
  }))
  // NET-1: every classroom's day (and the term's gradebook when asked) in one read, from the parity rows.
  await page.route(api('/academics/sections/summary'), get((r) => {
    const params = new URL(r.request().url()).searchParams
    const date = params.get('date') ?? today()
    const termId = params.get('termId')
    const items = SCALE_SECTIONS.map((sec, i) => {
      const [, n, p] = PARITY_CLASSROOMS[i]
      const marked = date === today() && p !== null
      const teacher = SCALE_STAFF.find((s) => s.staffId === sec.primaryTeacherId)
      return {
        sectionId: sec.sectionId,
        sectionName: sec.sectionName,
        courseId: sec.courseId,
        primaryTeacherId: sec.primaryTeacherId,
        ...(teacher ? { primaryTeacherName: teacher.displayName } : {}),
        studentCount: n,
        attendance: marked ? { recordedCount: n, byStatus: { present: p, absent: n - p }, state: 'complete' } : { recordedCount: 0, byStatus: {}, state: 'not_started' },
        gradebook: termId
          ? { gradedStudentCount: 0, finalizedCount: 0, passingCount: 0, averagePercentage: null, assessmentCount: 0, totalCells: 0, enteredCells: 0, blankCount: 0, zeroOnEverythingCount: 0, ready: false }
          : null,
      }
    })
    // Sunday to Friday are school days; Saturday is the weekly holiday (as the school calendar below).
    const isSchoolDay = new Date(`${date}T00:00:00Z`).getUTCDay() !== 6
    return r.fulfill(json({ schoolId: SCHOOL_ID, date, termId, isSchoolDay, items }))
  }))
  await page.route(api('/academics/sections/grade-mismatches'), get((r) => r.fulfill(json({ schoolId: SCHOOL_ID, academicYearId: AY_ID, mismatchCount: 0, sections: [] }))))
  await page.route(api('/academics/courses'), get((r) => paged(r, COURSES, 100)))
  // Per-classroom gradebook reads (Classrooms › Attendance and Gradebook): a plain array, as the backend answers.
  await page.route(api('/academics/grades/section/*'), get((r) => r.fulfill(json([]))))
  await page.route(api('/academics/grading-policies'), get((r) => r.fulfill(json({ items: [], hasMore: false }))))
  // The year's exams as production lists them: eight with results built, each item carrying its result-card
  // counts (#976 QA P1-1), so no surface reads result cards per exam to count them.
  await page.route(api('/academics/exams'), get((r) => r.fulfill(json({ items: SCALE_EXAMS, hasMore: false, total: SCALE_EXAMS.length }))))
  // A result-cards read still has a real answer, so a fan-out shows up in the request count, not as unmocked.
  await page.route(api('/academics/result-cards'), get((r) => {
    const examId = new URL(r.request().url()).searchParams.get('examId') ?? ''
    const exam = SCALE_EXAMS.find((e) => e.examId === examId)
    const items = Array.from({ length: exam?.resultCardsDraftCount ?? 0 }, (_, i) => ({ resultCardId: `${examId}-card-${i}`, examId, schoolId: SCHOOL_ID, status: 'draft' }))
    return r.fulfill(json({ items, hasMore: false }))
  }))
  await page.route(api('/academics/exams/exam-pattern'), get((r) => r.fulfill(json({ archetype: 'PABSON', examPattern: ['unit_test', 'terminal', 'send_up', 'pre_board', 'final'] }))))
  await page.route(api('/schools/*/staff'), get((r) => paged(r, SCALE_STAFF, 100)))
  await page.route(api('/academics/dashboard/overview'), get((r) =>
    r.fulfill(json({
      enrollment: { totalEnrolled: PARITY.enrolled, byGradeLevel: Object.fromEntries(PARITY_CLASSROOMS.map(([n, c]) => [n.replace('Grade ', '').replace(' A', ''), c])), byStatus: { active: PARITY.enrolled } },
      activeSectionsCount: PARITY.classrooms,
      attendance: { date: today(), totalStudents: PARITY.enrolled, totalRecorded: recorded, present, absent: recorded - present, late: 0, excused: 0, attendanceRate: Math.round((present / recorded) * 100) },
    })),
  ))
  await page.route(api('/academics/attendance/overview'), get((r) =>
    r.fulfill(json({
      schoolId: SCHOOL_ID,
      date: today(),
      totalStudents: PARITY.enrolled,
      totalRecorded: recorded,
      attendanceRate: Math.round((present / recorded) * 100),
      // The school's day (the live contract): the enrolled count every "X of N marked" headline reads (#976 QA P0-2).
      todaySummary: { date: today(), schoolId: SCHOOL_ID, totalStudents: PARITY.enrolled, totalRecorded: recorded, present, absent: recorded - present, late: 0, excused: 0, halfDay: 0, attendanceRate: Math.round((present / recorded) * 100) },
      sectionCompletion: {
        totalSections: PARITY.classrooms,
        sectionsWithAttendance: PARITY.classroomsTaken,
        sections: PARITY_CLASSROOMS.map(([name, n, p], i) => ({
          sectionId: `sec-${i + 1}`,
          sectionNumber: 'A',
          courseName: name,
          studentCount: n,
          recordedCount: p === null ? 0 : n,
          ...(p === null ? {} : { presentCount: p, takenBy: 'Class teacher', takenAt: `${today()}T03:30:00.000Z` }),
          isComplete: p !== null,
          meetsToday: true,
          keepsDailyRegister: true,
          expected: true,
        })),
      },
    })),
  ))
  await page.route(api('/academics/attendance/alerts'), get((r) => r.fulfill(json({ alerts: [], totalAtRiskCount: 0 }))))
  // Roster sparkline (one batch per students page): a studentId → trend map, deterministic per student.
  await page.route(api('/academics/attendance/student-trends'), get((r) => {
    const ids = (new URL(r.request().url()).searchParams.get('studentIds') ?? '').split(',').filter(Boolean)
    const trends = Object.fromEntries(ids.map((id) => {
      const n = [...id].reduce((a, c) => a + c.charCodeAt(0), 0)
      const rate = 80 + (n % 20)
      const totalDays = 60
      return [id, { rate, series: [rate, rate, rate, rate], trend: 'stable', totalDays, absentDays: Math.round((totalDays * (100 - rate)) / 100) }]
    }))
    return r.fulfill(json({ trends }))
  }))
  await page.route(api('/academics/attendance/trend'), get((r) => r.fulfill(json([]))))
  await page.route(api('/academics/attendance/school-calendar'), get((r) => {
    const params = new URL(r.request().url()).searchParams
    const from = params.get('from') ?? YEAR.startDate
    const to = params.get('to') ?? YEAR.endDate
    // Sunday to Friday are school days; Saturday is the weekly holiday.
    const days: Array<{ date: string; isInstructionalDay: boolean; reason?: string }> = []
    for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += 86_400_000) {
      const d = new Date(t)
      days.push(d.getUTCDay() === 6 ? { date: d.toISOString().slice(0, 10), isInstructionalDay: false, reason: 'weekend' } : { date: d.toISOString().slice(0, 10), isInstructionalDay: true })
    }
    // With include=blocks the range's calendar blocks come along (none seeded, as /calendar-blocks below).
    const blocks = params.get('include') === 'blocks' ? { blocks: [] } : {}
    return r.fulfill(json({ schoolId: SCHOOL_ID, academicYearId: AY_ID, calendarSystem: 'bikram_sambat', schoolWeek: [0, 1, 2, 3, 4, 5], startDate: from, endDate: to, instructionalDays: days.filter((d) => d.isInstructionalDay).length, months: [], days, ...blocks }))
  }))
  await page.route(api('/academics/attendance/policy'), get((r) =>
    r.fulfill(json({ schoolId: SCHOOL_ID, effectiveMode: 'daily_presence', modeSource: 'archetype', countingPolicy: { attendingCategories: ['present', 'late'] } })),
  ))
  await page.route(api('/academics/attendance/chronic'), get((r) =>
    r.fulfill(json({ items: [], total: 0, tooNewCount: 0, chronicThresholdPct: 90, minimumRecordedDays: 10, hasMore: false })),
  ))
  // Not on the backend yet (absent from @aibrains/shared-types): answer as production does.
  await page.route(api('/academics/students/grade-counts'), get((r) => r.fulfill(json({ statusCode: 404, message: 'Cannot GET' }, 404))))
  await page.route(api('/schools/*/calendar-dates/**'), get((r) => {
    const path = new URL(r.request().url()).pathname
    if (path.endsWith('/stats')) return r.fulfill(json({ schoolId: SCHOOL_ID, totalDays: 0, instructionalDays: 0, holidays: 0, byType: {} }))
    if (/\/calendar-dates\/\d{4}-\d{2}-\d{2}$/.test(path)) return r.fulfill(json({ message: 'Not found' }, 404))
    return r.fulfill(json({ items: [], hasMore: false }))
  }))
  // /calendar's blocks and the year planner's holidays and breaks (#976 QA P1-4).
  await page.route(api('/calendar-blocks'), get((r) => r.fulfill(json({ items: [], hasMore: false }))))

  // ── Finance ────────────────────────────────────────────────────────────────
  await page.route(api('/finance/schools/*/payments'), get((r) => {
    const params = new URL(r.request().url()).searchParams
    const search = (params.get('search') ?? '').toLowerCase()
    const studentId = params.get('studentId')
    let rows = PARITY_PAYMENTS as readonly (typeof PARITY_PAYMENTS)[number][]
    if (search) rows = rows.filter((p) => p.studentName.toLowerCase().includes(search) || p.receiptNumber.toLowerCase().includes(search))
    if (studentId) rows = rows.filter((p) => p.studentId === studentId)
    return paged(r, rows, PARITY.financePageLimit)
  }))
  await page.route(api('/finance/schools/*/payments/summary'), get((r) => {
    const params = new URL(r.request().url()).searchParams
    const from = params.get('from') ?? '0000-00-00'
    const to = params.get('to') ?? '9999-99-99'
    const rows = PARITY_PAYMENTS.filter((p) => p.paidAt.slice(0, 10) >= from && p.paidAt.slice(0, 10) <= to)
    const amount = rows.reduce((a, p) => a + p.amount, 0)
    const none = { count: 0, amount: 0 }
    return r.fulfill(json({
      schoolId: SCHOOL_ID,
      completed: { count: rows.length, amount },
      partiallyRefunded: { ...none, refundedAmount: 0, netAmount: 0 },
      refunded: none,
      voided: none,
      pending: none,
      failed: none,
      netCollected: amount,
      totalRefunded: 0,
      totalCount: rows.length,
      generatedAt: NOW,
      truncated: false,
    }))
  }))
  await page.route(api('/finance/schools/*/student-accounts'), get((r) => {
    const search = (new URL(r.request().url()).searchParams.get('search') ?? '').toLowerCase()
    return paged(r, search ? PARITY_ACCOUNTS.filter((a) => a.studentName.toLowerCase().includes(search)) : PARITY_ACCOUNTS, PARITY.financePageLimit)
  }))
  // totalOutstanding is every account's balance — this year's invoices, previous dues and earlier years'
  // open invoices — as the live server sends it, so a surface that shows it as "owed" fails figure parity.
  await page.route(api('/finance/schools/*/student-accounts/summary'), get((r) =>
    r.fulfill(json({ totalAccounts: PARITY.enrolled, accountsWithBalance: PARITY.accountsOwing, accountsFullyPaid: PARITY.accountsNothingOwed, totalOutstanding: PARITY.owed + PARITY.previousDues + 950_000, totalPaid: PARITY.collectedYear, truncated: false })),
  ))
  await page.route(api('/finance/schools/*/invoices'), get((r) => {
    const params = new URL(r.request().url()).searchParams
    const status = params.get('status')
    const studentId = params.get('studentId')
    let rows = inDays(PARITY_INVOICES, params)
    if (status) rows = rows.filter((i) => status.split(',').includes(i.status))
    if (studentId) rows = rows.filter((i) => i.studentId === studentId)
    return paged(r, rows, PARITY.financePageLimit)
  }))
  // The invoice totals (#872): the parity invoices summed, by status, open, late and BS month.
  await page.route(api('/finance/schools/*/invoices/totals'), get((r) => {
    const params = new URL(r.request().url()).searchParams
    const status = params.get('status')
    const monthBy = params.get('monthBy') === 'issued' ? 'issued' : 'due'
    const days = inDays(PARITY_INVOICES, params)
    const rows = status ? days.filter((i) => status.split(',').includes(i.status)) : days
    const open = (i: (typeof PARITY_INVOICES)[number]) => new Set<string>(['issued', 'partially_paid', 'overdue']).has(i.status)
    const sum = (list: readonly (typeof PARITY_INVOICES)[number][]) => ({
      count: list.length,
      billed: list.reduce((n, i) => n + i.grandTotal, 0),
      collected: list.reduce((n, i) => n + i.amountPaid, 0),
      owed: list.filter(open).reduce((n, i) => n + i.amountDue, 0),
    })
    const months = new Map<string, (typeof PARITY_INVOICES)[number][]>()
    for (const i of rows) {
      const bs = bsOf(monthBy === 'due' ? i.dueDate : i.issuedDate)
      if (!bs) continue
      const key = `${bs.year}-${String(bs.month).padStart(2, '0')}`
      months.set(key, [...(months.get(key) ?? []), i])
    }
    const byMonth = [...months.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([month, list]) => {
      const range = bsRange(Number(month.slice(0, 4)), Number(month.slice(5, 7)))
      return { month, startDate: range?.start ?? '', endDate: range?.end ?? '', ...sum(list) }
    })
    const statuses = ['draft', 'issued', 'partially_paid', 'overdue', 'paid', 'cancelled', 'written_off'] as const
    return r.fulfill(json({
      schoolId: SCHOOL_ID,
      asOf: today(),
      calendarSystem: 'bikram_sambat',
      monthBy,
      ...sum(rows),
      byStatus: statuses.map((st) => ({ status: st, ...sum(rows.filter((i) => i.status === st)) })),
      open: sum(rows.filter(open)),
      late: sum(rows.filter((i) => open(i) && i.dueDate < today())),
      byMonth,
      byPeriod: [],
      truncated: false,
    }))
  }))
  await page.route(api('/finance/schools/*/dashboard/summary'), get((r) =>
    r.fulfill(json({
      ...paritySummary(),
      collectionRate: Math.round((PARITY.collectedYear / PARITY.billed) * 100),
      pastDuePartiallyPaid: { count: 0, amount: 0 },
      draftTotals: { count: 0, amount: 0 },
      invoicesByStatus: Object.fromEntries(['issued', 'partially_paid', 'overdue', 'paid'].map((s) => [s, PARITY_INVOICES.filter((i) => i.status === s).length])),
      paymentsByGateway: { cash: PARITY_PAYMENTS.filter((p) => p.gateway === 'cash').length, bank_transfer: PARITY_PAYMENTS.filter((p) => p.gateway === 'bank_transfer').length },
      byFeeType: [],
      monthlyCollections: [],
      byGradeLevel: [],
      recentPayments: [],
      recentInvoices: [],
      agreementCoverage: { studentsCovered: 0, activeAgreements: 0, invoicedViaAgreement: { count: 0, amount: 0 } },
    })),
  ))
  await page.route(api('/finance/schools/*/agreements'), get((r) => r.fulfill(json({ items: [], hasMore: false }))))
  await page.route(api('/finance/schools/*/fee-structures'), get((r) => r.fulfill(json({ items: FEE_STRUCTURES, hasMore: false }))))
  // What each fee billed this year, in one read (#871), summed from the parity invoices.
  await page.route(api('/finance/schools/*/fee-structures/usage'), get((r) => {
    const items = FEE_STRUCTURES.map((f) => {
      // The parity invoices are all issued or later (no drafts, none cancelled).
      const issued = PARITY_INVOICES.filter((i) => i.lineItems.some((l) => l.feeStructureId === f.id))
      const billed = issued.reduce((n, i) => n + i.lineItems.filter((l) => l.feeStructureId === f.id).reduce((m, l) => m + l.total, 0), 0)
      return {
        familyId: f.id,
        feeStructureIds: [f.id],
        currentFeeStructureId: f.id,
        invoices: issued.length,
        students: new Set(issued.map((i) => i.studentId)).size,
        billed,
        paid: issued.reduce((n, i) => n + i.amountPaid, 0),
        drafts: 0,
        draftTotal: 0,
        draftsAtOldVersion: 0,
        agreements: 0,
        neverBilled: issued.length === 0,
      }
    })
    return r.fulfill(json({ schoolId: SCHOOL_ID, academicYear: AY_NAME, items, truncated: false }))
  }))
  await page.route(api('/finance/schools/*/discount-rules'), get((r) => r.fulfill(json({ items: [], hasMore: false }))))

  // ── People ─────────────────────────────────────────────────────────────────
  await page.route(api('/staff'), get((r) => paged(r, SCALE_STAFF, 100)))
  await page.route(api('/staff/summary'), get((r) =>
    r.fulfill(json({
      schoolId: SCHOOL_ID,
      total: PARITY.staff,
      byEmploymentStatus: { active: PARITY.staffIn, suspended: 0, on_leave: PARITY.staffAway, terminated: 0, retired: 0, resigned: 0 },
      byEmploymentType: { full_time: PARITY.staff, part_time: 0, contract: 0, substitute: 0, volunteer: 0, intern: 0 },
      withoutLogin: PARITY.cantSignIn,
      // Staff on staff by their role here (Today's "N staff", #921).
      byRole: SCALE_STAFF.reduce<Record<string, { active: number; inactive: number }>>((acc, s) => {
        const role = (acc[s.role] ??= { active: 0, inactive: 0 })
        role.active += 1
        return acc
      }, {}),
    })),
  ))
  await page.route(api('/schools/*/leave'), get((r) => r.fulfill(json({ items: [], truncated: false }))))
  await page.route(api('/schools/*/staff-attendance'), get((r) => r.fulfill(json({ enabled: false, days: [] }))))
  await page.route(api('/users'), get((r) => paged(r, SCALE_USERS, 100)))
  await page.route(api('/audit/people'), get((r) => r.fulfill(json({ items: [], hasMore: false }))))
}

/**
 * The calendar's stored school days for the figure-parity spec (S3-21), so a
 * desktop board knows the parity school's day is a school day.
 */
export async function serveParityCalendar(page: Page): Promise<void> {
  // The calendar's stored days, the same school week as the school calendar: Sunday to Friday, Saturday off.
  await page.route(api('/schools/*/calendar-dates'), get((r) => {
    const params = new URL(r.request().url()).searchParams
    const from = params.get('startDate')
    const to = params.get('endDate')
    if (!from || !to) return r.fulfill(json({ items: [], hasMore: false }))
    const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
    const items: Array<Record<string, unknown>> = []
    for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`) && items.length < 100; t += 86_400_000) {
      const d = new Date(t)
      const date = d.toISOString().slice(0, 10)
      const weekend = d.getUTCDay() === 6
      items.push({ calendarDateId: `cal-${date}`, schoolId: SCHOOL_ID, date, isInstructionalDay: !weekend, isHoliday: false, isWeekend: weekend, dayOfWeek: WEEKDAYS[d.getUTCDay()] })
    }
    return r.fulfill(json({ items, hasMore: false }))
  }))
}
