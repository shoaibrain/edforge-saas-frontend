/**
 * MSW handlers that serve the US sample school (test-utils/fixtures/sample-school): the reads the
 * shell, Students, the staff directory and Today open with. Module worlds (accounts, residence,
 * buses, marks) join here as each module's screens are built against the approved design.
 *
 * Test only: never import this from application code.
 */

import { http, HttpResponse, type HttpHandler } from 'msw'
import {
  SAMPLE,
  academicYearDto,
  enrollmentDto,
  familyListItem,
  schoolDto,
  sectionDto,
  staffDto,
  studentDto,
  studentsOf,
  workspaceSettingsDto,
} from '../fixtures/sample-school'
import { attendanceOverview, classPeriods, financeDashboard, paymentsSummary, schoolLeave, schoolTimetable, sectionsSummary, staffAttendance, staffSummary } from '../fixtures/sample-school/today'

const A = '/api/academics'

function page<T>(rows: readonly T[], url: URL, fallbackLimit = 50) {
  const limit = Number(url.searchParams.get('limit') ?? fallbackLimit) || fallbackLimit
  const start = Number(url.searchParams.get('cursor') ?? 0) || 0
  const end = start + Math.max(1, limit)
  const hasMore = end < rows.length
  return { items: rows.slice(start, end), hasMore, ...(hasMore ? { lastEvaluatedKey: String(end) } : {}), total: rows.length }
}
const csv = (url: URL, key: string) => (url.searchParams.get(key) ?? '').split(',').filter(Boolean)
/** A Today read the story doesn't give answers 404, never an invented figure. */
const story = <T,>(body: T | null, request: Request) => (body === null ? notFound(new URL(request.url).pathname) : HttpResponse.json(body))
const notFound = (path: string) => HttpResponse.json({ message: `${path} is not in the sample school` }, { status: 404 })

function byGrade(): Record<string, number> {
  const out: Record<string, number> = {}
  for (const s of SAMPLE.students) out[s.gradeLevel] = (out[s.gradeLevel] ?? 0) + 1
  return out
}

function todaySummary() {
  const a = SAMPLE.attendanceToday
  const recorded = a.in + a.late + a.absent
  return { date: SAMPLE.now.date, totalStudents: SAMPLE.students.length, totalRecorded: recorded, present: a.in, late: a.late, absent: a.absent, excused: 0, notMarked: a.notMarked, attendanceRate: Math.round(((a.in + a.late) / recorded) * 1000) / 10 }
}

export function sampleSchoolHandlers(): HttpHandler[] {
  const students = SAMPLE.students
  return [
    http.get('/api/schools/:schoolId', ({ params, request }) => (params.schoolId === SAMPLE.school.id ? HttpResponse.json(schoolDto()) : notFound(new URL(request.url).pathname))),
    http.get('/api/schools/:schoolId/academic-years/current', () => HttpResponse.json(academicYearDto())),
    http.get('/api/tenants/:tenantId/settings', () => HttpResponse.json(workspaceSettingsDto())),
    http.get('/api/tenants/my/settings', () => HttpResponse.json({ regional: workspaceSettingsDto().regional })),

    http.get(`${A}/students`, ({ request }) => {
      const url = new URL(request.url)
      const sectionIds = csv(url, 'sectionId')
      const grade = url.searchParams.get('gradeLevel')
      const q = (url.searchParams.get('search') ?? '').trim().toLowerCase()
      let rows = students.filter(
        (s) => (!sectionIds.length || sectionIds.includes(s.classId)) && (!grade || s.gradeLevel === grade) && (!q || `${s.firstName} ${s.lastName}`.toLowerCase().includes(q) || s.studentNumber.toLowerCase().includes(q)),
      )
      if (url.searchParams.get('sort') === 'name') rows = [...rows].sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`))
      return HttpResponse.json(page(rows.map(studentDto), url))
    }),
    // Before students/:studentId, which would read "duplicate-candidates" as an id.
    http.get(`${A}/students/duplicate-candidates`, () => HttpResponse.json({ items: [], hasMore: false })),
    http.get(`${A}/students/:studentId`, ({ params, request }) => {
      const s = students.find((x) => x.id === params.studentId)
      return s ? HttpResponse.json(studentDto(s)) : notFound(new URL(request.url).pathname)
    }),
    http.get(`${A}/sections`, ({ request }) => {
      const url = new URL(request.url)
      if (url.searchParams.get('view') === 'timetable') return url.searchParams.get('scope') === 'school' && url.searchParams.get('date') === SAMPLE.now.date ? story(schoolTimetable(), request) : notFound(url.pathname)
      const teacherId = url.searchParams.get('teacherId')
      const rows = SAMPLE.classes.filter((c) => !teacherId || c.homeroomStaffId === teacherId).map(sectionDto)
      return HttpResponse.json(page(rows, url, 200))
    }),
    // Before sections/:sectionId, which would read "summary" as an id.
    http.get(`${A}/sections/summary`, ({ request }) => (new URL(request.url).searchParams.get('date') === SAMPLE.now.date ? story(sectionsSummary(), request) : notFound(new URL(request.url).pathname))),
    http.get(`${A}/sections/:sectionId/students`, ({ params, request }) => {
      const c = SAMPLE.classes.find((x) => x.id === params.sectionId)
      return c ? HttpResponse.json({ items: studentsOf(c).map(studentDto), hasMore: false }) : notFound(new URL(request.url).pathname)
    }),
    http.get(`${A}/sections/:sectionId`, ({ params, request }) => {
      const c = SAMPLE.classes.find((x) => x.id === params.sectionId)
      return c ? HttpResponse.json(sectionDto(c)) : notFound(new URL(request.url).pathname)
    }),
    http.get(`${A}/attendance/overview`, ({ request }) => story(attendanceOverview(), request)),
    http.get(`${A}/attendance/summary`, () => HttpResponse.json(todaySummary())),
    http.get(`${A}/dashboard/overview`, () =>
      HttpResponse.json({
        schoolId: SAMPLE.school.id,
        academicYearId: SAMPLE.year.id,
        date: SAMPLE.now.date,
        enrollment: { totalEnrolled: students.length, byGradeLevel: byGrade(), byStatus: { active: students.length }, recentEnrollments: 0, recentWithdrawals: 0 },
        activeSectionsCount: SAMPLE.classes.length,
        attendance: { ...todaySummary(), remote: 0 },
        _cached: false,
      }),
    ),
    http.get(`${A}/schools/:schoolId/years/:yearId/enrollments/summary`, () => HttpResponse.json({ totalEnrolled: students.length, byGradeLevel: byGrade(), byStatus: { active: students.length } })),
    http.get(`${A}/schools/:schoolId/years/:yearId/enrollments`, ({ request }) => HttpResponse.json(page(students.map(enrollmentDto), new URL(request.url), 200))),
    // The design's data file has no exits or joins yet: the read answers, with none.
    http.get(`${A}/schools/:schoolId/movements`, ({ params, request }) => {
      const q = new URL(request.url).searchParams
      return HttpResponse.json({ schoolId: params.schoolId, from: q.get('from') ?? SAMPLE.year.startDate, to: q.get('to') ?? SAMPLE.now.date, items: [], hasMore: false, total: 0, counts: { entries: 0, exits: 0 } })
    }),
    http.get(`${A}/schools/:schoolId/families`, ({ request }) => HttpResponse.json(page(SAMPLE.families.map(familyListItem), new URL(request.url)))),

    http.get('/api/staff', ({ request }) => HttpResponse.json(page(SAMPLE.staff.map(staffDto), new URL(request.url), 100))),
    // Before staff/:staffId, which would read "summary" as an id.
    http.get('/api/staff/summary', ({ request }) => story(staffSummary(), request)),
    http.get('/api/staff/:staffId', ({ params, request }) => {
      const p = SAMPLE.staff.find((x) => x.id === params.staffId)
      return p ? HttpResponse.json(staffDto(p)) : notFound(new URL(request.url).pathname)
    }),
    http.get('/api/schools/:schoolId/class-periods', ({ request }) => {
      const items = classPeriods()
      return items ? HttpResponse.json({ items, hasMore: false, total: items.length }) : notFound(new URL(request.url).pathname)
    }),
    http.get('/api/schools/:schoolId/staff-attendance', ({ request }) => {
      const q = new URL(request.url).searchParams
      return story(staffAttendance(q.get('from') ?? '', q.get('to') ?? ''), request)
    }),
    http.get('/api/schools/:schoolId/leave', ({ request }) => {
      const q = new URL(request.url).searchParams
      if (q.get('involving')) return notFound(new URL(request.url).pathname)
      const items = schoolLeave(q.get('from') ?? '', q.get('to') ?? '', q.get('status'))
      return items ? HttpResponse.json({ items, truncated: false }) : notFound(new URL(request.url).pathname)
    }),

    http.get('/api/finance/schools/:schoolId/payments/summary', ({ request }) => {
      const q = new URL(request.url).searchParams
      return story(paymentsSummary(q.get('from') ?? '', q.get('to') ?? ''), request)
    }),
    http.get('/api/finance/schools/:schoolId/dashboard/summary', ({ request }) => story(financeDashboard(), request)),
  ]
}
