// The sample school's answers are the approved design's figures, in the published shapes.
import {
  attendanceOverviewResponseSchema,
  attendancePolicyResponseSchema,
  calendarDateListResponseSchema,
  classPeriodListResponseSchema,
  courseListResponseSchema,
  departmentListResponseSchema,
  duplicateCandidatesResponseSchema,
  gradingPeriodListResponseSchema,
  movementsResponseSchema,
  schoolConfigResponseSchema,
  schoolLeaveListResponseSchema,
  sectionAttendanceResponseSchema,
  sectionGradeMismatchReportSchema,
  sectionResponseSchema,
  sectionRosterResponseSchema,
  sectionsSummaryResponseSchema,
  sectionTimetableRangeResponseSchema,
  sectionTimetableResponseSchema,
  staffAttendanceRangeResponseSchema,
  staffListResponseSchema,
  staffSummarySchema,
  studentLeaveListSchema,
  studentListResponseSchema,
  type SectionAttendanceResponseDto,
  type SectionResponseDto,
  type StudentListItemDto,
} from '@aibrains/shared-types'
import { getResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { SAMPLE, classByKey, sectionDto, staffNamed, studentNamed } from '../fixtures/sample-school'
import { sampleRoute } from '../../e2e/fixtures/sample-school'
import { sampleSchoolHandlers } from './sample-school'

const S = SAMPLE.school.id
const TODAY = SAMPLE.now.date
const world = (persona?: string) => {
  const handlers = sampleSchoolHandlers({ persona, drawn: true })
  return async (path: string, init?: RequestInit) => {
    const res = await getResponse(handlers, new Request(`http://localhost${path}`, init), { baseUrl: 'http://localhost' })
    if (!res) throw new Error(`The sample school does not answer ${path}`)
    return { status: res.status, ...(await res.json()) }
  }
}
const people = '/api/academics/students?limit=500&include=sections,attendanceRate'
const leader = world('principal')

describe('Students', () => {
  it.each(['admin', 'principal', 'vice-principal'])('%s: 438 students, 62 new, 3 left, 4 to review, 3 possible second records, 6 under 80%%', async (persona) => {
    const get = world(persona)
    const list = studentListResponseSchema.parse(await get(people)).items
    const pairs = duplicateCandidatesResponseSchema.parse(await get('/api/academics/students/duplicate-candidates')).items
    expect(pairs).toHaveLength(3)
    const second = new Set(pairs.map((p) => p.pairs[0].studentIds[1]))
    const kept = list.filter((s) => !second.has(s.studentId))
    expect([list.length, kept.length]).toEqual([441, 438])
    expect(kept.filter((s) => s.status === 'withdrawn')).toHaveLength(3)
    expect(kept.filter((s) => s.enrollmentDate! >= SAMPLE.year.startDate)).toHaveLength(62)
    expect(kept.filter((s) => s.guardians?.every((g) => g.hasPhone === false))).toHaveLength(4)
    const low = kept.filter((s) => (s.attendanceRate?.rate ?? 100) < 80)
    expect(low.map((s) => s.attendanceRate?.rate)).toEqual(Array(6).fill(74))
    for (const s of kept) expect(Math.round((s.attendanceRate!.presentDays / s.attendanceRate!.recordedDays) * 100), s.fullName).toBe(s.attendanceRate?.rate)
  })
  it('a teacher reads the students of their own three classes, and no second records', async () => {
    const get = world('teacher')
    const { items: list } = await get(people)
    expect(list).toHaveLength(['8B', '10A', '8A'].reduce((n, k) => n + classByKey(k).size, 0))
    expect((await get('/api/academics/students/duplicate-candidates')).items).toEqual([])
  })
  it('the office reads 438 with no second records', async () => expect((await world('accountant')(people)).items).toHaveLength(438))
  it('a unit test reads 438 students by last name, no second records', async () => {
    const res = await getResponse(sampleSchoolHandlers(), new Request(`http://localhost${people}&sort=name`), { baseUrl: 'http://localhost' })
    const names = (await res!.json()).items.map((s: StudentListItemDto) => `${s.lastName} ${s.firstName}`)
    expect(names).toHaveLength(438)
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)))
  })
  it('each student says their class', async () => {
    const ethan = (await leader(people)).items.find((s: StudentListItemDto) => s.studentNumber === 'ID 2024-0412')
    expect(ethan.sections[0]).toMatchObject({ sectionId: classByKey('8B').id, sectionName: 'Grade 8 B' })
  })
  it('62 joined and 3 left this year', async () => {
    expect(movementsResponseSchema.parse(await leader(`/api/academics/schools/${S}/movements`)).counts).toEqual({ entries: 62, exits: 3 })
  })
})

describe('Classes', () => {
  it('26 classes keep attendance, 24 marked, 390 present, one with no homeroom teacher, one student in another grade', async () => {
    const list = await leader('/api/academics/sections?limit=500')
    for (const s of list.items) sectionResponseSchema.parse(s)
    const homerooms = list.items.filter((s: SectionResponseDto) => s.keepsDailyRegister !== false)
    expect(homerooms).toHaveLength(26)
    expect(homerooms.filter((s: SectionResponseDto) => !s.primaryTeacherId).map((s: SectionResponseDto) => s.sectionId)).toEqual([classByKey('12B').id])
    const summary = sectionsSummaryResponseSchema.parse(await leader('/api/academics/sections/summary'))
    const marked = summary.items.filter((s) => s.attendance.state === 'complete')
    expect(marked).toHaveLength(24)
    expect(marked.reduce((n, s) => n + s.attendance.byStatus.present, 0)).toBe(390)
    expect(sectionGradeMismatchReportSchema.parse(await leader('/api/academics/sections/grade-mismatches')).mismatchCount).toBe(1)
  })
  it('a teacher asks for their own', async () => {
    const mine = (await world('teacher')('/api/academics/sections/summary?teacher=me')).items
    expect(mine.length).toBeGreaterThan(0)
    expect(new Set(mine.map((s: SectionResponseDto) => s.primaryTeacherName))).toEqual(new Set(['Claire Greene']))
  })
  it('the courses parse, and every subject class names one of them', async () => {
    const courses = new Set(courseListResponseSchema.parse(await leader('/api/academics/courses')).items.map((c) => c.courseId))
    for (const s of (await leader('/api/academics/sections?limit=500')).items) if (s.keepsDailyRegister === false) expect(courses).toContain(s.courseId)
  })
})

describe('Take attendance', () => {
  const b8 = classByKey('8B')
  it('Grade 8 B: 17 on the list, one late, one absent, one with no mark', async () => {
    const roster = sectionRosterResponseSchema.parse(await leader(`/api/academics/sections/${b8.id}/students`))
    expect([roster.students.length, roster.totalCount]).toEqual([b8.size, b8.size])
    const { items } = await leader(`/api/academics/section-attendance?sectionId=${b8.id}&schoolId=${S}&date=${TODAY}`)
    for (const r of items) sectionAttendanceResponseSchema.parse(r)
    const count = (status: string) => items.filter((r: SectionAttendanceResponseDto) => r.status === status).length
    expect([count('present'), count('late'), count('absent'), b8.size - items.length]).toEqual([b8.size - 3, 1, 1, 1])
    expect(items.find((x: SectionAttendanceResponseDto) => x.status === 'late')).toMatchObject({ studentId: studentNamed('Owen Wright').id, checkInTime: '09:36' })
  })
  it('Zoe Morris has a sick leave request waiting until Friday, and five wait in all', async () => {
    const { items } = studentLeaveListSchema.parse(await leader('/api/academics/leave-requests?status=pending'))
    expect(items).toHaveLength(5)
    expect(items.find((l) => l.studentId === studentNamed('Zoe Morris').id)).toMatchObject({ category: 'sick', toDate: '2027-02-12' })
  })
  it('a class not marked has no records, and the policy is once a day', async () => {
    expect((await leader(`/api/academics/section-attendance?sectionId=${classByKey('7A').id}&date=${TODAY}`)).items).toEqual([])
    expect(attendancePolicyResponseSchema.parse(await leader('/api/academics/attendance/policy')).effectiveMode).toBe('daily_presence')
  })
})

describe('Today', () => {
  it('412 in, 24 absent, 7 A and 9 B not marked', async () => {
    const o = attendanceOverviewResponseSchema.parse(await leader('/api/academics/attendance/overview'))
    expect(o.todaySummary!.totalRecorded - o.todaySummary!.absent).toBe(SAMPLE.counts.inToday)
    expect(o.todaySummary!.absent).toBe(SAMPLE.counts.absent)
    const left = o.sectionCompletion.sections.filter((s) => s.expected && !s.isComplete)
    expect(left.map((s) => s.sectionId)).toEqual([classByKey('7A').id, classByKey('9B').id])
  })
  it('26 classes are in session in every period, with today\u2019s four covers', async () => {
    const t = sectionTimetableResponseSchema.parse(await leader(`/api/academics/sections?view=timetable&scope=school&date=${TODAY}`))
    for (let order = 1; order <= 8; order++) expect(t.periods.filter((p) => p.order === order)).toHaveLength(26)
    expect(t.periods.filter((p) => p.cover).map((p) => [p.order, p.sectionName, p.cover!.substituteName])).toEqual([
      [1, 'Grade 5 A', 'Kyle Lindgren'], [1, 'Grade 10 A', 'Paige Young'], [1, 'Grade 11 B', 'Angelina Turner'], [2, 'Grade 11 B', 'Walter Lawson'],
    ])
    expect(t.periods.find((p) => p.cover?.substituteName === 'Walter Lawson')).toMatchObject({ courseName: 'Science', room: 'Room 303' })
  })
  it('a teacher\u2019s own day, a student\u2019s own week, and no periods at the weekend', async () => {
    const day = sectionTimetableResponseSchema.parse(await world('teacher')(`/api/academics/sections?view=timetable&teacher=me&date=${TODAY}`))
    expect(day.periods.map((p) => [p.order, p.sectionName, p.courseName])).toEqual([[1, 'Grade 8 B', 'Math'], [2, 'Grade 10 A', 'Math'], [3, 'Grade 9 B', 'Math'], [5, 'Grade 11 A', 'Math'], [7, 'Grade 8 A', 'Science']])
    const ethan = SAMPLE.students.find((s) => s.studentNumber === 'ID 2024-0412')!
    const week = sectionTimetableRangeResponseSchema.parse(await leader(`/api/academics/sections?view=timetable&studentId=${ethan.id}&from=2027-02-08&to=2027-02-14`))
    expect(week.items).toHaveLength(40)
    expect(week.nonSchoolDates).toEqual(['2027-02-13', '2027-02-14'])
  })
  it('the admin\u2019s money: this week, this morning and late bills', async () => {
    const get = world('admin')
    const sum = async (from: string) => (await get(`/api/finance/schools/${S}/payments/summary?from=${from}&to=${TODAY}`)).netCollected
    expect([await sum('2027-02-08'), await sum(TODAY)]).toEqual([273200, 38400])
    expect(await get(`/api/finance/schools/${S}/dashboard/summary`)).toMatchObject({ overdue: 143280, invoicesByStatus: { overdue: 24 } })
  })
})

describe('Staff', () => {
  const dayPath = `/api/schools/${S}/staff-attendance`
  it('48 staff in the drawn order, 44 in, 3 away, 1 not in yet, 2 with no login', async () => {
    const list = staffListResponseSchema.parse(await leader('/api/staff'))
    expect(list.items).toHaveLength(48)
    const departments = departmentListResponseSchema.parse(await leader(`/api/schools/${S}/departments`)).items.map((d) => d.departmentId)
    for (const p of list.items) if (p.departmentId) expect(departments).toContain(p.departmentId)
    const { days, enabled } = staffAttendanceRangeResponseSchema.parse(await leader(`${dayPath}?from=${TODAY}&to=${TODAY}`))
    expect(enabled).toBe(true)
    expect(days[0].entries.filter((e) => e.status !== 'on_leave')).toHaveLength(44)
    expect(days[0].entries).toHaveLength(47)
    expect(days[0].entries.filter((e) => e.status === 'late')).toEqual([{ staffId: staffNamed('Dominic Cooper').id, status: 'late', checkIn: '09:20' }])
    expect(staffSummarySchema.parse(await leader('/api/staff/summary'))).toMatchObject({ total: 48, awayToday: 3, notSignedInToday: 4, byAccessStatus: { none: 2 } })
  })
  it('three on approved leave today, three requests waiting', async () => {
    const leave = async (q: string) => schoolLeaveListResponseSchema.parse(await leader(`/api/schools/${S}/leave?${q}`)).items
    expect(await leave(`status=approved&from=${TODAY}&to=${TODAY}`)).toHaveLength(3)
    expect(await leave('status=pending')).toHaveLength(3)
  })
  it('nobody was last seen after now, and people with no login are not in the answer', async () => {
    const { items } = await leader('/api/users/summary?view=presence')
    expect(items.length).toBeGreaterThan(40)
    for (const i of items) expect(Date.parse(i.lastSeenAt)).toBeLessThanOrEqual(Date.parse(SAMPLE.now.iso))
  })
  it('marking someone in is kept, and a save from an older copy is refused', async () => {
    const get = world('principal')
    const { version, entries } = (await get(`${dayPath}?from=${TODAY}&to=${TODAY}`)).days[0]
    const save = () => get(`${dayPath}/${TODAY}`, { method: 'PUT', body: JSON.stringify({ entries: [...entries, { staffId: staffNamed('Paige Lawson').id, status: 'present' }], expectedVersion: version }) })
    expect((await save()).entries).toHaveLength(48)
    expect((await get(`${dayPath}?from=${TODAY}&to=${TODAY}`)).days[0].entries).toHaveLength(48)
    expect(await save()).toMatchObject({ status: 409, code: 'STAFF_ATTENDANCE_VERSION_CONFLICT' })
  })
})

describe('the records the screens are drawn on', () => {
  const [ethan, b8] = [studentNamed('Ethan Carter'), classByKey('8B').id]
  it.each([
    ['academics-students-record', '/academics/students/$studentId', `/academics/students/${ethan.id}`],
    ['academics-classes-rollcall--as-teacher', '/academics/classrooms/$sectionId/attendance', `/academics/classrooms/${b8}/attendance`],
    ['people-staff-give-login--sent', '/people/staff/$staffId', `/people/staff/${staffNamed('Rebecca Sanders').id}`],
    ['academics-exams-exam', '/academics/exams/$examId', '/academics/exams/$examId'],
  ])('%s', (screen, route, opens) => expect(sampleRoute(screen, route)).toBe(opens))
  it('attendance for a period opens on Math in 9 B', async () => {
    const id = sampleRoute('academics-classes-rollcall--period', '$sectionId')
    expect(await leader(`/api/academics/sections/${id}`)).toMatchObject({ sectionName: 'Grade 9 B', courseName: 'Math' })
  })
  it('every other screen\u2019s record is in the sample school', () => {
    for (const id of ['academics-classes-marks', 'pending-leaving-leave-school', 'final-documents-staff-papers', 'final-hostel-part-month', 'finance-accounts-payment-plan']) expect(() => sampleRoute(id, '$studentId')).not.toThrow()
  })
})

describe('the calendar and the bell', () => {
  it('three terms, eight periods, a Monday to Friday week', async () => {
    const terms = gradingPeriodListResponseSchema.parse(await leader(`/api/schools/${S}/academic-years/${SAMPLE.year.id}/grading-periods`)).items
    expect(terms.find((t) => TODAY >= t.startDate && TODAY <= t.endDate)?.name).toBe('Winter term')
    expect(classPeriodListResponseSchema.parse(await leader(`/api/schools/${S}/class-periods`)).items.filter((p) => p.isAcademic)).toHaveLength(8)
    expect(schoolConfigResponseSchema.parse(await leader(`/api/schools/${S}/configuration`)).schoolDays).toEqual([1, 2, 3, 4, 5])
    const feb = calendarDateListResponseSchema.parse(await leader(`/api/schools/${S}/calendar-dates?startDate=2027-02-01&endDate=2027-02-28`)).items
    expect(feb).toHaveLength(28)
    expect(feb.find((d) => d.date === TODAY)).toMatchObject({ isInstructionalDay: true, dayOfWeek: 'wednesday' })
  })
  it('a section has the class name the design draws', () => expect(sectionDto(classByKey('8B')).sectionName).toBe('Grade 8 B'))
})
