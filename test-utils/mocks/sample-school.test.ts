// The sample school's answers are the approved design's figures, in the published shapes.
import {
  approvalInboxResponseSchema,
  attendanceOverviewResponseSchema,
  attendancePolicyResponseSchema,
  billingAccountResponseSchema,
  calendarDateListResponseSchema,
  classPeriodListResponseSchema,
  courseListResponseSchema,
  departmentListResponseSchema,
  duplicateCandidatesResponseSchema,
  examListResponseSchema,
  examResponseSchema,
  gradingPeriodListResponseSchema,
  invoiceResponseSchema,
  movementsResponseSchema,
  paymentResponseSchema,
  schoolConfigResponseSchema,
  leaveListResponseSchema,
  schoolLeaveListResponseSchema,
  lessonListSchema,
  ptmListSchema,
  ptmSlotListSchema,
  recordDocumentListSchema,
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
  type CalendarDateResponseDto,
  type Invoice,
  type Payment,
  type SectionAttendanceResponseDto,
  type SectionResponseDto,
  type StudentListItemDto,
} from '@aibrains/shared-types'
import { getResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { SAMPLE, classByKey, sectionDto, staffNamed, studentNamed } from '../fixtures/sample-school'
import { daysBetween } from '../fixtures/sample-school/day'
import { WINTER_EXAM } from '../fixtures/sample-school/exam-sheets'
import { MANY_EXAMS } from '../fixtures/sample-school/exams'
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
    const kept = new Set(homerooms.map((s: SectionResponseDto) => s.sectionId))
    const marked = summary.items.filter((s) => s.attendance.state === 'complete' && kept.has(s.sectionId))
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
  it('two more are approved, a teacher reads her homeroom and 11 A, and the reason only on the ones she decides', async () => {
    const all = studentLeaveListSchema.parse(await leader('/api/academics/leave-requests')).items
    expect(all.filter((l) => l.status === 'approved').map((l) => [l.studentId, l.fromDate, l.days])).toEqual([[studentNamed('Susanna Lindgren').id, TODAY, 2], [studentNamed('Owen Wright').id, '2027-02-25', 2]])
    const hers = studentLeaveListSchema.parse(await world('teacher')('/api/academics/leave-requests')).items
    const reasons = (people: string[]) => people.map((n) => hers.find((l) => l.studentId === studentNamed(n).id)?.reason !== undefined)
    expect(hers).toHaveLength(4)
    expect(reasons(['Zoe Morris', 'Olivia Gordon', 'Andre King'])).toEqual([true, true, false])
  })
  it('a person reads their own leave this year as My leave draws it, the latest ask first', async () => {
    const me = SAMPLE.personas.find((p) => p.id === 'accountant')!
    const { items } = leaveListResponseSchema.parse(await world('accountant')(`/api/staff/${me.staffId}/leave`))
    expect(items.map((l) => [l.leaveType, l.startDate, l.totalDays, l.status])).toEqual([
      ['personal', '2027-02-18', 1, 'pending'],
      ['personal', '2027-02-02', 3, 'approved'],
      ['annual', '2027-03-23', 3, 'approved'],
      ['annual', '2026-12-14', 4, 'approved'],
    ])
    expect(new Set(items.map((l) => l.staffName))).toEqual(new Set(['Kevin Doyle']))
  })

  it('later in February three more staff are away, and Claire Greene asks for the 18th alone', async () => {
    const { items } = await leader(`/api/schools/${S}/leave?from=2027-02-01&to=2027-02-28`)
    const days = (n: string) => items.filter((l: { staffName: string }) => l.staffName === n).map((l: { startDate: string; endDate: string }) => [l.startDate, l.endDate])
    expect([days('Paige Young'), days('Grace Holloway'), days('Priscilla Nguyen'), days('Claire Greene')]).toEqual([
      [['2027-02-16', '2027-02-17']], [['2027-02-25', '2027-02-26']], [['2027-02-22', '2027-02-26']], [['2027-02-18', '2027-02-18']],
    ])
  })
  it('a teacher\u2019s periods are marked one class at a time: two so far, 15 of 17 in and 17 of 18 in', async () => {
    const claire = world('teacher')
    const mine = sectionsSummaryResponseSchema.parse(await claire('/api/academics/sections/summary?teacher=me')).items.filter((s) => s.courseName)
    const inNow = (s: (typeof mine)[number]) => [s.sectionName, s.courseName, s.attendance.recordedCount - (s.attendance.byStatus.absent ?? 0), s.studentCount]
    const marked = mine.filter((s) => s.attendance.state === 'complete')
    expect(marked.map(inNow)).toEqual([['Grade 8 B', 'Math', 15, 17], ['Grade 10 A', 'Math', 17, 18]])
    for (const s of marked) {
      const items: SectionAttendanceResponseDto[] = (await claire(`/api/academics/section-attendance?sectionId=${s.sectionId}&schoolId=${S}&date=${TODAY}`)).items
      for (const r of items) expect(sectionAttendanceResponseSchema.parse(r).sectionId).toBe(s.sectionId)
      const count = (status: string) => items.filter((r) => r.status === status).length
      expect([items.length, count('present'), count('late'), count('absent')]).toEqual([s.studentCount, s.attendance.byStatus.present, s.attendance.byStatus.late ?? 0, s.attendance.byStatus.absent])
    }
    const day = async (date: string) => sectionTimetableResponseSchema.parse(await claire(`/api/academics/sections?view=timetable&teacher=me&date=${date}`)).periods.map((p) => p.attendanceTaken)
    expect(await day(TODAY)).toEqual([true, true, false, false, false])
    expect(new Set([...(await day('2027-02-11')), ...(await day('2027-02-09'))])).toEqual(new Set([false, null]))
  })
  it('no two marks share an id', async () => {
    const ids: string[] = []
    for (const s of (await leader('/api/academics/sections?limit=500')).items) ids.push(...(await leader(`/api/academics/section-attendance?sectionId=${s.sectionId}&date=${TODAY}`)).items.map((r: SectionAttendanceResponseDto) => r.sectionAttendanceId))
    expect(new Set(ids).size).toBe(ids.length)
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
  it('26 classes are in session in every period, with today\u2019s five covers', async () => {
    const t = sectionTimetableResponseSchema.parse(await leader(`/api/academics/sections?view=timetable&scope=school&date=${TODAY}`))
    for (let order = 1; order <= 8; order++) expect(t.periods.filter((p) => p.order === order)).toHaveLength(26)
    expect(t.periods.filter((p) => p.cover).map((p) => [p.order, p.sectionName, p.cover!.substituteName])).toEqual([
      [1, 'Grade 5 A', 'Kyle Lindgren'], [1, 'Grade 10 A', 'Paige Young'], [1, 'Grade 11 B', 'Angelina Turner'], [2, 'Grade 11 B', 'Walter Lawson'], [8, 'Grade 8 B', 'Kyle Lindgren'],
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
  it('the next periods\u2019 lessons, for staff only', async () => {
    const lessons = async (persona: string) => {
      const get = world(persona)
      const periods = sectionTimetableResponseSchema.parse(await world('teacher')(`/api/academics/sections?view=timetable&teacher=me&date=${TODAY}`)).periods
      return Promise.all(periods.map((p) => get(`/api/academics/sections/${p.sectionId}/lessons?schoolId=${S}`)))
    }
    expect((await lessons('teacher')).map((l) => lessonListSchema.parse(l).items.map((x) => [x.title, x.plannedOn]))).toEqual([[], [], [['Chapter 6, ratios', TODAY]], [['Tests back', TODAY]], []])
    expect((await lessons('parent')).every((r) => r.status === 403)).toBe(true)
  })
  it('a teacher finds their own papers by their sign-in: the license runs out in 41 days', async () => {
    const claire = SAMPLE.personas.find((p) => p.id === 'teacher')!
    const { staffId } = await world('teacher')(`/api/users/${claire.userId}`)
    const read = (persona: string) => world(persona)(`/api/academics/staff/${staffId}/documents?schoolId=${S}`)
    const own = recordDocumentListSchema.parse(await read('teacher')).items
    expect(own).toHaveLength(4)
    expect(own.filter((d) => d.expiresOn).map((d) => [d.documentType, d.documentTitle, daysBetween(TODAY, d.expiresOn!).length - 1])).toEqual([['licence', 'Teaching license', 41]])
    expect((await read('principal')).items).toHaveLength(4)
    expect((await read('accountant')).items).toEqual([])
    for (const persona of ['parent', 'visitor']) expect((await read(persona)).status, persona).toBe(403)
  })
  it('14 of 8 B\u2019s 17 families have booked with their homeroom teacher; a parent books, once', async () => {
    const claire = SAMPLE.personas.find((p) => p.id === 'teacher')!
    const ethan = SAMPLE.students.find((s) => s.studentNumber === 'ID 2024-0412')!
    const roster = SAMPLE.students.filter((s) => s.classId === ethan.classId).map((s) => s.id)
    const day = async (persona: string) => ptmListSchema.parse(await world(persona)(`/api/academics/ptm?schoolId=${S}&from=${TODAY}`)).items
    const [meeting] = await day('teacher')
    expect([meeting.date, meeting.gradeLevels?.[0]]).toEqual(['2027-02-11', '8'])
    const slots = `/api/academics/ptm/${meeting.ptmId}/slots`
    const times = async (get: ReturnType<typeof world>) => ptmSlotListSchema.parse(await get(`${slots}?schoolId=${S}&teacherUserId=${claire.userId}`)).items
    const own = await times(world('teacher'))
    const booked = (list: { bookedStudentId?: string }[]) => roster.filter((id) => list.some((t) => t.bookedStudentId === id))
    expect([own[0].startTime, own.at(-1)!.endTime, own[0].location]).toEqual(['13:00', '16:00', 'Room 203'])
    expect(booked(own)).toHaveLength(14)
    expect(booked(own)).not.toContain(ethan.id)

    const parent = world('parent')
    const seen = await times(parent)
    expect(seen.filter((t) => t.booked)).toHaveLength(14)
    expect(seen.every((t) => !t.bookedStudentId)).toBe(true)
    const send = (get: ReturnType<typeof world>, slotId: string, step: string, studentId = ethan.id) => get(`${slots}/${slotId}/${step}?schoolId=${S}`, { method: 'POST', body: JSON.stringify({ studentId }) })
    const [first, second] = seen.filter((t) => !t.booked)
    expect(await send(parent, seen.find((t) => t.booked)!.slotId, 'book')).toMatchObject({ status: 409, code: 'PTM_SLOT_TAKEN' })
    expect((await send(parent, first.slotId, 'book', roster.find((id) => id !== ethan.id)!)).status).toBe(403)
    expect(await send(parent, first.slotId, 'book')).toMatchObject({ status: 200, bookedStudentId: ethan.id })
    expect(await send(parent, second.slotId, 'book')).toMatchObject({ status: 409, code: 'PTM_ALREADY_BOOKED' })
    expect(await send(parent, first.slotId, 'cancel')).toMatchObject({ status: 200, booked: false })
    expect((await send(world('teacher'), first.slotId, 'book')).status).toBe(403)
    expect(booked(await times(world('teacher')))).toHaveLength(14)
  })
  it('the admin\u2019s money: this week, this morning and late bills', async () => {
    const get = world('admin')
    const sum = async (from: string) => (await get(`/api/finance/schools/${S}/payments/summary?from=${from}&to=${TODAY}`)).netCollected
    expect([await sum('2027-02-08'), await sum(TODAY)]).toEqual([273200, 38400])
    expect(await get(`/api/finance/schools/${S}/dashboard/summary`)).toMatchObject({ overdue: 143280, invoicesByStatus: { overdue: 24 } })
  })
})

describe('what waits for a decision', () => {
  const inbox = async (persona: string) => approvalInboxResponseSchema.parse(await world(persona)('/api/academics/approvals/inbox'))
  it.each([
    ['admin', { staff_leave: 3, results_publish: 1, student_leave: 5, finance: 0 }, 9],
    ['vice-principal', { staff_leave: 3, results_publish: 1, student_leave: 5, finance: 0 }, 9],
    ['principal', { staff_leave: 3, results_publish: 1, student_leave: 5, finance: 3 }, 12],
    ['accountant', { staff_leave: 0, results_publish: 0, student_leave: 0, finance: 0 }, 0],
  ])('%s', async (persona, counts, total) => {
    const got = await inbox(persona)
    expect(got.counts).toMatchObject(counts)
    expect([got.total, got.items.length]).toEqual([total, total])
  })
  it('a teacher decides only their own students\u2019 leave', async () => {
    const { items } = await inbox('teacher')
    expect(items.map((i) => i.studentLeave?.studentName)).toEqual(['Olivia Gordon', 'Zoe Morris'])
  })
  it.each([
    ['admin', []],
    ['principal', []],
    ['vice-principal', []],
    ['accountant', ['staff_leave', 'results_publish', 'student_leave']],
    ['teacher', ['staff_leave', 'results_publish', 'finance']],
    ['nurse', ['staff_leave', 'results_publish', 'student_leave', 'finance']],
  ])('%s: a kind they never decide is named, not sent as a bare 0', async (persona, never) => {
    const got = await world(persona)('/api/academics/approvals/inbox')
    expect([got.notForCaller, got.switchedOff, got.unavailable]).toEqual([never, ['guardian_form'], []])
    expect(never.map((kind) => got.counts[kind])).toEqual(never.map(() => 0))
  })
  it('the vice principal reads leave and results to decide and no money: nothing of finance is theirs to approve', async () => {
    const { items } = await inbox('vice-principal')
    expect([...new Set(items.map((i) => i.kind))].sort()).toEqual(['results_publish', 'staff_leave', 'student_leave'])
  })
  it('the decisions go to the routes the server has', async () => {
    const { items } = await inbox('principal')
    const routes = [...new Set(items.flatMap((i) => [i.approve, i.reject ?? []].flat()).map((a) => `${a.method} ${a.path.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, ':id').split('?')[0]}`))].sort()
    expect(routes).toEqual([
      'PATCH /academics/exams/:id/status',
      'PATCH /academics/students/:id/leave-requests/:id',
      'PATCH /staff/:id/leave/:id/approve', 'PATCH /staff/:id/leave/:id/reject',
      'POST /finance/schools/:id/agreements/:id/activate', 'POST /finance/schools/:id/agreements/:id/cancel',
      'POST /finance/schools/:id/refunds/:id/approve', 'POST /finance/schools/:id/refunds/:id/reject',
    ])
  })
  it.each(['parent', 'student'])('%s is refused', async (persona) => {
    expect((await world(persona)('/api/academics/approvals/inbox')).status).toBe(403)
  })
  it('the switches the drawn lines need are on, sent only when asked for', async () => {
    expect((await leader('/api/tenants/my/settings?include=switches')).featureSwitches).toMatchObject({ acadStudentLeave: true, acadApprovalsInbox: true })
    expect(await leader('/api/tenants/my/settings')).not.toHaveProperty('featureSwitches')
  })
})

describe('exams', () => {
  const list = async (persona: string, query = '&progress=true') => world(persona)(`/api/academics/exams?schoolId=${S}&academicYearId=${SAMPLE.year.id}${query}`)
  it('the six drawn, with the scores in only when asked for', async () => {
    const { items } = examListResponseSchema.parse(await list('admin'))
    expect(items.map((e) => [e.examName, e.status, e.startDate, e.papersTotal, e.papersMarked])).toEqual([
      ['Winter term exams', 'scheduled', '2027-02-12', 31, 0],
      ['Unit test 2', 'in_progress', '2027-01-28', 54, 47],
      ['Unit test 2', 'closed', '2027-01-28', 22, 22],
      ['Fall term exams', 'published', '2026-11-16', undefined, undefined],
      ['Unit test 1', 'published', '2026-10-01', undefined, undefined],
      ['Finals', 'draft', '2027-06-01', undefined, undefined],
    ])
    expect(items[3]).toMatchObject({ gradeLevels: ['6', '7', '8', '9', '10', '11', '12'], resultCardsPublishedCount: 293, publishedAt: '2026-12-04T22:00:00.000Z' })
    expect((await list('admin', '')).items.every((e: object) => !('papersMarked' in e))).toBe(true)
    expect((await list('admin', '&status=published')).items).toHaveLength(2)
  })
  it('a teacher sees no draft and no school-wide progress; who has no right to exams is refused', async () => {
    const { items } = await list('teacher')
    expect(items.map((e: { status: string }) => e.status)).toEqual(['scheduled', 'in_progress', 'closed', 'published', 'published'])
    expect(items.every((e: object) => !('papersMarked' in e))).toBe(true)
    for (const persona of ['counselor', 'accountant', 'nurse', 'parent', 'student']) expect((await list(persona)).status).toBe(403)
  })
  it('one exam by id; a draft is not found for a teacher', async () => {
    const [draft] = (await list('admin', '&status=draft')).items
    expect(examResponseSchema.parse(await world('admin')(`/api/academics/exams/${draft.examId}?schoolId=${S}`)).examName).toBe('Finals')
    expect((await world('teacher')(`/api/academics/exams/${draft.examId}?schoolId=${S}`)).status).toBe(404)
  })
  it('the large list: 17 exams, each valid', () => {
    const { items } = examListResponseSchema.parse({ items: MANY_EXAMS, hasMore: false })
    const by = (status: string) => items.filter((e) => e.status === status).length
    expect([items.length, by('draft'), by('scheduled'), by('in_progress'), by('closed'), by('published')]).toEqual([17, 5, 2, 2, 3, 5])
    expect(new Set(items.map((e) => e.examId)).size).toBe(17)
  })
})

describe('Search', () => {
  type Rows = { items: Array<{ title: string; subtitle?: string }>; hasMore: boolean }
  const find = async (persona: string, service: string, q: string, limit = 4) => {
    const got = await world(persona)(`/api/${service}schools/${S}/search?q=${encodeURIComponent(q)}&limit=${limit}`)
    return { status: got.status, groups: (got.groups ?? {}) as Record<string, Rows> }
  }
  const titles = (r?: Rows) => r?.items.map((x) => x.title)
  it('"eth" finds the drawn students first, one of the staff and Ethan\u2019s invoice', async () => {
    const { students, contacts, sections } = (await find('admin', 'academics/', 'eth')).groups
    expect(students.items.slice(0, 3).map((x) => [x.title, x.subtitle])).toEqual([['Ethan Carter', 'Grade 8 B'], ['Ethan Sullivan', 'Grade 11 B'], ['Bethany Cooper', 'Grade 8 A']])
    expect(students.items).toHaveLength(4)
    expect((await find('admin', 'academics/', 'eth', 3)).groups.students.hasMore).toBe(true)
    expect([contacts.items, sections.items]).toEqual([[], []])
    expect(titles((await find('admin', '', 'eth')).groups.staff)).toEqual(['Bethany Shaw'])
    expect((await find('admin', 'finance/', 'eth')).groups.invoices.items).toMatchObject([{ title: 'INV-2026-0412', open: { studentId: studentNamed('Ethan Carter').id } }])
  })
  it('rows carry the facts a page writes its second line from', async () => {
    expect((await find('admin', 'academics/', 'eth')).groups.students.items[0]).toMatchObject({ student: { gradeLevel: '8', classSection: 'B', studentNumber: studentNamed('Ethan Carter').studentNumber } })
    expect((await find('admin', 'finance/', 'eth')).groups.invoices.items[0]).toMatchObject({ invoice: { studentName: 'Ethan Carter', billingPeriod: 'January 2027', amountDue: 4500, currency: 'USD', status: 'overdue', isOverdue: true, daysLate: 11 } })
    expect((await find('admin', '', 'eth')).groups.staff.items[0].subtitle).toBe('Kindergarten teacher')
  })
  it('an invoice by its number, a class by its name, a parent by theirs, and nothing for a word nobody has', async () => {
    expect(titles((await find('accountant', 'finance/', 'INV-2026-0388')).groups.invoices)).toEqual(['INV-2026-0388'])
    expect(titles((await find('principal', 'academics/', 'Grade 8 B')).groups.sections)).toContain('Grade 8 B')
    expect((await find('principal', 'academics/', 'Sarah Carter')).groups.contacts.items[0].subtitle).toBe('Guardian of Ethan Carter, Anna Carter')
    for (const service of ['academics/', '', 'finance/']) for (const g of Object.values((await find('admin', service, 'zzzq')).groups)) expect(g).toEqual({ items: [], hasMore: false })
  })
  it('a teacher finds no money and only their own students, and a family is refused', async () => {
    expect((await find('teacher', 'finance/', 'eth')).status).toBe(403)
    expect(titles((await find('teacher', 'academics/', 'eth')).groups.students)).toEqual(['Ethan Carter', 'Bethany Cooper'])
    for (const service of ['academics/', '', 'finance/']) expect((await find('parent', service, 'eth')).status).toBe(403)
  })
})

describe('the events of the day', () => {
  const day = (d: string) => `/api/schools/${S}/calendar-dates/${d}`
  it('Today\u2019s drawn events, with place, who runs it and how many are expected', async () => {
    const { items } = await leader(`${day(TODAY)}/events`)
    const at = (time: string) => items.find((e: { startTime: string }) => e.startTime === time)
    expect(at('11:00')).toMatchObject({ description: 'Library visit, Grade 3', location: 'Library', responsibleStaffIds: [staffNamed('Monica Jenkins').id], expectedHeadcount: 31 })
    expect(at('11:45')).toMatchObject({ description: 'Lunch duty', responsibleStaffIds: [staffNamed('Paul Rivera').id] })
    expect(at('14:45')).toMatchObject({ description: 'Grade 4 back from the science museum', location: 'Gate 2', expectedHeadcount: 32 })
    expect(at('15:30')).toMatchObject({ description: 'Staff meeting', location: 'Staff room', expectedHeadcount: 48 })
    expect(new Set(items.map((e: { eventKey: string }) => e.eventKey)).size).toBe(items.length)
  })
  it('the proposed parts the design draws: the agenda (#2547), parents who haven\u2019t seen the notice (#2479), the return time (#2546), exams to write (#2426)', async () => {
    const { items } = await leader(`${day(TODAY)}/events`)
    const at = (time: string) => items.find((e: { startTime: string }) => e.startTime === time)
    expect(at('15:30').agenda).toBe('exams and cover')
    expect(await leader(`/api/academics/notices/${at('14:45').noticeId}/readers?schoolId=${S}`)).toMatchObject({ audience: 'families', notReadCount: 3 })
    const leave = await leader(`/api/schools/${S}/leave?from=${TODAY}&to=${TODAY}&status=approved`)
    expect(leave.items.find((l: { durationType: string }) => l.durationType === 'half_day_am')).toMatchObject({ staffName: 'Jasmine Garcia', returnTime: '13:00' })
    const attention = await leader(`/api/academics/sections?schoolId=${S}&view=attention`)
    expect(attention.items).toEqual([expect.objectContaining({ kind: 'exam_not_ready', examName: 'Winter term exams', papersNotWritten: 4, papersWithoutWriter: 4 })])
  })
  it('the teacher proctors Grade 10 English in Room 208 when the exams begin, and nobody else is told it (#2534)', async () => {
    const duties = (persona: string, date: string) => world(persona)(`/api/academics/exam-duties/mine?schoolId=${S}&date=${date}`)
    expect((await duties('teacher', '2027-02-12')).items).toEqual([expect.objectContaining({ room: 'Room 208', gradeLevel: '10', subject: 'English', startTime: '10:00', role: 'proctor' })])
    expect((await duties('teacher', TODAY)).items).toEqual([])
    expect((await duties('principal', '2027-02-12')).items).toEqual([])
  })
  it('the calendar holds the week\u2019s events; a family never sees the staff ones', async () => {
    const week = async (persona: string) => {
      const days = calendarDateListResponseSchema.parse(await world(persona)(`/api/schools/${S}/calendar-dates?startDate=2027-02-08&endDate=2027-02-14`)).items as CalendarDateResponseDto[]
      return days.flatMap((d) => d.calendarEvents).filter((e) => e.description)
    }
    expect(await week('principal')).toHaveLength(25)
    const parents = await week('parent')
    expect(parents.map((e) => e.description)).toContain('Parent-teacher meetings, Grades 8 to 12')
    expect(parents.filter((e) => e.audience === 'faculty')).toEqual([])
    expect((await world('parent')(`${day(TODAY)}/events`)).status).toBe(403)
  })
})

describe('money', () => {
  const F = `/api/finance/schools/${S}`
  const office = world('accountant')
  it('24 late invoices of 14 students, $143,280, the oldest 72 days late', async () => {
    const { items } = await office(`${F}/invoices?status=overdue&limit=100`)
    for (const i of items) invoiceResponseSchema.parse(i)
    expect(items).toHaveLength(24)
    expect(items.reduce((n: number, i: Invoice) => n + i.amountDue, 0)).toBe(143280)
    expect(new Set(items.map((i: Invoice) => i.invoiceNumber)).size).toBe(24)
    expect(items[0].dueDate).toBe('2026-11-30')
    const accounts = (await office(`${F}/student-accounts?sort=daysLate&limit=100`)).items.map((a: unknown) => billingAccountResponseSchema.parse(a))
    expect([accounts.length, accounts[0].daysLate, accounts[0].studentName]).toEqual([14, 72, 'Alexandra Kowalski-Brennan'])
  })
  it('Ethan owes $4,500 for January, 11 days late', async () => {
    const [mine] = (await office(`${F}/invoices?status=overdue&studentId=${studentNamed('Ethan Carter').id}`)).items
    expect(await office(`${F}/invoices/${mine.id}`)).toMatchObject({ invoiceNumber: 'INV-2026-0412', amountDue: 4500, dueDate: '2027-01-30' })
  })
  it('this morning\u2019s 14 payments come to $38,400, $6,250 of it cash, Blake Bennett\u2019s the latest', async () => {
    const all = (await office(`${F}/payments?limit=50`)).items
    for (const p of all) paymentResponseSchema.parse(p)
    const items = all.filter((p: Payment) => p.paidAt!.startsWith(TODAY))
    const sum = (rows: Payment[]) => rows.reduce((n, p) => n + p.amount, 0)
    expect([items.length, sum(items), sum(items.filter((p: Payment) => p.gateway === 'cash'))]).toEqual([14, 38400, 6250])
    expect(items.slice(0, 2)).toMatchObject([{ studentName: 'Blake Bennett', amount: 5100, receiptNumber: 'R-1214' }, { studentName: 'Amelia Adams', amount: 7950 }])
    expect(items.every((p: Payment) => Date.parse(p.paidAt!) <= Date.parse(SAMPLE.now.iso))).toBe(true)
  })
  it('is not a teacher\u2019s to read', async () => {
    for (const path of ['invoices?status=overdue', 'payments', 'student-accounts?sort=daysLate']) expect((await world('teacher')(`${F}/${path}`)).status).toBe(403)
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
    ['academics-exams-exam', '/academics/exams/$examId', `/academics/exams/${WINTER_EXAM.examId}`],
    ['shell-search-search--as-principal', '/search', '/home'],
    ['shell-search-search--in-a-list@vice-principal', '/search', '/finance/invoices'],
  ])('%s', (screen, route, opens) => expect(sampleRoute(screen, route)).toBe(opens))
  it('attendance for a period opens on Math in 9 B', async () => {
    const id = sampleRoute('academics-classes-rollcall--period', '$sectionId')
    expect(await leader(`/api/academics/sections/${id}`)).toMatchObject({ sectionName: 'Grade 9 B', courseName: 'Math' })
  })
  it('the leaving screen opens on its own pupil, who is on no roll', async () => {
    const id = sampleRoute('pending-leaving-leave-school', '$studentId')
    expect(await leader(`/api/academics/students/${id}`)).toMatchObject({ fullName: 'Preston Sullivan' })
    expect(SAMPLE.students.some((s) => s.id === id)).toBe(false)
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
