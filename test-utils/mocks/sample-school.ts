/**
 * MSW handlers that serve the US sample school (test-utils/fixtures/sample-school): the reads the
 * shell, Students, Classes, Take attendance, the staff directory and Today open with, holding the
 * figures those approved screens draw (fixtures/sample-school/drawn.ts). Module worlds (accounts,
 * residence, buses, marks) join here as each module's screens are built against the approved design.
 *
 *   sampleSchoolHandlers()                                     the school, for a unit test
 *   sampleSchoolHandlers({ persona: 'teacher', drawn: true })  as one persona sees it, lists in the
 *                                                              order the screens draw them
 *
 * Test only: never import this from application code.
 */

import { http, HttpResponse, type HttpHandler } from 'msw'
import { PLATFORM_ATTENDANCE_COUNTING_POLICY } from '@aibrains/shared-types'
import type { AttendancePolicyResponseDto, DashboardSummary, SchoolConfigResponseDto, StaffAttendanceDayDto, StaffAttendanceEntryDto } from '@aibrains/shared-types'
import {
  SAMPLE,
  academicYearDto,
  credentialDtos,
  departmentDtos,
  enrollmentDto,
  familyListItem,
  name,
  routeDtos,
  schoolDto,
  sessionPersona,
  staffDirectoryDto,
  staffDto,
  studentDto,
  workspaceSettingsDto,
} from '../fixtures/sample-school'
import {
  SECTIONS,
  STAFF_LEAVE,
  STUDENT_LEAVE,
  attendanceOverview,
  calendarDate,
  classPeriodDto,
  courseDto,
  daysBetween,
  gradeMismatches,
  gradingPeriodDto,
  isSchoolDay,
  periodsOn,
  rosterDto,
  sectionAttendance,
  sectionById,
  sectionsSummary,
  staffAttendanceDay,
  staffInOrder,
  staffLastSeen,
  staffLeaveBetween,
  staffSummary,
  todaySummary,
} from '../fixtures/sample-school/day'
import { LESSONS, LEFT_ON, MONEY_TODAY } from '../fixtures/sample-school/drawn'
import { byName, duplicateCandidates, movementsBetween, secondRecords, studentListItem, studentsListed, studentsViewOf } from '../fixtures/sample-school/students'

const A = '/api/academics'
const TODAY = SAMPLE.now.date

export interface SampleSchoolOptions {
  /** Who is signed in: a teacher reads the students of their own classes, leaders also read possible second records. */
  persona?: string
  /** Lists come in the order the approved screens draw them, whatever sort the page asks for: for captures only. */
  drawn?: boolean
}

function page<T>(rows: readonly T[], url: URL, fallbackLimit = 50) {
  const limit = Number(url.searchParams.get('limit') ?? fallbackLimit) || fallbackLimit
  const start = Number(url.searchParams.get('cursor') ?? 0) || 0
  const end = start + Math.max(1, limit)
  const hasMore = end < rows.length
  return { items: rows.slice(start, end), hasMore, ...(hasMore ? { lastEvaluatedKey: String(end) } : {}), total: rows.length }
}
const csv = (url: URL, key: string) => (url.searchParams.get(key) ?? '').split(',').filter(Boolean)
/** Another day's attendance is not in the sample school: 404, never today's figures under another date. */
const onlyToday = (request: Request, answer: () => Parameters<typeof HttpResponse.json>[0]) => {
  const url = new URL(request.url)
  return (url.searchParams.get('date') ?? TODAY) === TODAY ? HttpResponse.json(answer()) : notFound(url.pathname)
}
const notFound = (path: string) => HttpResponse.json({ message: `${path} is not in the sample school` }, { status: 404 })

function byGrade(): Record<string, number> {
  const out: Record<string, number> = {}
  for (const s of SAMPLE.students) out[s.gradeLevel] = (out[s.gradeLevel] ?? 0) + 1
  return out
}

function configuration(): SchoolConfigResponseDto {
  const stamp = `${SAMPLE.year.startDate}T08:00:00.000Z`
  return {
    schoolId: SAMPLE.school.id,
    calendarSystem: 'gregorian',
    academicCalendarType: 'trimester',
    gradingScale: { type: 'letter', passingGrade: 60, scale: [{ letter: 'A', minScore: 90, maxScore: 100 }, { letter: 'B', minScore: 80, maxScore: 89 }, { letter: 'C', minScore: 70, maxScore: 79 }, { letter: 'D', minScore: 60, maxScore: 69 }, { letter: 'F', minScore: 0, maxScore: 59 }] },
    attendanceRequired: true,
    attendancePolicy: 'daily_presence',
    schoolDays: [1, 2, 3, 4, 5],
    startTime: SAMPLE.bell[0].startTime,
    endTime: SAMPLE.bell[SAMPLE.bell.length - 1].endTime,
    periodDuration: 45,
    notificationsEnabled: true,
    emailNotifications: true,
    smsNotifications: false,
    features: { attendance: true, grades: true, enrollment: true, curriculum: true, scheduling: true, parentPortal: true, studentPortal: true, staffAttendance: true },
    createdAt: stamp,
    updatedAt: stamp,
  }
}

const policy = (): AttendancePolicyResponseDto => ({ schoolId: SAMPLE.school.id, effectiveMode: 'daily_presence', modeSource: 'school', countingPolicy: PLATFORM_ATTENDANCE_COUNTING_POLICY, countingSource: 'platform', archetype: SAMPLE.tenant.archetype })

/** The admin's money on Today. Every other money read belongs to the Finance screens and is not answered here. */
function paymentsSummary(from: string, to: string) {
  const { total, payments } = from === to ? MONEY_TODAY.morning : MONEY_TODAY.week
  const none = { count: 0, amount: 0 }
  return {
    schoolId: SAMPLE.school.id, from, to, completed: { count: payments, amount: total }, partiallyRefunded: { ...none, refundedAmount: 0, netAmount: 0 }, refunded: none, voided: none, pending: none, failed: none,
    netCollected: total, totalRefunded: 0, totalCount: payments, truncated: false, generatedAt: SAMPLE.now.iso,
  }
}
const lateBills = (): Pick<DashboardSummary, 'invoicesByStatus' | 'overdue' | 'truncated'> => ({ invoicesByStatus: { overdue: MONEY_TODAY.late.count }, overdue: MONEY_TODAY.late.amount, truncated: false })

const LEADER_PERSONAS = new Set(['admin', 'principal', 'vice-principal'])

export function sampleSchoolHandlers({ persona, drawn = false }: SampleSchoolOptions = {}): HttpHandler[] {
  const students = SAMPLE.students
  const view = studentsViewOf(persona)
  const me = persona && persona !== 'visitor' ? sessionPersona(persona).persona : undefined
  const exits = Object.keys(LEFT_ON).length
  let day = staffAttendanceDay()

  const studentRows = (url: URL) => {
    const include = new Set(csv(url, 'include'))
    // The second records come last: the approved list draws none of them among its rows, only behind To fix.
    const rows = [...studentsListed(view).map((s) => studentListItem(s, view, include)), ...(view === 'leader' ? secondRecords(include) : [])]
    return drawn ? rows : url.searchParams.get('sort') === 'name' ? rows.sort(byName) : rows
  }
  const classOf = new Map(students.map((s) => [s.id, s.classId]))

  /** One person's, student's or class's day; the whole school's with scope=school. */
  const timetable = (url: URL, date: string) => {
    const q = url.searchParams
    const staffId = q.get('teacher') === 'me' ? me?.staffId ?? '' : q.get('staffId')
    const classId = q.get('studentId') ? classOf.get(q.get('studentId')!) ?? '' : null
    const section = q.get('sectionId')
    const key = classId ? SAMPLE.classes.find((c) => c.id === classId)?.name : undefined
    return periodsOn(date).filter(
      (p) =>
        (staffId === null || p.staff.some((t) => t.staffId === staffId) || p.cover?.substituteStaffId === staffId) &&
        (classId === null || p.sectionName === key) &&
        (!section || p.sectionId === section) &&
        (q.get('cover') !== 'needed' || !!p.coverNeeded),
    )
  }

  return [
    http.get('/api/schools/:schoolId', ({ params, request }) => (params.schoolId === SAMPLE.school.id ? HttpResponse.json(schoolDto()) : notFound(new URL(request.url).pathname))),
    http.get('/api/schools/:schoolId/academic-years', () => HttpResponse.json({ items: [academicYearDto()], hasMore: false })),
    http.get('/api/schools/:schoolId/academic-years/current', () => HttpResponse.json(academicYearDto())),
    http.get('/api/schools/:schoolId/academic-years/:yearId/grading-periods', () => HttpResponse.json({ items: SAMPLE.year.terms.map(gradingPeriodDto), hasMore: false })),
    http.get('/api/schools/:schoolId/class-periods', () => HttpResponse.json({ items: SAMPLE.bell.map(classPeriodDto), hasMore: false })),
    http.get('/api/schools/:schoolId/departments', () => HttpResponse.json({ items: departmentDtos(), hasMore: false })),
    http.get('/api/schools/:schoolId/configuration', () => HttpResponse.json(configuration())),
    http.get('/api/schools/:schoolId/calendar-dates', ({ request }) => {
      const url = new URL(request.url)
      const from = url.searchParams.get('startDate') ?? SAMPLE.year.startDate
      return HttpResponse.json(page(daysBetween(from, url.searchParams.get('endDate') ?? SAMPLE.year.endDate).map(calendarDate), url, 100))
    }),
    http.get('/api/schools/:schoolId/calendar-dates/:date', ({ params }) => HttpResponse.json(calendarDate(String(params.date)))),
    http.get('/api/tenants/:tenantId/settings', () => HttpResponse.json(workspaceSettingsDto())),
    http.get('/api/tenants/my/settings', () => HttpResponse.json({ regional: workspaceSettingsDto().regional })),

    http.get(`${A}/students`, ({ request }) => {
      const url = new URL(request.url)
      const sectionIds = csv(url, 'sectionId')
      const classIds = new Set(sectionIds.map((id) => sectionById(id)?.class.id))
      const grade = url.searchParams.get('gradeLevel')
      const status = url.searchParams.get('status')
      const q = (url.searchParams.get('search') ?? '').trim().toLowerCase()
      const rows = studentRows(url).filter(
        (s) => (!sectionIds.length || classIds.has(classOf.get(s.studentId))) && (!grade || s.currentGradeLevel === grade) && (!status || s.status === status) && (!q || s.fullName.toLowerCase().includes(q) || !!s.studentNumber?.toLowerCase().includes(q)),
      )
      return HttpResponse.json(page(rows, url))
    }),
    // Before students/:studentId, which would read "duplicate-candidates" as an id.
    http.get(`${A}/students/duplicate-candidates`, () => HttpResponse.json(view === 'leader' ? duplicateCandidates() : { items: [], hasMore: false, total: 0 })),
    http.get(`${A}/students/:studentId`, ({ params, request }) => {
      const s = students.find((x) => x.id === params.studentId)
      return s ? HttpResponse.json(studentDto(s)) : notFound(new URL(request.url).pathname)
    }),

    http.get(`${A}/leave-requests`, ({ request }) => {
      const status = new URL(request.url).searchParams.get('status')
      return HttpResponse.json({ items: STUDENT_LEAVE.filter((l) => (!status || l.status === status) && studentsListed(view).some((s) => s.id === l.studentId)) })
    }),
    http.get(`${A}/students/:studentId/leave-requests`, ({ params }) => HttpResponse.json({ items: STUDENT_LEAVE.filter((l) => l.studentId === params.studentId) })),

    http.get(`${A}/courses`, ({ request }) => HttpResponse.json(page(LESSONS.map(courseDto), new URL(request.url), 200))),
    http.get(`${A}/sections`, ({ request }) => {
      const url = new URL(request.url)
      const q = url.searchParams
      if (q.get('view') === 'timetable') {
        const from = q.get('from')
        if (from) {
          const to = q.get('to') ?? from
          const days = daysBetween(from, to)
          return HttpResponse.json({ schoolId: SAMPLE.school.id, from, to, scope: q.get('scope') ?? 'me', items: days.flatMap((date) => timetable(url, date).map((p) => ({ ...p, date }))), nonSchoolDates: days.filter((d) => !isSchoolDay(d)) })
        }
        const date = q.get('date') ?? TODAY
        return HttpResponse.json({ date, schoolId: SAMPLE.school.id, isSchoolDay: isSchoolDay(date), bell: { bellScheduleId: null, name: null, dayType: null, source: 'class_periods' }, periods: timetable(url, date) })
      }
      const teacherId = q.get('teacherId')
      return HttpResponse.json(page(SECTIONS.map((s) => s.dto).filter((s) => !teacherId || s.primaryTeacherId === teacherId), url, 200))
    }),
    // Before sections/:sectionId, which would read these words as an id.
    http.get(`${A}/sections/summary`, ({ request }) => onlyToday(request, () => sectionsSummary(new URL(request.url).searchParams.get('teacher') === 'me' ? me?.staffId ?? '-' : undefined))),
    http.get(`${A}/sections/grade-mismatches`, () => HttpResponse.json(gradeMismatches())),
    http.get(`${A}/sections/:sectionId/students`, ({ params, request }) => {
      const s = sectionById(params.sectionId)
      return s ? HttpResponse.json(rosterDto(s)) : notFound(new URL(request.url).pathname)
    }),
    http.get(`${A}/sections/:sectionId`, ({ params, request }) => {
      const s = sectionById(params.sectionId)
      return s ? HttpResponse.json(s.dto) : notFound(new URL(request.url).pathname)
    }),

    http.get(`${A}/section-attendance`, ({ request }) => {
      const url = new URL(request.url)
      const s = sectionById(url.searchParams.get('sectionId'))
      return HttpResponse.json({ items: s ? sectionAttendance(s, url.searchParams.get('date') ?? TODAY) : [], hasMore: false })
    }),
    http.get(`${A}/attendance/policy`, () => HttpResponse.json(policy())),
    http.get(`${A}/attendance/presence-locks`, ({ request }) => HttpResponse.json({ schoolId: SAMPLE.school.id, date: new URL(request.url).searchParams.get('date') ?? TODAY, locks: [] })),
    http.get(`${A}/attendance/overview`, ({ request }) => onlyToday(request, attendanceOverview)),
    // `view=backlog` is another answer, which this school does not hold.
    http.get(`${A}/attendance/summary`, ({ request }) => (new URL(request.url).searchParams.has('view') ? undefined : HttpResponse.json(todaySummary()))),
    http.get(`${A}/dashboard/overview`, () =>
      HttpResponse.json({
        schoolId: SAMPLE.school.id,
        academicYearId: SAMPLE.year.id,
        date: TODAY,
        enrollment: { totalEnrolled: students.length, byGradeLevel: byGrade(), byStatus: { active: students.length }, recentEnrollments: 0, recentWithdrawals: 0 },
        activeSectionsCount: SAMPLE.classes.length,
        familyCount: SAMPLE.families.length,
        attendance: { ...todaySummary(), remote: 0 },
        _cached: false,
      }),
    ),
    // The screens count all 438 as enrolled, the three who left included; `byStatus` tells them apart.
    http.get(`${A}/schools/:schoolId/years/:yearId/enrollments/summary`, () => HttpResponse.json({ totalEnrolled: students.length, byGradeLevel: byGrade(), byStatus: { active: students.length - exits, withdrawn: exits } })),
    http.get(`${A}/schools/:schoolId/years/:yearId/enrollments`, ({ request }) => HttpResponse.json(page(students.map(enrollmentDto), new URL(request.url), 200))),
    http.get(`${A}/schools/:schoolId/movements`, ({ params, request }) => {
      const url = new URL(request.url)
      const from = url.searchParams.get('from') ?? SAMPLE.year.startDate
      const to = url.searchParams.get('to') ?? TODAY
      const rows = movementsBetween(from, to)
      const left = rows.filter((m) => m.kind === 'exit').length
      return HttpResponse.json({ schoolId: params.schoolId, from, to, counts: { entries: rows.length - left, exits: left }, ...page(rows, url, 100) })
    }),
    http.get(`${A}/schools/:schoolId/families`, ({ request }) => HttpResponse.json(page(SAMPLE.families.map(familyListItem), new URL(request.url)))),

    http.get('/api/staff', ({ request }) => HttpResponse.json(page((drawn ? staffInOrder : SAMPLE.staff).map(staffDto), new URL(request.url), 100))),
    // Before staff/:staffId, which would read "summary" as an id.
    http.get('/api/staff/summary', () => HttpResponse.json(staffSummary())),
    http.get('/api/staff/:staffId/leave', ({ params }) => HttpResponse.json({ items: STAFF_LEAVE.filter((l) => l.staffId === params.staffId), hasMore: false })),
    http.get('/api/staff/:staffId/credentials', ({ params }) => {
      const p = SAMPLE.staff.find((x) => x.id === params.staffId)
      return HttpResponse.json({ items: p ? credentialDtos(p) : [] })
    }),
    http.get('/api/staff/:staffId', ({ params, request }) => {
      const p = SAMPLE.staff.find((x) => x.id === params.staffId)
      if (!p) return notFound(new URL(request.url).pathname)
      // A colleague reads the directory projection: leaders, the organization admin and the person get the record (#2375).
      const full = !persona || LEADER_PERSONAS.has(persona) || me?.staffId === p.id
      return HttpResponse.json(full ? staffDto(p) : staffDirectoryDto(p))
    }),
    http.get(`${A}/transport/routes`, () => HttpResponse.json({ items: routeDtos() })),
    http.get('/api/schools/:schoolId/leave', ({ request }) => {
      const q = new URL(request.url).searchParams
      const items = staffLeaveBetween(q.get('from') ?? SAMPLE.year.startDate, q.get('to') ?? SAMPLE.year.endDate, q.get('status'))
      return HttpResponse.json({ items: q.get('involving') === 'me' ? items.filter((l) => l.staffId === me?.staffId) : items, truncated: false })
    }),
    http.get('/api/schools/:schoolId/staff-attendance', ({ request }) => {
      const q = new URL(request.url).searchParams
      const from = q.get('from') ?? TODAY
      return HttpResponse.json({ enabled: true, days: day.date >= from && day.date <= (q.get('to') ?? from) ? [day] : [] })
    }),
    // A save replaces the day, so Mark in can be followed; one made from an older copy is refused, as on the server.
    http.put('/api/schools/:schoolId/staff-attendance/:date', async ({ request }) => {
      const body = (await request.json()) as { entries: StaffAttendanceEntryDto[]; expectedVersion?: number }
      if (body.expectedVersion !== undefined && body.expectedVersion !== day.version) return HttpResponse.json({ message: 'Someone saved this day first', code: 'STAFF_ATTENDANCE_VERSION_CONFLICT' }, { status: 409 })
      day = { ...day, entries: body.entries, version: day.version + 1, markedAt: SAMPLE.now.iso } satisfies StaffAttendanceDayDto
      return HttpResponse.json(day)
    }),
    http.get('/api/users/summary', () => HttpResponse.json({ items: staffLastSeen() })),
    http.get('/api/users/:userId', ({ params }) => {
      const p = SAMPLE.personas.find((x) => x.userId === params.userId)
      return p ? HttpResponse.json({ userId: p.userId, firstName: p.firstName, lastName: p.lastName, displayName: name(p), ...(p.staffId && { staffId: p.staffId }) }) : undefined
    }),

    http.get('/api/finance/schools/:schoolId/payments/summary', ({ request }) => {
      const q = new URL(request.url).searchParams
      return HttpResponse.json(paymentsSummary(q.get('from') ?? TODAY, q.get('to') ?? TODAY))
    }),
    http.get('/api/finance/schools/:schoolId/dashboard/summary', () => HttpResponse.json(lateBills())),
  ]
}
