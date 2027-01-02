/**
 * The states the approved screens draw on the US sample school, beyond the school as it is:
 * `<screen id>:<state>` -> the handlers that answer before sampleSchoolHandlers does. What only
 * depends on the time of day (a trip running, a child on board) needs no handler here: the capture's
 * moment decides it (SAMPLE_DAYS in scripts/design-parity/common.ts).
 *
 * Test only: never import this from application code.
 */

import { UNIT_TEST, unitSheets } from '../fixtures/sample-school/exam-sheets'
import { sampleStaffTalks, sampleSupervised, sampleTalks } from '../fixtures/sample-school/messages'
import { delay, http, HttpResponse, type HttpHandler } from 'msw'
import { GRADE_LEVEL_OPTIONS, type SectionAttendanceResponseDto, type SendStaffMessageDto, type StaffMessageSendDto } from '@aibrains/shared-types'
import { SAMPLE, name, relatedId, sampleFamily, staffDto, staffNamed, studentNamed, studentsOf, workspaceSettingsDto, classByKey, userIdOf, academicYearDto, schoolDto, sessionPersona } from '../fixtures/sample-school'
import { addDays, at, attendanceOverview, periodsOn, rosterDto, sectionById, gradingPeriodDto, sectionsSummary, staffAttendanceDay, SECTIONS, lessonSectionDto, courseDto, staffRef, sectionAttendance } from '../fixtures/sample-school/day'
import { calendarBlockDtos, calendarEventDtos, gradingPeriodDtos, schoolCalendarDto } from '../fixtures/sample-school/calendar'
import { MANY_EXAMS, examsFor } from '../fixtures/sample-school/exams'
import { GRADING_POLICY, SCIENCE_SCORES_ALL } from '../fixtures/sample-school/scores'
import { secondRecords, studentListItem, studentsListed } from '../fixtures/sample-school/students'
import { DEVICES_ONE_QUIET, NEW_DEVICE } from '../fixtures/sample-school/devices'
import { SAMPLE_ROUTES, TRANSPORT_RULES, childBus, tripAt } from '../fixtures/sample-school/transport'
import { PHOTO_FORM, TRIP_FORM, sentResponse } from '../fixtures/sample-school/forms'
import { SAMPLE_OCCUPANCY, passesAt, sheetFor } from '../fixtures/sample-school/residence'
import { PAID_RECEIPT, refundedPayment, reopenedBill, voidedAudit, voidedPayment, waitingRefund } from '../fixtures/sample-school/receipts'
import { classroomGradebook } from '../fixtures/sample-school/stream'
import { timetableHandlers, winterPaperHandlers } from './sample-school-timetable'
import { MEETING_DAY, meetingTimes } from '../fixtures/sample-school/meetings'
import { SWITCHES_ON, cashTodayOf, moneyDashboard, paymentsSummaryOf, scoresAsked, switchesOn, configuration } from './sample-school'
import { LESSONS, MONEY_BIG } from '../fixtures/sample-school/drawn'
import { DRAWN_INVOICE, drawnAccount, invoiceDelivery, paidInvoice, paidInvoicePayment, voidedInvoice, EXPECTED_ACCOUNTS, PAYMENTS_TODAY, askedVoid, expectedNotes } from '../fixtures/sample-school/money'
import { coverHandlers, drawnOffer } from './sample-school-cover'
import { ownChildren } from './academics-scenarios'
import { invoicePaper, receiptPaper } from './sample-papers'
import { HOLDS, sampleAbsences, sampleTextQueue } from '../fixtures/sample-school/absence-notes'
import { DRAFT_FORM, draftForm } from '../fixtures/sample-school/form-draft'
import { formsList } from '../fixtures/sample-school/forms-list'
import { answersBack, familiesWithGuardians, schoolSurveyForm, schoolSurveyResponses, schoolSurveyRoster, schoolSurveySections, surveyForm, surveyResponses, tripForm, tripResponses } from '../fixtures/sample-school/form-answers'

const T = '/api/academics/transport'
const TODAY = SAMPLE.now.date
const held = async () => {
  await delay('infinite')
  return HttpResponse.json({})
}
const noNetwork = () => HttpResponse.error()

const INVOICE = 'finance-billing-invoice'
const invoiceAs = (answer: typeof paidInvoice) => http.get('/api/finance/schools/:schoolId/invoices/:invoiceId', ({ params }) => (params.invoiceId === DRAWN_INVOICE.id ? HttpResponse.json(answer()) : undefined))
/** The family's account once that bill is paid or voided: nothing owing. */
const settledAccount = http.get('/api/finance/schools/:schoolId/student-accounts', ({ request }) => (new URL(request.url).searchParams.get('studentId') === DRAWN_INVOICE.studentId ? HttpResponse.json({ items: [{ ...drawnAccount(), balance: 0, overdueAmount: 0, openInvoiceCount: 0, oldestDueDate: undefined, daysLate: 0 }], hasMore: false }) : undefined))
const RECEIPT = 'finance-payments-receipt'
/** Amelia's payment in another state; any other payment falls through to the school. */
const paymentAs = (answer: typeof refundedPayment) => http.get('/api/finance/payments/:paymentId', ({ params }) => (params.paymentId === PAID_RECEIPT.payment.id ? HttpResponse.json(answer()) : undefined))
const voidedTrail = http.get('/api/finance/schools/:schoolId/audit', ({ request }) => (new URL(request.url).searchParams.get('entityId') === PAID_RECEIPT.payment.id ? HttpResponse.json({ items: [voidedAudit()], hasMore: false }) : undefined))
const billOpenAgain = http.get('/api/finance/schools/:schoolId/invoices/:invoiceId', ({ params }) => (params.invoiceId === PAID_RECEIPT.invoice.id ? HttpResponse.json(reopenedBill()) : undefined))
/** The receipt's message was sent and bounced. */
const bounced = http.get('/api/finance/schools/:schoolId/billing-messages', () =>
  HttpResponse.json({ items: [{ kind: 'receipt', id: PAID_RECEIPT.payment.id, state: 'failed', deliveryKnown: true, messages: [] }] }),
)

function heldSecondRead() {
  let reads = 0
  return [
    http.get('/api/finance/payments/:paymentId/receipt', () => {
      reads = 0
      return undefined
    }),
    http.get('/api/finance/payments/:paymentId', async () => (++reads > 1 ? held() : undefined)),
  ]
}

const PAYMENTS = 'finance-payments-payments'
const F = '/api/finance/schools/:schoolId'
type PeriodSummary = (from: string, to: string) => ReturnType<typeof paymentsSummaryOf>
/** A school's payments: its totals by period, and today's money by method. */
const counter = (summary: PeriodSummary, cashToday: ReturnType<typeof cashTodayOf>) => [
  http.get(`${F}/payments/summary`, ({ request }) => {
    const q = new URL(request.url).searchParams
    return HttpResponse.json(summary(q.get('from') ?? TODAY, q.get('to') ?? TODAY))
  }),
  http.get(`${F}/dashboard/summary`, () => HttpResponse.json(moneyDashboard(cashToday))),
]
const noPayments = [
  ...counter((from, to) => paymentsSummaryOf(from, to, { total: 0, payments: 0 }), cashTodayOf(0, 0, {})),
  http.get(`${F}/payments`, () => HttpResponse.json({ items: [], hasMore: false })),
  http.get(`${F}/refunds`, () => HttpResponse.json({ items: [], hasMore: false })),
  http.get(`${F}/approvals`, () => HttpResponse.json({ items: [], truncated: false })),
  http.get(`${F}/student-accounts`, ({ request }) => (new URL(request.url).searchParams.get('sort') ? undefined : HttpResponse.json({ items: EXPECTED_ACCOUNTS, hasMore: false }))),
  http.get(`${F}/collection-notes`, ({ request }) => HttpResponse.json({ items: expectedNotes(new URL(request.url).searchParams.get('studentId')), hasMore: false })),
]
/** Today's page of payments answers; the ones before it don't. The payments taken back are asked for by status, and answer. */
const earlierPaymentsFail = http.get(`${F}/payments`, ({ request }) => {
  const q = new URL(request.url).searchParams
  if (q.get('status')) return undefined
  return q.get('cursor') ? HttpResponse.json({ message: 'Payments could not be read' }, { status: 500 }) : HttpResponse.json({ items: PAYMENTS_TODAY, hasMore: true, lastEvaluatedKey: 'earlier' })
})
/** The drawn refund, then more that wait, each on one of this morning's payments: only their number is drawn. */
const bigWaiting = Array.from({ length: MONEY_BIG.waiting }, (_, i) => {
  const first = waitingRefund()
  const p = PAYMENTS_TODAY[i]
  return i === 0 ? first : { ...first, id: relatedId(p.id, 'c3000000'), paymentId: p.id, invoiceId: p.invoiceId, studentId: p.studentId, amount: p.amount, reason: 'Paid twice' }
})
const bigCounter = [
  ...counter(
    (from, to) => (from === to ? paymentsSummaryOf(from, to, MONEY_BIG.today) : paymentsSummaryOf(from, to, MONEY_BIG.month, MONEY_BIG.voided, MONEY_BIG.refunded)),
    cashTodayOf(MONEY_BIG.today.total, MONEY_BIG.today.payments, MONEY_BIG.today.byMethod),
  ),
  http.get(`${F}/refunds`, ({ request }) => (new URL(request.url).searchParams.get('status') === 'pending_approval' ? HttpResponse.json({ items: bigWaiting, hasMore: false }) : undefined)),
]

const DRIVER = 'people-transport-driver-trip'
const PARENT = 'people-transport-parent-bus'
const COLLECT = 'people-transport-someone-else'
const EXAMS = 'academics-exams-list'
const OVERVIEW = 'academics-overview-overview'
const TODAY_PAGE = 'shell-today-today'
const STUDENT_TODAY = 'shell-today-student'
const A = '/api/academics'
const SCORES = 'academics-classes-marks'
const COVER = 'academics-timetable-cover'
const examPapers = (answer: Parameters<typeof http.get>[1]) => http.get(`${A}/exams/:examId/courses`, answer)
const coverFails = (status = 500) => HttpResponse.json({ message: 'The cover could not be saved' }, { status })
const STUDENTS = 'academics-students-list'
const students = (answer: Parameters<typeof http.get>[1]) => http.get('/api/academics/students', answer)
/**
 * The admin's list as it was saved before the connection went: the first read answers with every
 * student and says there is more, and the read of the rest finds no network.
 */
const checkSheets = (answer: Parameters<typeof http.get>[1]) => http.get('/api/academics/exams/:examId/score-sheets', answer)
const savedThenOffline = students(({ request }) => {
  const url = new URL(request.url)
  if (url.searchParams.get('cursor')) return HttpResponse.error()
  const include = new Set((url.searchParams.get('include') ?? '').split(',').filter(Boolean))
  const rows = [...studentsListed('leader').map((s) => studentListItem(s, 'leader', include)), ...secondRecords(include)]
  return HttpResponse.json({ items: rows, hasMore: true, lastEvaluatedKey: String(rows.length), total: rows.length })
})
/** The design's "big": 2,412 students, the school's own read over again under new names. */
export const BIG_SCHOOL = 2412
const bigSchool = students(({ request }) => {
  const include = new Set((new URL(request.url).searchParams.get('include') ?? '').split(',').filter(Boolean))
  const own = studentsListed('leader').map((s) => studentListItem(s, 'leader', include))
  const rows = Array.from({ length: BIG_SCHOOL }, (_, i) => {
    const copy = Math.floor(i / own.length)
    const row = own[i % own.length]
    if (!copy) return row
    // Another student's last name, so no two copies stand side by side in the list as one person.
    const { lastName } = own[(i + copy * 37) % own.length]
    return { ...row, studentId: relatedId(row.studentId, `b${String(copy).padStart(7, '0')}`), lastName, fullName: `${row.firstName} ${lastName}` }
  })
  return HttpResponse.json({ items: rows, hasMore: false, total: rows.length })
})
/** Today before the first roll is saved: no class is marked and nobody is down as absent. */
const NONE_MARKED = [
  http.get(`${A}/attendance/overview`, () => {
    const overview = attendanceOverview(TODAY)
    return HttpResponse.json({
      ...overview,
      todaySummary: { ...overview.todaySummary, totalRecorded: 0, present: 0, absent: 0, excused: 0, late: 0 },
      sectionCompletion: { ...overview.sectionCompletion, sections: overview.sectionCompletion.sections?.map((s) => ({ ...s, recordedCount: 0 })) },
    })
  }),
  http.get(`${A}/sections/summary`, () => {
    const summary = sectionsSummary()
    return HttpResponse.json({ ...summary, items: summary.items.map((s) => ({ ...s, attendance: { ...s.attendance, state: 'not_started' } })) })
  }),
  http.get(`${A}/attendance`, () => HttpResponse.json({ items: [], hasMore: false })),
]
/** A teacher who isn't on the timetable yet. */
const NO_CLASSES = [
  http.get(`${A}/sections`, ({ request }) => {
    const q = new URL(request.url).searchParams
    if (q.get('view') !== 'timetable') return HttpResponse.json({ items: [], hasMore: false, total: 0 })
    return HttpResponse.json({ date: TODAY, schoolId: SAMPLE.school.id, isSchoolDay: true, bell: { bellScheduleId: null, name: null, dayType: null, source: 'class_periods' }, periods: [] })
  }),
  http.get(`${A}/sections/summary`, () => HttpResponse.json({ ...sectionsSummary('-') })),
  // What the whole staff has next: the two things the drawing lists.
  http.get('/api/schools/:schoolId/calendar-events', ({ params, request }) => {
    const q = new URL(request.url).searchParams
    const [from, to] = [String(q.get('from')), String(q.get('to'))]
    const items = calendarEventDtos(from, to).filter((e) => e.description !== 'Exams due from teachers' && e.description !== 'Proctors’ briefing')
    return HttpResponse.json({ schoolId: params.schoolId, from, to, items })
  }),
]
/**
 * The school's day as the server lists it: only lessons that meet. The shared day fills a free
 * period with a class that has no lesson and no teacher, which reads as a class without one.
 */
const LESSONS_ONLY = http.get(`${A}/sections`, ({ request }) => {
  const q = new URL(request.url).searchParams
  if (q.get('view') !== 'timetable' || q.get('from') || q.get('teacher')) return undefined
  const periods = periodsOn(TODAY).filter((p) => p.order < 4 || p.courseName || p.staff.length)
  return HttpResponse.json({ date: TODAY, schoolId: SAMPLE.school.id, isSchoolDay: true, bell: { bellScheduleId: null, name: null, dayType: null, source: 'class_periods' }, periods })
})
const PRINCIPAL_TEACHES = [{ order: 3, section: 'Grade 12 A', course: 'Government' }, { order: 7, section: 'Grade 11 A', course: 'Civics' }]
/** A principal who also teaches two periods, as drawn: Government in Period 3 and Civics after lunch. */
const TEACHES = [
  http.get(`${A}/sections`, ({ request }) => {
    const q = new URL(request.url).searchParams
    if (q.get('view') !== 'timetable' || q.get('from') || q.get('teacher')) return undefined
    const { staffId, firstName, lastName } = sessionPersona('principal').persona
    // The same lessons as the ordinary day: a free period filled with a teacherless class is not one.
    const periods = periodsOn(TODAY).filter((p) => p.order < 4 || p.courseName || p.staff.length).map((p) => {
      const taught = PRINCIPAL_TEACHES.find((t) => t.order === p.order && t.section === p.sectionName)
      return taught && staffId ? { ...p, sectionId: `taught-${p.sectionId}`, courseName: taught.course, staff: [staffRef(staffNamed(`${firstName} ${lastName}`))] } : p
    })
    return HttpResponse.json({ date: TODAY, schoolId: SAMPLE.school.id, isSchoolDay: true, bell: { bellScheduleId: null, name: null, dayType: null, source: 'class_periods' }, periods })
  }),
  // Their two classes are their own, and not yet marked.
  http.get(`${A}/sections/summary`, () => {
    const summary = sectionsSummary()
    const own = summary.items
      .flatMap((s) => {
        const taught = PRINCIPAL_TEACHES.find((t) => t.section === s.sectionName)
        const period = taught && periodsOn(TODAY).find((p) => p.order === taught.order && p.sectionName === taught.section)
        return period ? [{ ...s, sectionId: `taught-${period.sectionId}`, attendance: { ...s.attendance, state: 'not_started' as const } }] : []
      })
    return HttpResponse.json({ ...summary, items: [...summary.items, ...own] })
  }),
]
const LEAVE_SCHOOL = 'pending-leaving-leave-school'
const withdraw = (answer: Parameters<typeof http.post>[1]) => http.post('/api/academics/schools/:schoolId/years/:yearId/students/:studentId/withdraw', answer)
const ROLL = 'academics-classes-rollcall'
const CLASSES = 'academics-classes-list'
const scores = (answer: Parameters<typeof http.get>[1]) => http.get('/api/academics/exams/:examId/scores', answer)
const exams = (answer: Parameters<typeof http.get>[1]) => http.get('/api/academics/exams', answer)

const failed = (what: string) => () => HttpResponse.json({ message: `${what} could not be read` }, { status: 500 })
const forbidden = () => HttpResponse.json({ code: 'FORBIDDEN', message: 'Permission denied' }, { status: 403 })
const paperCheck = (answer: Parameters<typeof http.get>[1]) => http.get('/api/tenants/verify/:token', answer)
const checkedPaper = (status: 'valid' | 'revoked' | 'expired') => ({ status, schoolName: SAMPLE.school.name, documentType: 'transfer_certificate', paperNumber: 'TC-2026-0042', holderName: 'Aidan S.' })

/** One class's students and its marks. The class itself is still served in every state: each draws its name. */
const roster = (answer: Parameters<typeof http.get>[1]) => http.get('/api/academics/sections/:sectionId/students', answer)
const marks = (answer: Parameters<typeof http.get>[1]) => http.get('/api/academics/section-attendance', answer)
const saveMarks = (answer: Parameters<typeof http.post>[1]) => http.post('/api/academics/section-attendance/bulk', answer)
/** Nothing saved yet: the moments between the first tap and the 9:41 AM save. */
const unmarked = marks(() => HttpResponse.json({ items: [], hasMore: false }))
const YESTERDAY = addDays(TODAY, -1)
/** Yesterday's marks for 8 B: everyone was in but Naomi Thompson. Today's are the school's own. */
const yesterday = marks(({ request }) => {
  const q = new URL(request.url).searchParams
  const s = sectionById(q.get('sectionId'))
  if (!s || q.get('date') !== YESTERDAY) return undefined
  const saved = at(YESTERDAY, '09:41')
  const items = studentsOf(s.class).map((x): SectionAttendanceResponseDto => ({
    sectionAttendanceId: relatedId(x.id, 'a9000000'), studentId: x.id, studentName: name(x), schoolId: SAMPLE.school.id, sectionId: s.dto.sectionId, academicYearId: SAMPLE.year.id, date: YESTERDAY,
    status: name(x) === 'Naomi Thompson' ? 'absent' : 'present', parentNotified: false, createdAt: saved, updatedAt: saved, version: 1,
  }))
  return HttpResponse.json({ items, hasMore: false })
})

/** The nurse's one line for the first student of Grade 8 B, as the design words it. */
const nursesLine = http.get('/api/academics/schools/:schoolId/health-alerts', () => {
  const student = studentNamed('Ethan Carter')
  return HttpResponse.json({ items: [{ studentId: student.id, studentName: name(student), alert: "Asthma · inhaler in the nurse's room", source: 'nurse' }] })
})

type Mark = Partial<Pick<SectionAttendanceResponseDto, 'status' | 'excuseReason' | 'checkInTime'>>
/** A class's saved marks for one day: everyone in but the students named. */
const savedDay = (day: string, others: Readonly<Record<string, Mark>>, savedAt: string, by?: string) =>
  marks(({ request }) => {
    const q = new URL(request.url).searchParams
    const s = sectionById(q.get('sectionId'))
    if (!s || q.get('date') !== day) return undefined
    const saved = at(day, savedAt)
    const items = studentsOf(s.class).map((x): SectionAttendanceResponseDto => ({
      sectionAttendanceId: relatedId(x.id, 'a9000000'), studentId: x.id, studentName: name(x), schoolId: SAMPLE.school.id, sectionId: s.dto.sectionId, academicYearId: SAMPLE.year.id, date: day,
      status: 'present', parentNotified: false, createdAt: saved, updatedAt: saved, updatedBy: by, version: 1, ...others[name(x)],
    }))
    return HttpResponse.json({ items, hasMore: false })
  })
/** February 9 as the design draws it: Damian Russell late, Naomi Thompson out sick, saved by the class's teacher. */
const dayBefore = () => savedDay(YESTERDAY, { 'Damian Russell': { status: 'late', checkInTime: '09:41' }, 'Naomi Thompson': { status: 'excused', excuseReason: 'sick' } }, '09:44', staffDto(staffNamed('Claire Greene')).userId)
/** A classroom closed on November 24: its days are read, never changed. */
const closedClass = http.get('/api/academics/sections/:sectionId', ({ params }) => {
  const s = sectionById(params.sectionId)
  return s && HttpResponse.json({ ...s.dto, sectionName: 'Grade 8 study skills', status: 'closed', endDate: '2026-11-24' })
})
const closedDay = savedDay('2026-11-10', { 'Rafael Barnes': { status: 'excused', excuseReason: 'appointment' } }, '09:40')

/** February 8, nothing saved until the roll is: then it reads back what was sent. */
const savesBlankDay = (): HttpHandler[] => {
  let sent: SectionAttendanceResponseDto[] | null = null
  const day = addDays(TODAY, -2)
  return [
    marks(({ request }) => (sent && new URL(request.url).searchParams.get('date') === day ? HttpResponse.json({ items: sent, hasMore: false }) : undefined)),
    saveMarks(async ({ request }) => {
      const body = (await request.json()) as { sectionId: string; records: { studentId: string; status: SectionAttendanceResponseDto['status'] }[] }
      const s = sectionById(body.sectionId)
      if (!s) return undefined
      const saved = at(TODAY, '10:48')
      sent = body.records.map((r): SectionAttendanceResponseDto => ({
        sectionAttendanceId: relatedId(r.studentId, 'a9000000'), studentId: r.studentId, studentName: '', schoolId: SAMPLE.school.id, sectionId: body.sectionId, academicYearId: SAMPLE.year.id, date: day,
        status: r.status, parentNotified: false, createdAt: saved, updatedAt: saved, version: 1,
      }))
      return HttpResponse.json({ recorded: sent.length, failed: 0, errors: [] })
    }),
  ]
}

const classes = (answer: Parameters<typeof http.get>[1]) => http.get('/api/academics/sections', answer)
/** Every read the Classes page opens with, refused. */
const noClasses = ['/api/academics/sections', '/api/academics/sections/summary', '/api/academics/sections/grade-mismatches', '/api/academics/courses', '/api/academics/attendance/overview'].map((path) => http.get(path, forbidden))
/** The subject classrooms the frame draws with no classwork yet this term; every other classroom has some. */
const NO_CLASSWORK = [['Kindergarten', 'Art'], ['Grade 1', 'Music'], ['Grade 11 B', 'Spanish'], ['Grade 11 B', 'History']] as const
function quietRooms() {
  const rooms = sectionsSummary().items
  return NO_CLASSWORK.map(([className, subject], i) => {
    const home = sectionById(rooms.find((r) => r.sectionName === className)!.sectionId)!.dto
    return { ...home, sectionId: relatedId(home.sectionId, `ab00000${i}`), courseName: subject, keepsDailyRegister: false }
  })
}
const noClasswork = [
  http.get('/api/academics/sections', ({ request }) => {
    if (new URL(request.url).searchParams.has('view')) return undefined
    const items = [...sectionsSummary().items.map((c) => sectionById(c.sectionId)!.dto), ...quietRooms()]
    return HttpResponse.json({ items, hasMore: false, total: items.length })
  }),
  http.get('/api/academics/sections/summary', () => {
    const day = sectionsSummary()
    const work = (hasAnyThisTerm: boolean) => ({ byStatus: null, byType: null, topicsCount: null, lastPublishedAt: null, hasAnyThisTerm })
    const quiet = quietRooms().map((r) => ({ ...day.items.find((c) => c.sectionName === r.sectionName)!, sectionId: r.sectionId, courseName: r.courseName, classwork: work(false) }))
    return HttpResponse.json({ ...day, items: [...day.items.map((c) => ({ ...c, classwork: work(true) })), ...quiet] })
  }),
]

/** Remind, both ways the server takes it: a staff message to a class's teachers, and the attendance reminder of its next release (edforge PR 2460). */
const reminders = [
  http.post('/api/messages/staff', async ({ request }) => {
    const asked = (await request.json()) as SendStaffMessageDto
    const recipients = asked.sectionIds.flatMap((sectionId): StaffMessageSendDto['recipients'] => {
      const staffId = sectionById(sectionId)?.dto.primaryTeacherId
      return staffId ? [{ staffId, sections: [{ sectionId, classroomPosition: 'TeacherOfRecord' }], channel: 'in_app', status: 'delivered' }] : []
    })
    const reached = new Set(recipients.flatMap((r) => r.sections.map((x) => x.sectionId)))
    const sent: StaffMessageSendDto = {
      sendId: relatedId(asked.sectionIds[0], 'aa000000'), schoolId: asked.schoolId, subject: asked.subject, body: asked.body, sectionIds: asked.sectionIds, sectionsWithoutStaff: asked.sectionIds.filter((id) => !reached.has(id)),
      channels: ['in_app'], recipients, counts: { delivered: recipients.length, suppressed: 0, notSent: 0 }, dryRun: false, sentAt: SAMPLE.now.iso,
    }
    return HttpResponse.json(sent, { status: 201 })
  }),
  http.post('/api/academics/approvals/nudges', async ({ request }) => {
    const { sectionIds, date } = (await request.json()) as { sectionIds: string[]; date: string }
    return HttpResponse.json({ results: sectionIds.map((sectionId) => ({ sectionId, status: 'queued', date, teacherId: sectionById(sectionId)?.dto.primaryTeacherId })) })
  }),
]

/** The parent screens draw Ethan alone; only `two-children` shows both of Sarah Carter's children. */
const onlyEthan = http.get('/api/academics/students', () => HttpResponse.json({ items: [studentListItem(studentNamed('Ethan Carter'), 'office', new Set())], hasMore: false, total: 1 }))
const bus = (answer: Parameters<typeof http.get>[1]) => http.get(`${T}/students/:studentId/bus`, answer)

const collectors = (answer: Parameters<typeof http.get>[1]) => http.get('/api/academics/students/:studentId/collectors', answer)

/** The moment and the last place the lost-signal states draw. */
export const SIGNAL_LOST = { driver: { now: at(TODAY, '08:20'), last: at(TODAY, '08:03') }, parent: { now: at(TODAY, '08:10'), last: at(TODAY, '08:03') } } as const

/** A quiet morning: every class took attendance, no leave is waiting, every exam paper is written. */
const QUIET_MORNING: readonly HttpHandler[] = [
  // An accountant with nothing late, nothing waiting and every receipt sent.
  http.get('/api/finance/schools/:schoolId/dashboard/summary', () => HttpResponse.json({ invoicesByStatus: { overdue: 0 }, overdue: 0, truncated: false })),
  http.get('/api/finance/schools/:schoolId/refunds', () => HttpResponse.json({ items: [], hasMore: false })),
  http.get('/api/finance/schools/:schoolId/billing-messages', () => HttpResponse.json({ items: [] })),
  // A parent with nothing to pay.
  http.get('/api/finance/schools/:schoolId/invoices', ({ request }) => (new URL(request.url).searchParams.has('studentId') ? HttpResponse.json({ items: [], hasMore: false }) : undefined)),
  http.get(`${A}/sections/summary`, () => {
    const day = sectionsSummary()
    // A class that meets only later today hasn't taken its attendance yet.
    const periods = periodsOn(TODAY)
    const begun = new Set(periods.filter((p) => p.startTime <= '10:48').map((p) => p.sectionId))
    const later = new Set(periods.map((p) => p.sectionId).filter((id) => !begun.has(id)))
    return HttpResponse.json({ ...day, items: day.items.map((c) => (later.has(c.sectionId) ? c : { ...c, attendance: { recordedCount: c.studentCount, byStatus: { present: c.studentCount }, state: 'complete' as const } })) })
  }),
  http.get(`${A}/attendance/overview`, () => {
    const o = attendanceOverview()
    const sections = o.sectionCompletion.sections.map((x) => ({ ...x, recordedCount: x.studentCount }))
    const recorded = sections.filter((x) => x.keepsDailyRegister).reduce((n, x) => n + x.studentCount, 0)
    return HttpResponse.json({ ...o, todaySummary: { ...o.todaySummary, totalRecorded: recorded, present: recorded - o.todaySummary.absent }, sectionCompletion: { ...o.sectionCompletion, sections } })
  }),
  http.get('/api/schools/:schoolId/leave', ({ request }) => (new URL(request.url).searchParams.get('status') === 'pending' ? HttpResponse.json({ items: [], truncated: false }) : undefined)),
  http.get(`${A}/sections`, ({ request }) => (new URL(request.url).searchParams.get('view') === 'attention' ? HttpResponse.json({ schoolId: SAMPLE.school.id, academicYearId: SAMPLE.year.id, checkedDates: [TODAY], unchecked: [], items: [] }) : undefined)),
  http.get(`${A}/transport/aide-gaps`, () => HttpResponse.json({ items: [] })),
  // Every class has its teacher and no cover is worth a line: the frame still lists who is away.
  http.get(`${A}/sections`, ({ request }) => {
    const q = new URL(request.url).searchParams
    // Only the whole school's day: one teacher's or one class's is left as it is.
    if (q.get('view') !== 'timetable' || ['from', 'teacher', 'staffId', 'studentId', 'sectionId'].some((k) => q.get(k))) return
    const periods = periodsOn(TODAY).map((p) => ({ ...p, cover: { substituteStaffId: p.cover?.substituteStaffId ?? p.staff[0]?.staffId ?? '' }, coverNeeded: false }))
    return HttpResponse.json({ date: TODAY, schoolId: SAMPLE.school.id, isSchoolDay: true, bell: { bellScheduleId: null, name: null, dayType: null, source: 'class_periods' }, periods })
  }),
]

const STAFF_ROLL = 'people-attendance-staff-attendance-day'
const staffDay = (answer: Parameters<typeof http.get>[1]) => http.get('/api/schools/:schoolId/staff-attendance', answer)
const rollRead = (entries: ReturnType<typeof staffAttendanceDay>['entries'], markedAt = at(TODAY, '09:20')) =>
  staffDay(() => HttpResponse.json({ enabled: true, days: entries.length ? [{ ...staffAttendanceDay(), entries, markedAt }] : [] }))
const staffId = (full: string) => SAMPLE.staff.find((p) => name(p) === full)!.id
/** The roll before its save: one person marked in late and one kept absent, nobody else marked yet. */
const rollUnsaved = () => rollRead([{ staffId: staffId('Dominic Cooper'), status: 'late', checkIn: '09:20' }, { staffId: staffId('Paige Lawson'), status: 'absent' }])
/** The roll saved at 9:42: everyone marked, the three away on leave. */
function rollSaved() {
  const away = new Set(SAMPLE.staffAway.map((a) => a.staffId))
  const late = staffId('Dominic Cooper')
  return rollRead(
    SAMPLE.staff.map((p) => (away.has(p.id) ? { staffId: p.id, status: 'on_leave' as const } : p.id === late ? { staffId: p.id, status: 'late' as const, checkIn: '09:20' } : { staffId: p.id, status: 'present' as const })),
    at(TODAY, '09:42'),
  )
}

const STAFF_MONTH = 'people-attendance-attendance-month'
/** January as the design draws it: one often late, two absent once, the rest in or on leave. */
const JANUARY_MARKS: Record<string, Partial<Record<number, 'late' | 'absent' | 'on_leave'>>> = {
  'Dominic Cooper': { 5: 'late', 12: 'late', 19: 'late', 26: 'late' },
  'Nathan Lawson': { 13: 'absent', 20: 'late' },
  'Gary Patterson': { 22: 'absent' },
  'Ryan Doyle': { 27: 'on_leave', 28: 'on_leave', 29: 'on_leave' },
  'Richard Brennan': { 13: 'on_leave', 14: 'on_leave', 15: 'on_leave' },
  'Allison Porter': { 7: 'on_leave' },
  'Paige Young': { 7: 'on_leave', 8: 'on_leave' },
}
function january() {
  const open = Array.from({ length: 31 }, (_, i) => i + 1).filter((d) => ![0, 6].includes(new Date(Date.UTC(2027, 0, d)).getUTCDay()) && d !== 1 && d !== 18)
  const marks = new Map(Object.entries(JANUARY_MARKS).map(([who, m]) => [staffId(who), m]))
  return open.map((d) => ({
    ...staffAttendanceDay(),
    date: `2027-01-${String(d).padStart(2, '0')}`,
    entries: SAMPLE.staff.map((p) => ({ staffId: p.id, status: marks.get(p.id)?.[d] ?? ('present' as const) })),
  }))
}
const monthRead = (days: () => unknown[]) => staffDay(() => HttpResponse.json({ enabled: true, days: days() }))

const GATE = 'pending-devices-punches'
const gateRead = (answer: Parameters<typeof http.get>[1]) => http.get('/api/academics/devices/punches', answer)

const DEVICE_PAGE = 'pending-devices-devices'
const devicesPath = '/api/academics/devices'
const deviceList = (answer: Parameters<typeof http.get>[1]) => http.get(devicesPath, answer)
const newDevice = http.post(devicesPath, () => HttpResponse.json(NEW_DEVICE))

const STAFF = 'people-staff-staff'
/** Everyone in: the day marks all 48 present and nobody has leave today. */
function staffAllIn(): HttpHandler[] {
  const day = staffAttendanceDay()
  return [
    http.get('/api/schools/:schoolId/staff-attendance', () => HttpResponse.json({ enabled: true, days: [{ ...day, entries: SAMPLE.staff.map((p) => ({ staffId: p.id, status: 'present', checkIn: '08:30' })) }] })),
    http.get('/api/schools/:schoolId/leave', () => HttpResponse.json({ items: [], truncated: false })),
    http.get('/api/staff/:staffId/leave', () => HttpResponse.json({ items: [], hasMore: false })),
  ]
}
const staffList = (answer: Parameters<typeof http.get>[1]) => http.get('/api/staff', answer)

const FORM = 'pending-forms-answer'
const FORMS = '/api/academics/forms'
/** The school sends forms here; its other screens are drawn with them off. */
const formsOn = http.get('/api/tenants/my/settings', () => HttpResponse.json({ regional: workspaceSettingsDto().regional, featureSwitches: { ...SWITCHES_ON, acadGuardianForms: true } }))
const unsent = http.get(`${FORMS}/:formId/responses/:studentId`, () => HttpResponse.json({ code: 'NOT_FOUND', message: 'No response yet' }, { status: 404 }))
const sent = http.get(`${FORMS}/:formId/responses/:studentId`, ({ params }) => HttpResponse.json(sentResponse(String(params.formId), String(params.studentId))))
/** One form as the family gets it; `answered` names the children already sent for. */
const formRead = (form: typeof TRIP_FORM, { closed = false, answered = [] as string[] } = {}) =>
  http.get(`${FORMS}/:formId`, () => HttpResponse.json({ ...form, status: closed ? 'closed' : form.status, children: form.children?.map((c) => ({ ...c, ...(answered.includes(c.studentId) && { submittedAt: sentResponse(form.formId, c.studentId).submittedAt }) })) }))
const ethanId = studentNamed('Ethan Carter').id
const fresh = [formsOn, formRead(TRIP_FORM), unsent]
const answered = [formsOn, formRead(TRIP_FORM, { answered: [ethanId] }), sent]

/** Add a section's drawing copies 7 B's eight subjects and finds every room in use; the school's own data names neither. */
const SEVEN_B = ['English', 'Spanish', 'Math', 'Science', 'History', 'Computing', 'Health', 'Art'].map((subject, i) => ({
  ...lessonSectionDto({ classKey: '7B', subject, area: 'other', teacher: 'Stuart Bennett', meets: [] }),
  sectionId: relatedId(classByKey('7B').id, `ab${String(i).padStart(6, '0')}`),
}))
const ADD_SECTION = [
  http.get(`${A}/sections`, ({ request }) => {
    if (new URL(request.url).searchParams.get('view')) return undefined
    const items = [...SECTIONS.map((x) => x.dto), ...SEVEN_B]
    return HttpResponse.json({ items, hasMore: false, total: items.length })
  }),
  http.get('/api/schools/:schoolId/locations', () => {
    const rooms = [...new Set(SAMPLE.classes.map((c) => c.room).filter(Boolean))]
    return HttpResponse.json({ items: rooms.map((room, i) => ({ locationId: relatedId(SAMPLE.school.id, `10c${String(i).padStart(5, '0')}`), schoolId: SAMPLE.school.id, roomNumber: room, isActive: true })), hasMore: false })
  }),
]
// The drawn Rooms page: 26 classrooms by floor, a lab and four shared rooms.
const SETUP_ROOMS = [
  ...SAMPLE.classes.map((c) => c.room).filter((r) => r.startsWith('Room ')).map((r) => ({ roomNumber: r.slice(5), locationType: 'classroom', floorNumber: Number(r[5]) })),
  ...['Sunflower', 'Rainbow', 'Butterfly'].map((roomNumber) => ({ roomNumber, locationType: 'classroom', buildingName: 'Early years' })),
  { roomNumber: 'Science lab', locationType: 'lab' },
  { roomNumber: 'Library', locationType: 'library' },
  { roomNumber: 'Auditorium', locationType: 'auditorium' },
  { roomNumber: 'Health room', locationType: 'other' },
  { roomNumber: 'Staff room', locationType: 'office' },
].map((room, i) => ({ locationId: relatedId(SAMPLE.school.id, `10d${String(i).padStart(5, '0')}`), schoolId: SAMPLE.school.id, capacity: 20, isActive: true, version: 1, ...room }))
const ROOMS_PAGE = [http.get('/api/schools/:schoolId/locations', () => HttpResponse.json({ items: SETUP_ROOMS, hasMore: false }))]
const NEW = 'shell-today-new-school'
const none = () => HttpResponse.json({ items: [], hasMore: false })
/** A school before its first day with nobody enrolled: no timetable and no fees yet. */
const NOT_OPEN: HttpHandler[] = [
  http.get(`${A}/schools/:schoolId/years/:yearId/enrollments/summary`, () => HttpResponse.json({ totalEnrolled: 0, byGradeLevel: {}, byStatus: { active: 0, withdrawn: 0 } })),
  http.get('/api/finance/schools/:schoolId/fee-structures', none),
  http.get(`${A}/sections`, ({ request }) => {
    const q = new URL(request.url).searchParams
    if (q.get('view') !== 'timetable') return
    return HttpResponse.json({ date: q.get('date'), schoolId: SAMPLE.school.id, isSchoolDay: true, bell: { bellScheduleId: null, name: null, dayType: null, source: 'class_periods' }, periods: [] })
  }),
]
const MESSAGES = 'pending-messages-segments'
const inbox = (answer: Parameters<typeof http.get>[1]) => ['/api/messages/system/inbox', '/api/messages/conversations'].map((path) => http.get(path, answer))
/** The attendance read of the Academics overview, answered another way. */
const overviewDay = (answer: Parameters<typeof http.get>[1]) => http.get('/api/academics/attendance/overview', answer)
const noClassesYet = overviewDay(() => {
  const day = attendanceOverview()
  return HttpResponse.json({ ...day, sectionCompletion: { totalSections: 0, sectionsWithAttendance: 0, sections: [] } })
})
/** Six register classes still to take attendance. */
const sixNotTaken = overviewDay(() => {
  const day = attendanceOverview()
  const late = new Set(day.sectionCompletion.sections.filter((x) => x.keepsDailyRegister).slice(0, 6).map((x) => x.sectionId))
  const sections = day.sectionCompletion.sections.map((x) => (late.has(x.sectionId) ? { ...x, isComplete: false, recordedCount: 0, presentCount: undefined, takenAt: undefined } : x))
  return HttpResponse.json({ ...day, sectionCompletion: { ...day.sectionCompletion, sections } })
})
const PHOTOS = 'pending-settings-student-photos'
const photoConfig = '/api/schools/:schoolId/configuration'
/** The school with students' own photos switched on. */
const photosOn = http.get(photoConfig, () => HttpResponse.json({ ...configuration(), features: { ...configuration().features, studentSelfPhotoUpload: true } }))
const PHOTO_SCENARIOS: Record<string, readonly HttpHandler[]> = {
  [`${PHOTOS}:default`]: [],
  [`${PHOTOS}:offline`]: [],
  [`${PHOTOS}:on`]: [photosOn],
  // The switch is pressed by the capture: the save answers and the school reads as on.
  [`${PHOTOS}:saved`]: [http.patch(photoConfig, () => HttpResponse.json(configuration()))],
  [`${PHOTOS}:error`]: [http.patch(photoConfig, failed('The setting'))],
  // Held only for the page itself: Settings reads the same record before the capture opens the page.
  [`${PHOTOS}:loading`]: [http.get(photoConfig, ({ request }) => (request.referrer.includes('view=student-photos') || request.headers.get('referer')?.includes('view=student-photos') ? held() : undefined))],
}
// Notification settings: each persona's own categories and the titles the design prints for them.
const PREFS = 'pending-messages-preferences'
const NOTES: Record<string, ReadonlyArray<readonly [string, string, string]>> = {
  parent: [['transport', 'Got on Bus 2 at Mill Creek plaza', '2027-02-10T15:12:00.000Z'], ['reminder', 'Winter term exams begin Friday', '2027-02-10T13:30:00.000Z'], ['billing', 'January tuition is 11 days late', '2027-02-09T17:00:00.000Z'], ['general', 'Photo day moved to Feb 25', '2027-02-08T17:00:00.000Z'], ['attendance', 'Marked late in Grade 5 A', '2027-02-05T17:00:00.000Z'], ['notice', 'School closed on Feb 19', '2027-02-04T17:00:00.000Z']],
  student: [['reminder', 'Winter term exams begin Friday', '2027-02-10T16:30:00.000Z'], ['general', 'Sports week sign-up closes Friday', '2027-02-10T15:15:00.000Z'], ['attendance', 'Marked late for period 5', '2027-02-09T17:00:00.000Z'], ['notice', 'School closed on Feb 19', '2027-02-04T17:00:00.000Z']],
  staff: [['reminder', 'Staff meeting on Friday at 3:00 PM', '2027-02-10T16:30:00.000Z'], ['notice', 'School closed on Feb 19', '2027-02-09T17:00:00.000Z'], ['general', 'Photo day moved to Feb 25', '2027-02-08T17:00:00.000Z']],
  teacher: [['reminder', 'No note yet for Simon Myers', '2027-02-10T17:10:00.000Z'], ['notice', 'School closed on Feb 19', '2027-02-09T17:00:00.000Z'], ['general', 'Photo day moved to Feb 25', '2027-02-08T17:00:00.000Z']],
  principal: [['reminder', 'Unit test 2 results are ready to publish', '2027-02-10T16:45:00.000Z'], ['notice', 'School closed on Feb 19', '2027-02-09T17:00:00.000Z'], ['general', 'Photo day moved to Feb 25', '2027-02-08T17:00:00.000Z']],
}
const prefsSwitches = (on: boolean) =>
  http.get('/api/tenants/my/settings', () => HttpResponse.json({ regional: workspaceSettingsDto().regional, featureSwitches: { ...SWITCHES_ON, acadMessagePrefs: on, acadSystemMessages: on } }))
const prefsRead = (answer: Parameters<typeof http.get>[1]) => http.get('/api/messages/preferences', answer)
const prefs = (persona: string, over: { push?: boolean; saved?: boolean } = {}) =>
  prefsRead(() =>
    HttpResponse.json({
      push: over.push ?? true,
      quietHours: { start: '21:00', end: '06:00' },
      mutedCategories: persona === 'parent' ? ['general'] : [],
    }),
  )
const prefsSaved = (answer: Parameters<typeof http.put>[1]) => http.put('/api/messages/preferences', answer)
function prefsScenario(state: string, persona: string): HttpHandler[] {
  const own =
    state === 'loading' ? prefsRead(held) : state === 'error' ? prefsRead(failed('Notification settings')) : prefs(persona, { push: state !== 'push-off' })
  return [
    prefsSwitches(state !== 'off'),
    own,
    prefsSaved(state === 'save-error' ? failed('The setting') : async ({ request }) => HttpResponse.json((await request.json()) as object)),
    http.get('/api/messages/push/key', state === 'unavailable' ? failed('The push key') : () => HttpResponse.json({ publicKey: 'BPk0' })),
    http.post('/api/messages/push/subscriptions', () =>
      state === 'five-devices' ? HttpResponse.json({ code: 'PUSH_SUBSCRIPTION_LIMIT', message: 'Five devices already' }, { status: 409 }) : HttpResponse.json({ subscribed: true }),
    ),
    http.get('/api/messages/system/inbox', () =>
      HttpResponse.json({ items: NOTES[persona]!.map(([category, title, deliveredAt], i) => ({ sendId: `note-${i + 1}`, category, title, body: title, deliveredAt, read: false })) }),
    ),
  ]
}
const PREFS_STATES = ['default', 'saved', 'save-error', 'push-off', 'quiet-now', 'blocked', 'unavailable', 'five-devices', 'empty', 'loading', 'error', 'offline', 'off']

const FINANCE_HOME = 'finance-overview-home'
/** The overview's money as the approved screen draws it: owed by age (day spans), this term and the counter. */
const DRAWN_MONEY = {
  usual: { ages: [30_800, 33_460, 46_820, 63_000], collected: 4_218_960, billed: 4_372_040, families: 7, payments: 14, taken: 38_400, cash: 6_250 },
  big: { ages: [169_610, 184_270, 257_840, 346_980], collected: 23_234_620, billed: 24_077_640, families: 39, payments: 77, taken: 211_500, cash: 34_400 },
} as const
type DrawnMoney = (typeof DRAWN_MONEY)[keyof typeof DRAWN_MONEY]
const owedOf = (m: DrawnMoney) => m.ages.reduce((n: number, a) => n + a, 0)
function homeSummary(m: DrawnMoney, term: boolean) {
  const [notDue, late30, late60, over60] = m.ages
  return {
    totalInvoiced: m.billed, totalCollected: m.collected, collectedOnBills: m.collected, outstanding: term ? m.billed - m.collected : owedOf(m),
    agingReport: [
      { label: 'Current', minDays: 0, maxDays: 0, count: 1, amount: notDue },
      { label: '1-30', minDays: 1, maxDays: 30, count: 1, amount: late30 },
      { label: '31-60', minDays: 31, maxDays: 60, count: 1, amount: late60 },
      { label: '61-90', minDays: 61, maxDays: 90, count: 1, amount: over60 },
    ],
    cashToday: { date: TODAY, total: m.taken, paymentCount: m.payments, byMethod: { cash: m.cash, stripe: m.taken - m.cash }, lastPaymentAt: at(TODAY, '10:41'), firstPaymentAt: at(TODAY, '08:05') },
    recentPayments: [],
  }
}
/** The five families the screen names, then as many more as make up its count and its sum. */
function homeLate(m: DrawnMoney) {
  const named = [['Alexandra Kowalski-Brennan', 23_850, 72], ['Grace Sullivan', 23_850, 72], ['Dylan Brooks', 15_300, 72], ['Rosa Shepherd', 15_900, 42], ['Brady Miller', 10_960, 42]] as const
  const rest = m.families - named.length
  const left = m.ages[2] + m.ages[3] - named.reduce((n, [, amount]) => n + amount, 0)
  const row = (studentId: string, familyId: string, studentName: string, amount: number, days: number, guardian?: { name: string; phone: string }) => ({
    id: `account-${studentId}`, studentId, familyId, studentName, schoolId: SAMPLE.school.id, overdueAmount: amount, oldestDaysLate: days, daysLate: days,
    payerContact: guardian ? { ...guardian, source: 'guardian' } : null,
  })
  return [
    ...named.map(([who, amount, days]) => {
      const s = studentNamed(who)
      const g = sampleFamily(s.familyId).guardians[0]
      return row(s.id, s.familyId, who, amount, days, { name: name(g), phone: g.phone })
    }),
    ...Array.from({ length: rest }, (_, i) => {
      const id = relatedId(SAMPLE.school.id, `ee${String(i).padStart(6, '0')}`)
      return row(id, id, 'Student', i ? Math.floor(left / rest) : left - Math.floor(left / rest) * (rest - 1), 31)
    }),
  ]
}
const homeDashboard = (m: DrawnMoney) => http.get('/api/finance/schools/:schoolId/dashboard/summary', ({ request }) => HttpResponse.json(homeSummary(m, new URL(request.url).searchParams.has('from'))))
const homeAccounts = (m: DrawnMoney) => http.get('/api/finance/schools/:schoolId/student-accounts', ({ request }) => (new URL(request.url).searchParams.get('sort') === 'owed' ? HttpResponse.json({ items: homeLate(m), hasMore: false }) : undefined))
const reminding = http.get('/api/finance/flags/my', () => HttpResponse.json({ switches: { finRemindSend: true, finDeliveryStatus: true } }))
function homeAs(m: DrawnMoney): HttpHandler[] {
  const summary = http.get('/api/finance/schools/:schoolId/payments/summary', () => {
    const none = { count: 0, amount: 0 }
    return HttpResponse.json({
      schoolId: SAMPLE.school.id, from: TODAY, to: TODAY, completed: { count: m.payments, amount: m.taken }, partiallyRefunded: { ...none, refundedAmount: 0, netAmount: 0 }, refunded: none, voided: none, pending: none, failed: none,
      netCollected: m.taken, totalRefunded: 0, totalCount: m.payments, truncated: false, generatedAt: SAMPLE.now.iso,
    })
  })
  return [homeDashboard(m), homeAccounts(m), summary, reminding]
}
/** A school with nothing set up: no fees, nothing billed, nothing taken. */
const homeEmpty = [
  http.get('/api/finance/schools/:schoolId/dashboard/summary', () => HttpResponse.json({ totalInvoiced: 0, totalCollected: 0, outstanding: 0, agingReport: [], recentPayments: [] })),
  http.get('/api/finance/schools/:schoolId/fee-structures', () => HttpResponse.json({ items: [], hasMore: false })),
  http.get('/api/finance/schools/:schoolId/student-accounts', () => HttpResponse.json({ items: [], hasMore: false })),
  http.get('/api/finance/schools/:schoolId/payments', () => HttpResponse.json({ items: [], hasMore: false })),
]

/** Photos and files in the parent's conversation with Ethan's teacher: the trip form and the bus stop, checked and ready to open. */
const FILES_STOP = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="310" height="400"%3E%3Crect width="310" height="400" fill="%23b7c9b0"/%3E%3C/svg%3E'
/** A one-page PDF held in the link itself: nothing outside localhost answers during a capture. */
// On the app's own address: the design check lets nothing else through.
const uploadTo = () => `${globalThis.location?.origin ?? ''}/api/sample-upload`
const SAMPLE_PAPER = 'data:application/pdf;base64,JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUl0gL0NvdW50IDEgPj4KZW5kb2JqCjMgMCBvYmoKPDwgL1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCA1OTUgODQyXSAvUmVzb3VyY2VzIDw8IC9Gb250IDw8IC9GMSA1IDAgUiA+PiA+PiAvQ29udGVudHMgNCAwIFIgPj4KZW5kb2JqCjQgMCBvYmoKPDwgL0xlbmd0aCAxNjQgPj4Kc3RyZWFtCkJUIC9GMSAyMiBUZiA1MCA3ODAgVGQgKEFsZGVyIFJpZGdlIFNjaG9vbCkgVGogL0YxIDEzIFRmIDAgLTQwIFRkIChBIHNhbXBsZSBwYXBlciBmb3IgYSBjb252ZXJzYXRpb24uKSBUaiAwIC0yMiBUZCAoUGxlYXNlIHJlYWQgaXQgYW5kIHNlbmQgaXQgYmFjay4pIFRqIDAgLTIyIFRkIEVUCmVuZHN0cmVhbQplbmRvYmoKNSAwIG9iago8PCAvVHlwZSAvRm9udCAvU3VidHlwZSAvVHlwZTEgL0Jhc2VGb250IC9IZWx2ZXRpY2EgPj4KZW5kb2JqCnhyZWYKMCA2CjAwMDAwMDAwMDAgNjU1MzUgZiAKMDAwMDAwMDAwOSAwMDAwMCBuIAowMDAwMDAwMDU4IDAwMDAwIG4gCjAwMDAwMDAxMTUgMDAwMDAgbiAKMDAwMDAwMDI0MSAwMDAwMCBuIAowMDAwMDAwNDU2IDAwMDAwIG4gCnRyYWlsZXIKPDwgL1NpemUgNiAvUm9vdCAxIDAgUiA+PgpzdGFydHhyZWYKNTI2CiUlRU9GCg=='
export const SAMPLE_FILES = [
  { attachmentId: 'f0000001-0000-4000-8000-000000000001', fileName: 'Museum trip form.pdf', fileType: 'application/pdf' as const, fileSize: 212 * 1024 },
  { attachmentId: 'f0000001-0000-4000-8000-000000000002', fileName: 'Bus stop at the gate.jpg', fileType: 'image/jpeg' as const, fileSize: 840 * 1024 },
]
function filesScenario(state: string): HttpHandler[] {
  const talks = sampleTalks('parent')
  const talk = talks.find((x) => x.conversation.lastMessagePreview.startsWith('Here is where the bus'))!
  const items = talk.messages.items.map((m, i) => (i === 1 ? m : { ...m, attachments: [SAMPLE_FILES[i === 0 ? 0 : 1]!] }))
  return [
    http.get('/api/tenants/my/settings', () => HttpResponse.json({ regional: workspaceSettingsDto().regional, featureSwitches: { ...SWITCHES_ON, acadConversations: true, acadMessageAttachments: true, acadSystemMessages: true } })),
    http.get('/api/messages/conversations/:id/messages', ({ params }) => HttpResponse.json(params.id === talk.conversation.conversationId ? { ...talk.messages, items } : talks.find((x) => x.conversation.conversationId === params.id)!.messages)),
    http.get('/api/messages/conversations/:id/attachments/:file', ({ params }) => {
      const file = SAMPLE_FILES.find((f) => f.attachmentId === params.file)
      if (state === 'gone' && file?.fileType === 'application/pdf') return HttpResponse.json({ code: 'ATTACHMENT_NOT_FOUND' }, { status: 404 })
      const scan = state === 'rejected' ? 'rejected' : state === 'scanning' ? 'pending' : 'clean'
      return HttpResponse.json({ ...(file ?? SAMPLE_FILES[0]), attachmentId: params.file, scan, ...(scan === 'clean' ? { downloadUrl: file?.fileType === 'image/jpeg' ? FILES_STOP : SAMPLE_PAPER } : {}) })
    }),
    http.post('/api/messages/conversations/:id/attachments', () => HttpResponse.json({ attachmentId: 'f0000001-0000-4000-8000-000000000009', uploadUrl: uploadTo(), uploadExpiresIn: 900 })),
    http.put(uploadTo(), () => new HttpResponse(null, { status: 200 })),
  ]
}

/** The teacher's side of the same drawing: Rebecca Myers sends the doctor's note, Claire Greene sends the retest plan back. */
export const TEACHER_FILES = [
  { attachmentId: 'f0000001-0000-4000-8000-000000000003', fileName: 'Doctor’s note.jpg', fileType: 'image/jpeg' as const, fileSize: Math.round(1.2 * 1024 * 1024) },
  { attachmentId: 'f0000001-0000-4000-8000-000000000004', fileName: 'Simon math retest plan.pdf', fileType: 'application/pdf' as const, fileSize: 184 * 1024 },
]
const TEACHER_FILE_STATES = ['default', 'gone', 'off', 'attaching', 'scanning', 'ready', 'rejected', 'too-many', 'received'] as const
const SECOND_PAGE = { attachmentId: 'f0000001-0000-4000-8000-000000000005', fileName: 'Doctor’s note, page 2.jpg', fileType: 'image/jpeg' as const, fileSize: Math.round(1.1 * 1024 * 1024) }
function teacherFiles(state: (typeof TEACHER_FILE_STATES)[number]): HttpHandler[] {
  const talks = sampleStaffTalks({ staffId: staffNamed('Claire Greene').id })
  const talk = talks.find((x) => x.conversation.lastMessagePreview === 'Thank you, he will be there.')!
  const [teacher, family] = [talk.conversation.members[0]!.party, talk.conversation.members[1]!.party]
  const lines = sampleSupervised().find((x) => x.messages.items.some((m) => m.text === 'Thank you, he will be there.'))!.messages.items
  const sent = lines.map((m, i) => ({ ...m, sender: i === 1 ? teacher : family, ...(i < 2 ? { attachments: [TEACHER_FILES[i]!] } : {}) }))
  // received: a second page arrives from the family and has not been read yet.
  const arrived = { seq: sent.length + 1, sender: family, text: 'The doctor sent the second page too.', sentAt: at(TODAY, '10:46'), attachments: [SECOND_PAGE] }
  const items = state === 'received' ? [...sent, arrived] : sent
  const unreadList = talks.map((t) =>
    t.conversation.conversationId === talk.conversation.conversationId
      ? { ...t.conversation, lastSeq: arrived.seq, lastMessageAt: arrived.sentAt, lastMessagePreview: arrived.text, unread: 1 }
      : t.conversation,
  )
  return [
    ...(state === 'received' ? [http.get('/api/messages/conversations', () => HttpResponse.json({ items: unreadList }))] : []),
    http.get('/api/tenants/my/settings', () => HttpResponse.json({ regional: workspaceSettingsDto().regional, featureSwitches: { ...SWITCHES_ON, acadConversations: true, acadMessageAttachments: state !== 'off', acadSystemMessages: true } })),
    http.get('/api/messages/conversations/:id/messages', ({ params }) => HttpResponse.json(params.id === talk.conversation.conversationId ? { ...talk.messages, items } : talks.find((x) => x.conversation.conversationId === params.id)!.messages)),
    // A chosen file is announced, uploaded, then asked about until the safety check answers.
    http.post('/api/messages/conversations/:id/attachments', () => HttpResponse.json({ attachmentId: crypto.randomUUID(), uploadUrl: uploadTo(), uploadExpiresIn: 900 })),
    http.put(uploadTo(), async () => {
      if (state === 'attaching') await delay('infinite')
      return new HttpResponse(null, { status: 200 })
    }),
    http.get('/api/messages/conversations/:id/attachments/:file', ({ params }) => {
      const known = TEACHER_FILES.find((f) => f.attachmentId === params.file)
      if (!known && (state === 'scanning' || state === 'rejected')) return HttpResponse.json({ ...TEACHER_FILES[1]!, attachmentId: params.file, scan: state === 'scanning' ? 'pending' : 'rejected' })
      const file = params.file === SECOND_PAGE.attachmentId ? SECOND_PAGE : (known ?? TEACHER_FILES[0]!)
      if (state === 'gone' && file.fileType === 'application/pdf') return HttpResponse.json({ code: 'ATTACHMENT_NOT_FOUND' }, { status: 404 })
      return HttpResponse.json({ ...file, scan: 'clean', downloadUrl: file.fileType === 'image/jpeg' ? FILES_STOP : SAMPLE_PAPER })
    }),
  ]
}

const SUPERVISED = 'pending-messages-supervised'
const supervisedList = (answer: Parameters<typeof http.get>[1]) => [http.get('/api/messages/conversations/supervised', answer)]
/** The design's longer list: more conversations than a page holds. */
function manySupervised(): HttpHandler[] {
  const all = sampleSupervised().map((t) => t.conversation)
  const items = Array.from({ length: 27 }, (_, i) => {
    const c = all[i % all.length]!
    return i < all.length ? c : { ...c, conversationId: `${c.conversationId.slice(0, -2)}${String(i).padStart(2, '0')}`, lastMessageAt: at('2027-02-05', '15:00') }
  })
  return supervisedList(() => HttpResponse.json({ items, cursor: 'older' }))
}
const ADMIT = 'academics-students-admit'
const admissions = (answer: Parameters<typeof http.post>[1]) => http.post(`${A}/schools/:schoolId/years/:yearId/admissions`, answer)
const seated = http.post(`${A}/sections/:sectionId/students`, () => HttpResponse.json({}))
const admittedId = () => studentNamed('Ethan Carter').id.replace(/.$/, '9')
/** The new child read back to share the sibling's guardians: none of their own yet, so nothing is written. */
const admittedRecord = http.get(`${A}/students/:studentId`, ({ params }) => (params.studentId === admittedId() ? HttpResponse.json({ studentId: admittedId(), guardians: [] }) : undefined))

/** Weekend passes after 6 PM: the one due back at 5 is late. Two places are worded as the screen draws them. */
const DRAWN_PLACES: Readonly<Record<string, string>> = { 'Ridgeton Center': 'Dentist in Ridgeton Center', Ridgeton: 'Ridgeton, with her aunt' }
const passesAfterSix = http.get('/api/academics/schools/:schoolId/residential-leaves', () =>
  HttpResponse.json(passesAt(at(TODAY, '18:05')).map((p) => ({ ...p, destination: (p.destination && DRAWN_PLACES[p.destination]) || p.destination }))),
)

/** The Care page at 8:10 PM: the girls' residence counted at 8:05 with everyone not on a pass in, the boys' not started. */
const careEvening = http.get('/api/academics/schools/:schoolId/residences/:residenceId/roll-calls/:date/:session', ({ params }) => {
  const girls = String(params.residenceId) === SAMPLE_OCCUPANCY[0]!.residence.residenceId
  const sheet = sheetFor(String(params.residenceId), String(params.date), 'night', girls ? Infinity : 0)!
  return HttpResponse.json(girls ? { ...sheet, takenAt: at(TODAY, '20:05') } : sheet)
})


/** The History classes Add a course draws beside each grade's teacher. */
const historyIn = (classKey: '9A' | '10A', teacher: string) => ({ classKey, subject: 'History', area: 'social_studies' as const, teacher, meets: [] })
const HISTORY_LESSONS = [historyIn('9A', 'Mark Bishop'), historyIn('10A', 'Nicole Doyle')]
const HISTORY = { ...courseDto(HISTORY_LESSONS[0]), courseId: 'course-history', courseCode: 'HIS', gradeLevels: HISTORY_LESSONS.map((l) => courseDto(l).gradeLevels![0]) }
const HISTORY_CLASSES = HISTORY_LESSONS.map((l, i) => ({ ...lessonSectionDto(l), sectionId: `section-history-${i}`, courseId: HISTORY.courseId, courseCode: HISTORY.courseCode }))
/** The Collections report as the approved screen draws it: six months billed, what is still out of the last three, and the classes behind. */
function collectionsSummary(big: boolean) {
  const scale = (v: number) => Math.round((v * (big ? 5.5073 : 1)) / 10) * 10
  const late = big ? [[115_660, 17], [244_580, 39], [428_850, 76]] : [[21_000, 3], [44_410, 7], [77_870, 14]]
  const days = [72, 42, 11]
  const months = ['2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01'].map((month, i) => {
    const billed = scale(2_170_620)
    return { month, startDate: `${month}-01`, billed, paidOnBills: billed - (late[i - 3]?.[0] ?? 0) }
  })
  const billed = months.reduce((n, m) => n + m.billed, 0)
  const paid = months.reduce((n, m) => n + m.paidOnBills, 0)
  const shares = { bank_transfer: 0.41, stripe: 0.31, cheque: 0.22, cash: 0.06 }
  const rows = [
    ['9', 'A', 183_600, 15_300, ['Brady Miller', 'Chloe Greene']], ['12', 'A', 173_400, 10_200, ['Alexandra Kowalski-Brennan']],
    ['11', 'A', 183_600, 10_200, ['Grace Sullivan']], ['10', 'A', 183_600, 10_200, ['Dylan Brooks']], ['10', 'B', 173_400, 10_200, ['Nina Turner']],
    ['8', 'B', 153_000, 9_000, ['Penelope Cooper', 'Ethan Carter']], ['8', 'A', 153_000, 9_000, ['Ryan Bennett', 'Summer Porter']], ['7', 'B', 153_000, 9_000, ['Seth Chavez']],
  ] as const
  return {
    totalInvoiced: billed, totalCollected: paid, collectedOnBills: paid, outstanding: billed - paid, months,
    stillOutByMonth: [3, 4, 5].map((i) => ({ month: months[i]!.month, bills: late[i - 3]![1]!, daysLate: days[i - 3]! })),
    notDueByFee: [{ feeType: 'activity', name: 'spring activities', amount: big ? 169_610 : 30_800, firstDueDate: '2027-02-26' }],
    paymentsByGatewayAmount: Object.fromEntries(Object.entries(shares).map(([k, share]) => [k, scale(paid * share)])),
    byFeeType: [{ feeType: 'tuition', totalInvoiced: billed, outstanding: billed - paid }, { feeType: 'activity', totalInvoiced: 0, outstanding: 0 }],
    bySection: rows.map(([gradeLevel, section, invoiced, out]) => ({ gradeLevel, section, totalInvoiced: scale(invoiced), outstanding: scale(out) })),
    lateBySection: rows.map(([gradeLevel, section, , , names]) => ({ gradeLevel, section, students: names.map((studentName) => ({ studentId: studentNamed(studentName).id, studentName })) })),
    agingReport: [], recentPayments: [],
  }
}
const collectionsDashboard = (big: boolean) =>
  http.get('/api/finance/schools/:schoolId/dashboard/summary', ({ request }) => {
    const feeType = new URL(request.url).searchParams.get('feeType')
    return HttpResponse.json({ ...collectionsSummary(big), ...(feeType ? { bySectionFeeType: feeType } : {}) })
  })

const ABSENCE = 'final-whatsapp-absence-notes'
const TEXT_QUEUE = 'final-whatsapp-queue'
const homeroomId = (classroom: string) => SECTIONS.find((s) => !s.lesson && s.class.name === classroom)?.dto.sectionId
/** The teacher's classes as the screen draws them: four of the absent children are theirs. */
const TAUGHT = ['Grade 8 A', 'Grade 8 B', 'Grade 9 B', 'Grade 10 A', 'Grade 11 A']
/** A morning with every class's attendance saved and 14 children absent. */
const absentMorning: HttpHandler[] = [
  // Who approved the note, by name: the directory is part of Messages.
  http.get('/api/tenants/my/settings', ({ request }) =>
    HttpResponse.json({ regional: workspaceSettingsDto().regional, ...(new URL(request.url).searchParams.get('include')?.includes('switches') && { featureSwitches: { ...switchesOn(), acadConversations: true } }) }),
  ),
  http.get('/api/messages/conversations/recipients', () => {
    const approver = staffNamed('Daniel Okafor')
    return HttpResponse.json({ items: [{ party: { kind: 'staff', id: userIdOf(approver) }, kind: 'staff', name: 'Daniel Okafor' }] })
  }),
  http.get(`${A}/attendance`, ({ request }) =>
    new URL(request.url).searchParams.get('status')?.includes('absent')
      ? HttpResponse.json({ items: sampleAbsences().map((r) => ({ ...r, sectionId: homeroomId(r.classroomName) })), hasMore: false })
      : undefined,
  ),
  http.get(`${A}/attendance/overview`, () => {
    const day = attendanceOverview()
    return HttpResponse.json({ ...day, sectionCompletion: { ...day.sectionCompletion, sections: day.sectionCompletion.sections.map((s) => ({ ...s, isComplete: true })) } })
  }),
  http.get(`${A}/sections/summary`, ({ request }) => {
    const all = sectionsSummary()
    const mine = new URL(request.url).searchParams.get('teacher') === 'me'
    return HttpResponse.json(mine ? { ...all, items: all.items.filter((s) => TAUGHT.includes(s.sectionName ?? '')) } : all)
  }),
]
const STREAM = 'academics-classes-classroom-stream'
/** 8 B's register as the class page draws it: Zoe Morris is away too, with what was written for her. */
const streamRegister = http.get(`${A}/section-attendance`, ({ request }) => {
  const url = new URL(request.url)
  const section = sectionById(url.searchParams.get('sectionId'))
  if (url.searchParams.get('from') || !section || section.lesson) return undefined
  const marks = sectionAttendance(section, url.searchParams.get('date') ?? SAMPLE.now.date)
  const zoe = studentNamed('Zoe Morris')
  const saved = marks[0]
  if (!saved) return undefined
  const away: SectionAttendanceResponseDto = { ...saved, sectionAttendanceId: relatedId(zoe.id, 'ab000000'), studentId: zoe.id, studentName: name(zoe), status: 'absent', notes: 'Fever. Her mother asked for sick leave at 6:55 AM.' }
  return HttpResponse.json({ items: [...marks, away], hasMore: false })
})
const streamSettings = http.get('/api/tenants/my/settings', ({ request }) =>
  HttpResponse.json({ regional: workspaceSettingsDto().regional, ...(new URL(request.url).searchParams.get('include')?.includes('switches') && { featureSwitches: { ...switchesOn(), acadScoreSharing: true } }) }),
)
/** The whole meeting day: the other teachers of Grades 8 to 12 sit in their own rooms at the same hours. */
const everyTeachersTimes = http.get(`${A}/ptm/:ptmId/slots`, ({ params }) => {
  if (params.ptmId !== MEETING_DAY.ptmId) return undefined
  const mine = meetingTimes()
  const others = SAMPLE.classes
    .filter((c) => MEETING_DAY.gradeLevels?.includes(c.gradeLevel) && c.room !== classByKey('8B').room)
    .map((c) => ({ ...mine[0]!, slotId: `${userIdOf(c.homeroomStaffId)}~1300`, teacherUserId: userIdOf(c.homeroomStaffId), location: c.room, booked: false, bookedStudentId: undefined, bookedAt: undefined }))
  return HttpResponse.json({ items: [...mine, ...others] })
})
const STREAM_PAGE = [streamSettings, streamRegister, everyTeachersTimes]
/** Before the teacher shares: only staff see the scores. */
const notShared = http.get(`${A}/grades/section/:sectionId/shares`, () => HttpResponse.json({ items: [] }))
/** Two students have no ratios quiz score yet. */
const twoUnscored = http.get(`${A}/grades/section/:sectionId`, ({ params }) => {
  if (params.sectionId !== classByKey('8B').id) return undefined
  const late = [studentNamed('Simon Myers').id, studentNamed('Isaac Powell').id]
  return HttpResponse.json(classroomGradebook().map((g) => (late.includes(g.studentId) ? { ...g, assignments: g.assignments.filter((a) => a.assignmentName !== 'Ratios quiz') } : g)))
})
/** The class's first day: nothing posted, marked or scored yet, and no meeting called. */
const firstDay = [
  http.get(`${A}/sections/:sectionId/stream`, ({ params }) => HttpResponse.json({ sectionId: params.sectionId, items: [] })),
  http.get(`${A}/section-attendance`, () => HttpResponse.json({ items: [], hasMore: false })),
  http.get(`${A}/grades/section/:sectionId`, () => HttpResponse.json([])),
]
const STREAM_SCENARIOS: Record<string, readonly HttpHandler[]> = {
  // Before anything has happened in the class, as drawn: no meeting day is set yet.
  [`${STREAM}:empty`]: [streamSettings, ...firstDay, http.get(`${A}/ptm`, () => HttpResponse.json({ items: [] }))],
  [`${STREAM}:error`]: [...STREAM_PAGE, http.get(`${A}/sections/${classByKey('8B').id}`, failed('The class'))],
  // The students are the class's own teachers' to read: the page says so and keeps the class's name.
  [`${STREAM}:no-access`]: [streamSettings, http.get(`${A}/sections/:sectionId/students`, () => HttpResponse.json({ code: 'SECTION_OUT_OF_SCOPE', message: 'Not your class' }, { status: 403 }))],
  [`${STREAM}:default`]: STREAM_PAGE,
  // The capture cuts the network once the page is read.
  [`${STREAM}:offline`]: STREAM_PAGE,
  [`${STREAM}:to-share`]: [...STREAM_PAGE, notShared],
  [`${STREAM}:just-shared`]: [...STREAM_PAGE, notShared],
  [`${STREAM}:sharing-stopped`]: STREAM_PAGE,
  [`${STREAM}:some-missing`]: [...STREAM_PAGE, notShared, twoUnscored],
}

/** The dry run, naming who it holds back and why. */
const absenceDryRun = (holds: Readonly<Record<string, string>>) =>
  http.post('/api/messages/guardians/absence', async ({ request }) => {
    const body = (await request.json()) as { date: string; studentIds: string[] }
    const names = new Map(sampleAbsences().map((r) => [r.studentId, r.studentName]))
    return HttpResponse.json({ date: body.date, recipients: body.studentIds.map((studentId) => ({ studentId, reason: holds[names.get(studentId) ?? ''] })) })
  })
/** The morning with these homerooms' attendance not yet saved. */
const unfinished = (rooms: string[]) => {
  const ids = new Set(rooms.map(homeroomId))
  return http.get(`${A}/attendance/overview`, () => {
    const day = attendanceOverview()
    return HttpResponse.json({ ...day, sectionCompletion: { ...day.sectionCompletion, sections: day.sectionCompletion.sections.map((s) => ({ ...s, isComplete: !ids.has(s.sectionId) })) } })
  })
}
const switchedOff = (key: string) =>
  http.get('/api/tenants/my/settings', () => HttpResponse.json({ regional: workspaceSettingsDto().regional, featureSwitches: { ...switchesOn(), [key]: false } }))
/** The queue of `size` families after the first three have been opened. */
const textQueue = (size: number) => http.get('/api/messages/whatsapp/queue', () => HttpResponse.json({ items: sampleTextQueue(size).items.slice(3) }))
const RULES = 'people-transport-transport-rules'
const rulesPath = '/api/academics/transport/rules'
const rules = (over: Record<string, unknown> = {}) => ({ schoolId: configuration().schoolId, rules: { ...TRANSPORT_RULES, ...over } })
const rulesRead = http.get(rulesPath, () => HttpResponse.json(rules()))
const RULES_SCENARIOS: Record<string, readonly HttpHandler[]> = {
  [`${RULES}:default`]: [rulesRead],
  [`${RULES}:offline`]: [rulesRead],
  [`${RULES}:changed`]: [rulesRead],
  [`${RULES}:saved`]: [rulesRead, http.patch(rulesPath, () => HttpResponse.json(rules({ stopWaitMinutes: 3 })))],
  [`${RULES}:error`]: [http.get(rulesPath, failed('The transport rules'))],
  [`${RULES}:loading`]: [http.get(rulesPath, held)],
}

// School year settings: the year's days off and the terms with their exam days.
const YEAR_SETUP = 'shell-settings-school-year'
const TERMS_PATH = '/api/schools/:schoolId/academic-years/:yearId/grading-periods'
const yearReads = [
  http.get(`${A}/attendance/school-calendar`, () => HttpResponse.json(schoolCalendarDto())),
  http.get('/api/calendar-blocks', () => HttpResponse.json({ items: calendarBlockDtos(), hasMore: false })),
  http.get(TERMS_PATH, () => HttpResponse.json({ items: gradingPeriodDtos(), hasMore: false })),
]
const inUse = http.delete(`${TERMS_PATH}/:termId`, () => HttpResponse.json({ code: 'GRADING_PERIOD_IN_USE', message: 'This term has exams or marks', meta: { verified: true } }, { status: 409 }))
const YEAR_SCENARIOS: Record<string, readonly HttpHandler[]> = {
  ...Object.fromEntries(['default', 'term', 'add', 'invalid', 'delete'].map((st) => [`${YEAR_SETUP}:${st}`, yearReads])),
  [`${YEAR_SETUP}:in-use`]: [inUse, ...yearReads],
  [`${YEAR_SETUP}:save-error`]: [http.put(`${TERMS_PATH}/:termId`, failed('The term')), ...yearReads],
  [`${YEAR_SETUP}:loading`]: [http.get('/api/schools/:schoolId/academic-years', held)],
  [`${YEAR_SETUP}:error`]: [http.get('/api/schools/:schoolId/academic-years', failed('The school year'))],
}

/** The policy the grading page is drawn with: letters with + and −, and what a term grade counts. */
const DRAWN_POLICY = {
  ...GRADING_POLICY,
  letterGrades: ([['A', 93], ['A-', 90], ['B+', 87], ['B', 83], ['B-', 80], ['C+', 77], ['C', 73], ['C-', 70], ['D', 60], ['F', 0]] as const).map(([letter, minPercentage]) => ({ letter, minPercentage, maxPercentage: 100, gpaPoints: 0, isPassing: letter !== 'F' })),
  categoryWeights: [{ categoryId: 'classwork', categoryName: 'classwork', weight: 40 }, { categoryId: 'term-exam', categoryName: 'term exam', weight: 60 }],
}

/** The grading policies as drawn: that policy, and this term's scores due on its last day. */
const DRAWN_GRADING: HttpHandler[] = [
  http.get(`${A}/grading-policies`, () => HttpResponse.json([DRAWN_POLICY])),
  http.get('/api/schools/:schoolId/academic-years/:yearId/grading-periods', () => HttpResponse.json({ items: SAMPLE.year.terms.map((term, i) => ({ ...gradingPeriodDto(term, i), gradesDueDate: term.endDate })), hasMore: false })),
]

export const sampleScenarios: Readonly<Record<string, readonly HttpHandler[]>> = {
  'pending-forms-list:default': [],
  'pending-forms-list:off': [http.get('/api/tenants/my/settings', () => HttpResponse.json({ regional: workspaceSettingsDto().regional, featureSwitches: { acadGuardianForms: false } }))],
  'pending-forms-list:empty': [http.get(`${A}/forms`, () => HttpResponse.json({ items: [] }))],
  'pending-forms-list:loading': [http.get(`${A}/forms`, held)],
  'pending-forms-list:error': [http.get(`${A}/forms`, () => HttpResponse.json({ code: 'INTERNAL', message: 'Failed' }, { status: 500 }))],
  'pending-forms-list:offline': [],
  'pending-forms-list:big': [http.get(`${A}/forms`, () => HttpResponse.json({ items: formsList(true) }))],
  'pending-forms-responses:default': [],
  'pending-forms-responses:teacher': [
    http.get(`${A}/forms/:formId`, () => HttpResponse.json(surveyForm())),
    http.get(`${A}/forms/:formId/responses`, ({ request }) => HttpResponse.json(surveyResponses(new URL(request.url).searchParams.get('state') ?? 'answered'))),
  ],
  'pending-forms-responses:offline': [],
  'pending-forms-responses:missing': [
    http.get(`${A}/schools/:schoolId/families`, () => HttpResponse.json({ items: familiesWithGuardians(), hasMore: false })),
  ],
  'pending-forms-responses:big': [
    http.get(`${A}/sections/summary`, () => HttpResponse.json(schoolSurveySections())),
    http.get(`${A}/sections/:sectionId/students`, ({ params }) => HttpResponse.json(schoolSurveyRoster(String(params.sectionId)))),
    http.get(`${A}/forms/:formId`, () => HttpResponse.json(schoolSurveyForm())),
    http.get(`${A}/forms/:formId/responses`, ({ request }) => HttpResponse.json(schoolSurveyResponses(new URL(request.url).searchParams.get('state') ?? 'answered'))),
  ],
  'pending-forms-responses:closed': [http.get(`${A}/forms/:formId`, () => HttpResponse.json({ ...tripForm(), status: 'closed' }))],
  'pending-forms-responses:empty': [http.get(`${A}/forms/:formId/responses`, () => void (answersBack.none = true))],
  'pending-forms-responses:error': [http.get(`${A}/forms/:formId/responses`, () => HttpResponse.json({ code: 'INTERNAL', message: 'Failed' }, { status: 500 }))],
  'pending-forms-responses:loading': [http.get(`${A}/forms/:formId/responses`, held)],
  'pending-forms-responses:off': [http.get('/api/tenants/my/settings', () => HttpResponse.json({ regional: workspaceSettingsDto().regional, featureSwitches: { acadGuardianForms: false } }))],
  ...YEAR_SCENARIOS,
  ...STREAM_SCENARIOS,
  ...Object.fromEntries(['default', 'gone', 'scanning', 'rejected'].map((state) => [`final-conversations-attachments:${state}@parent`, filesScenario(state)])),
  ...Object.fromEntries(TEACHER_FILE_STATES.map((state) => [`final-conversations-attachments:${state}@teacher`, teacherFiles(state)])),
  'final-conversations-attachments:empty@teacher': inbox(() => HttpResponse.json({ items: [] })),
  'final-conversations-attachments:error@teacher': inbox(() => HttpResponse.json({ code: 'INTERNAL' }, { status: 500 })),
  'final-conversations-attachments:loading@teacher': inbox(async () => { await delay('infinite'); return HttpResponse.json({}) }),
  'final-conversations-attachments:offline@teacher': teacherFiles('default'),
  'academics-classes-add-section:default': ADD_SECTION,
  ...Object.fromEntries(['default', 'offline'].map((st) => [`finance-reports-collections:${st}`, [collectionsDashboard(false)]])),
  'finance-reports-collections:big': [collectionsDashboard(true)],
  'finance-reports-collections:empty': [
    ...homeEmpty,
    http.get('/api/schools/:schoolId/academic-years', () => {
      const year = academicYearDto()
      return HttpResponse.json({ items: [year, { ...year, yearId: relatedId(year.yearId, 'ab000001'), name: '2025-2026', startDate: '2025-08-01', endDate: '2026-06-15', status: 'completed', isCurrent: false }], hasMore: false })
    }),
  ],
  'finance-reports-collections:loading': [http.get('/api/finance/schools/:schoolId/dashboard/summary', held)],
  'finance-reports-collections:error': [http.get('/api/finance/schools/:schoolId/dashboard/summary', failed('The report'))],
  [`${MESSAGES}:default`]: [],
  // Only the school's own details: no year yet.
  [`${NEW}:empty`]: [
    ...NOT_OPEN,
    http.get(`${A}/sections/summary`, () => HttpResponse.json({ items: [] })),
    http.get('/api/staff/summary', () => HttpResponse.json({ schoolId: SAMPLE.school.id, total: 0 })),
    http.get('/api/schools/:schoolId/class-periods', none),
    http.get('/api/schools/:schoolId/academic-years', none),
    http.get('/api/schools/:schoolId/academic-years/current', () => HttpResponse.json({ message: 'No current year' }, { status: 404 })),
  ],
  // The classes and the school day are set; the staff come next.
  [`${NEW}:part-way`]: [
    ...NOT_OPEN,
    http.get(`${A}/sections/summary`, () => {
      const day = sectionsSummary()
      return HttpResponse.json({ ...day, items: day.items.map((s) => ({ ...s, primaryTeacherId: undefined, primaryTeacherName: undefined })) })
    }),
    http.get('/api/staff/summary', () => HttpResponse.json({ schoolId: SAMPLE.school.id, total: 0 })),
  ],
  // Everything is set up; four people have not signed in, two of them homeroom teachers.
  [`${NEW}:countdown`]: [
    http.get('/api/finance/schools/:schoolId/fee-structures', () => HttpResponse.json({ items: [{ feeStructureId: 'tuition' }], hasMore: false })),
    http.get('/api/staff', () => {
      const homerooms = sectionsSummary().items.filter((c) => !c.courseId && c.primaryTeacherId)
      const teacherOf = (room: string) => homerooms.find((c) => c.sectionName?.endsWith(` ${room}`))?.primaryTeacherId
      const away = new Set([teacherOf('11 A'), teacherOf('6 B'), ...SAMPLE.staff.filter((p) => ['Gary Patterson', 'Mary Bennett'].includes(`${p.firstName} ${p.lastName}`)).map((p) => p.id)])
      const items = SAMPLE.staff.map((p) => ({ staffId: p.id, firstName: p.firstName, lastSurname: p.lastName, employmentStatus: 'active', telephones: [{ telephoneNumber: '555-0142', telephoneNumberTypeDescriptor: 'mobile' }], accessStatus: away.has(p.id) ? 'invited' : 'active' }))
      return HttpResponse.json({ items, hasMore: false, total: items.length })
    }),
  ],
  // Monday morning: three homerooms have not sent their attendance yet.
  [`${NEW}:first-morning`]: [
    http.get(`${A}/sections/summary`, ({ request }) => HttpResponse.json({ ...sectionsSummary(), date: new URL(request.url).searchParams.get('date') })),
    http.get(`${A}/attendance/overview`, () => {
      const day = attendanceOverview()
      const names = new Map(sectionsSummary().items.map((c) => [c.sectionId, c.sectionName ?? '']))
      const sections = day.sectionCompletion.sections.map((s) => {
        const out = s.keepsDailyRegister && [' 5 B', ' 10 B', ' 12 A'].some((room) => names.get(s.sectionId)?.endsWith(room))
        return { ...s, recordedCount: out ? 0 : s.studentCount, presentCount: out ? 0 : s.studentCount }
      })
      return HttpResponse.json({ ...day, isInstructionalDay: true, sectionCompletion: { ...day.sectionCompletion, sections } })
    }),
  ],
  ...Object.fromEntries(['default', 'offline', 'big'].map((s) => [`${STAFF_ROLL}:${s}`, [rollUnsaved()]])),
  [`${STAFF_ROLL}:saved`]: [rollSaved()],
  [`${STAFF_ROLL}:empty`]: [rollRead([]), http.get('/api/schools/:schoolId/calendar-dates', () => HttpResponse.json({ items: [{ date: TODAY, isHoliday: true }] }))],
  [`${STAFF_ROLL}:loading`]: [staffDay(held)],
  [`${STAFF_ROLL}:error`]: [staffDay(failed('Staff attendance'))],
  ...Object.fromEntries(['default', 'offline', 'big'].map((s) => [`${STAFF_MONTH}:${s}`, [monthRead(january)]])),
  [`${STAFF_MONTH}:empty`]: [monthRead(() => [])],
  [`${STAFF_MONTH}:loading`]: [staffDay(held)],
  [`${STAFF_MONTH}:error`]: [staffDay(failed('Staff attendance'))],
  ...Object.fromEntries(['default', 'students', 'big', 'offline'].map((s) => [`${GATE}:${s}`, []])),
  [`${GATE}:empty`]: [gateRead(() => HttpResponse.json({ items: [] }))],
  [`${GATE}:loading`]: [gateRead(held)],
  [`${GATE}:error`]: [gateRead(failed('Gate times'))],
  [`${GATE}:off`]: [http.get('/api/tenants/my/settings', () => HttpResponse.json({ regional: workspaceSettingsDto().regional, featureSwitches: { ...SWITCHES_ON, acadDevices: false } }))],
  ...Object.fromEntries(['default', 'offline', 'new', 'revoke'].map((s) => [`${DEVICE_PAGE}:${s}`, []])),
  [`${DEVICE_PAGE}:key`]: [newDevice],
  [`${DEVICE_PAGE}:copied`]: [newDevice],
  [`${DEVICE_PAGE}:offline-device`]: [deviceList(() => HttpResponse.json({ items: DEVICES_ONE_QUIET }))],
  [`${DEVICE_PAGE}:empty`]: [deviceList(() => HttpResponse.json({ items: [] }))],
  [`${DEVICE_PAGE}:loading`]: [deviceList(held)],
  [`${DEVICE_PAGE}:error`]: [deviceList(failed('The devices'))],
  // The server refuses the read; the design draws it for a principal.
  [`${DEVICE_PAGE}:denied`]: [deviceList(() => HttpResponse.json({ code: 'FORBIDDEN', message: 'Forbidden' }, { status: 403 }))],
  [`${DEVICE_PAGE}:off`]: [http.get('/api/tenants/my/settings', () => HttpResponse.json({ regional: workspaceSettingsDto().regional, featureSwitches: { ...SWITCHES_ON, acadDevices: false } }))],
  [`${MESSAGES}:empty`]: inbox(() => HttpResponse.json({ items: [] })),
  [`${MESSAGES}:loading`]: inbox(held),
  [`${MESSAGES}:error`]: inbox(() => HttpResponse.json({ code: 'INTERNAL', message: 'Failed' }, { status: 500 })),
  [`${MESSAGES}:offline`]: [],
  ...Object.fromEntries(['default', 'thread', 'offline'].map((st) => [`${SUPERVISED}:${st}`, []])),
  [`${SUPERVISED}:empty`]: supervisedList(() => HttpResponse.json({ items: [] })),
  [`${SUPERVISED}:loading`]: supervisedList(held),
  [`${SUPERVISED}:error`]: supervisedList(failed('Conversations')),
  [`${SUPERVISED}:big`]: manySupervised(),
  [`${FORM}:default`]: fresh,
  [`${FORM}:offline`]: fresh,
  [`${FORM}:save-error`]: [...fresh, http.put(`${FORMS}/:formId/responses/:studentId`, noNetwork)],
  [`${FORM}:done`]: answered,
  [`${FORM}:edit`]: answered,
  [`${FORM}:closed`]: [formsOn, formRead(TRIP_FORM, { closed: true, answered: [ethanId] }), sent],
  [`${FORM}:two-children`]: [formsOn, formRead(PHOTO_FORM, { answered: [ethanId] }), http.get(`${FORMS}/:formId/responses/:studentId`, ({ params }) => (params.studentId === ethanId ? HttpResponse.json(sentResponse(PHOTO_FORM.formId, ethanId)) : HttpResponse.json({ code: 'NOT_FOUND', message: 'No response yet' }, { status: 404 })))],
  [`${FORM}:empty`]: [formsOn, http.get(FORMS, () => HttpResponse.json({ items: [] }))],
  [`${FORM}:loading`]: [formsOn, http.get(`${FORMS}/:formId`, held)],
  [`${FORM}:error`]: [formsOn, http.get(`${FORMS}/:formId`, () => HttpResponse.json({ code: 'INTERNAL', message: 'Failed' }, { status: 500 }))],
  [`${FORM}:off`]: [],
  [`${MESSAGES}:big`]: [],
  [`${MESSAGES}:second`]: [],
  [`${MESSAGES}:missing`]: [
    http.get('/api/messages/system/inbox', () =>
      HttpResponse.json({
        items: [
          {
            sendId: 'night-alert-1',
            category: 'attendance',
            title: `Absent at night roll call: ${SAMPLE_OCCUPANCY[0]!.residence.name}`,
            body: `1 boarder marked absent on ${addDays(TODAY, -1)} with no leave covering the night: Olivia Gordon.`,
            link: `/people/residence/night-attendance?night=${addDays(TODAY, -1)}`,
            deliveredAt: at(addDays(TODAY, -1), '20:10'),
            read: false,
          },
        ],
      }),
    ),
  ],
  'final-notices-board:default': [],
  'final-notices-board:empty': [http.get(`${A}/notices`, () => HttpResponse.json({ items: [] }))],
  'final-notices-board:error': [http.get(`${A}/notices`, failed('Notices'))],
  [`${ABSENCE}:default`]: absentMorning,
  // A person who opened three this morning and comes back: the server lists only what is left.
  ...Object.fromEntries(['default', 'offline'].map((st) => [`${TEXT_QUEUE}:${st}`, [textQueue(14)]])),
  [`${TEXT_QUEUE}:opened`]: absentMorning,
  // Nobody absent, or a read that failed.
  [`${ABSENCE}:empty`]: [http.get(`${A}/attendance`, ({ request }) => (new URL(request.url).searchParams.get('status')?.includes('absent') ? HttpResponse.json({ items: [], hasMore: false }) : undefined)), ...absentMorning],
  [`${ABSENCE}:error`]: [http.get(`${A}/attendance`, ({ request }) => (new URL(request.url).searchParams.get('status')?.includes('absent') ? failed('Attendance')() : undefined)), ...absentMorning],
  [`${ABSENCE}:loading`]: [http.get(`${A}/attendance`, held), ...absentMorning],
  [`${ABSENCE}:changed`]: [absenceDryRun({ ...HOLDS, 'Naomi Wood': 'not_absent' }), ...absentMorning],
  [`${ABSENCE}:not-final`]: [unfinished(['Grade 7 A', 'Grade 9 B']), ...absentMorning],
  [`${ABSENCE}:queued`]: absentMorning,
  [`${ABSENCE}:no-template`]: [http.get('/api/messages/guardians/absence/template', () => HttpResponse.json({ code: 'ABSENCE_TEMPLATE_NOT_FOUND', message: 'The school has no absence text yet' }, { status: 404 })), ...absentMorning],
  [`${ABSENCE}:denied`]: [http.get('/api/messages/guardians/absence/template', () => HttpResponse.json({ code: 'ABSENCE_NOTE_NOT_ALLOWED', message: 'You cannot read the school\'s absence notes' }, { status: 403 })), ...absentMorning],
  [`${ABSENCE}:off`]: [switchedOff('acadAbsenceTexts')],
  [`${TEXT_QUEUE}:empty`]: [http.get('/api/messages/whatsapp/queue', () => HttpResponse.json({ items: [], pending: 0 }))],
  [`${TEXT_QUEUE}:error`]: [http.get('/api/messages/whatsapp/queue', failed('The text queue'))],
  [`${TEXT_QUEUE}:loading`]: [http.get('/api/messages/whatsapp/queue', held)],
  [`${TEXT_QUEUE}:arriving`]: [http.get('/api/messages/whatsapp/queue', () => HttpResponse.json({ items: [], pending: 14 }))],
  [`${TEXT_QUEUE}:big`]: [textQueue(28)],
  [`${TEXT_QUEUE}:denied`]: [http.get('/api/messages/whatsapp/queue', () => HttpResponse.json({ code: 'FORBIDDEN', message: 'Only the school office texts families' }, { status: 403 }))],
  [`${TEXT_QUEUE}:done`]: absentMorning,
  [`${TEXT_QUEUE}:off`]: [switchedOff('acadWhatsappQueue')],
  ...Object.fromEntries(['default', 'start', 'family', 'invalid', 'no-access', 'health', 'health-filled', 'health-error'].map((st) => [`${ADMIT}:${st}`, []])),
  [`${ADMIT}:error`]: [http.get(`${A}/sections`, failed('The sections'))],
  [`${ADMIT}:loading`]: [http.get(`${A}/schools/:schoolId/families`, held)],
  [`${ADMIT}:saving`]: [admissions(held)],
  [`${ADMIT}:save-error`]: [admissions(failed('The admission'))],
  [`${ADMIT}:done`]: [admissions(() => HttpResponse.json({ studentId: admittedId(), studentNumber: '2026-0439', familyId: studentNamed('Ethan Carter').familyId })), seated, admittedRecord],
  // A student leaves: the record still reading, and the one write the page makes.
  [`${LEAVE_SCHOOL}:off`]: [],
  [`${LEAVE_SCHOOL}:offline`]: [],
  [`${LEAVE_SCHOOL}:loading`]: [http.get(`${A}/students/:studentId`, held)],
  [`${LEAVE_SCHOOL}:save-error`]: [withdraw(failed('The leaving day'))],
  [`${LEAVE_SCHOOL}:done`]: [withdraw(() => new HttpResponse(null, { status: 204 }))],

  'pending-forms-compose:default': [http.get('/api/academics/forms/:formId', ({ params }) => (params.formId === DRAFT_FORM ? HttpResponse.json(draftForm()) : undefined))],
  // A printed paper's check, by a visitor who is signed out.
  'final-verify-paper:genuine': [paperCheck(() => HttpResponse.json(checkedPaper('valid')))],
  'final-verify-paper:withdrawn': [paperCheck(() => HttpResponse.json(checkedPaper('revoked')))],
  'final-verify-paper:run-out': [paperCheck(() => HttpResponse.json({ ...checkedPaper('expired'), documentType: 'student_id_card', paperNumber: 'ID-2025-0412', holderName: 'Ethan C.' }))],
  'final-verify-paper:not-verified': [paperCheck(() => new HttpResponse(null, { status: 404 }))],
  'final-verify-paper:try-again': [paperCheck(() => new HttpResponse(null, { status: 503 }))],
  'final-verify-paper:loading': [paperCheck(held)],
  'final-inquiries-public-form:default': [
    http.get('/api/public-inquiries/:token', () => HttpResponse.json({ schoolName: SAMPLE.school.name, grades: ['1', '2', '3', '4', '5', '6', '7', '8'] })),
  ],
  'shell-settings-rooms:default': ROOMS_PAGE,
  ...PHOTO_SCENARIOS,
  ...RULES_SCENARIOS,
  // A state the person reaches by pressing a preset or typing reads the school as it is.
  ...Object.fromEntries(PREFS_STATES.flatMap((state) => Object.keys(NOTES).map((persona) => [`${PREFS}:${state}@${persona}`, prefsScenario(state, persona)]))),
  ...Object.fromEntries(['default', 'in-today', 'on-leave', 'not-marked', 'cant-sign-in', 'filtered', 'offline', 'big'].map((s) => [`${STAFF}:${s}`, []])),
  [`${STAFF}:all-in`]: staffAllIn(),
  'people-residence-residence-overview:default': [careEvening],
  'people-residence-out-passes:default': [passesAfterSix],
  [`${STAFF}:empty`]: [staffList(() => HttpResponse.json({ items: [], hasMore: false, total: 0 }))],
  [`${STAFF}:loading`]: [staffList(held)],
  [`${STAFF}:error`]: [staffList(failed('The staff list'))],
  [`${TODAY_PAGE}:loading`]: [
    http.get(`${A}/sections`, ({ request }) => (new URL(request.url).searchParams.get('view') === 'timetable' ? held() : undefined)),
    students(({ request }) => (request.headers.get('x-role-context') === 'Parent' ? held() : undefined)),
    // The accountant asks for the day's takings from today on.
    http.get('/api/finance/schools/:schoolId/payments/summary', ({ request }) => (new URL(request.url).searchParams.has('to') ? undefined : held())),
    // The days ahead, which are all the nurse's page reads.
    http.get('/api/schools/:schoolId/calendar-events', held),
  ],
  [`${TODAY_PAGE}:none-marked`]: NONE_MARKED,
  [`${TODAY_PAGE}:no-classes`]: NO_CLASSES,
  [`${TODAY_PAGE}:teaches`]: TEACHES,
  [`${TODAY_PAGE}:empty`]: QUIET_MORNING,
  [`${TODAY_PAGE}:missing`]: [
    http.get(`${A}/schools/:schoolId/residential-roll-call-alerts`, ({ request }) => {
      const q = new URL(request.url).searchParams
      const date = q.get('date')
      const session = q.get('session')
      const girls = SAMPLE_OCCUPANCY[0]!.residence
      const olivia = studentNamed('Olivia Gordon')
      if (date === TODAY) return HttpResponse.json({ date, session, absent: [], notTaken: [{ residenceId: girls.residenceId, residenceName: girls.name, residents: girls.occupied }] })
      if (date === addDays(TODAY, -1)) return HttpResponse.json({ date, session, absent: [{ residenceId: girls.residenceId, residenceName: girls.name, studentId: olivia.id, studentName: name(olivia) }], notTaken: [] })
      return HttpResponse.json({ date, session, absent: [], notTaken: [] })
    }),
  ],
  [`${TODAY_PAGE}:missing-many`]: [
    http.get(`${A}/schools/:schoolId/residential-roll-call-alerts`, ({ request }) => {
      const q = new URL(request.url).searchParams
      const date = q.get('date')
      const session = q.get('session')
      const girls = SAMPLE_OCCUPANCY[0]!.residence
      const boys = SAMPLE_OCCUPANCY[1]!.residence
      const olivia = studentNamed('Olivia Gordon')
      const grace = studentNamed('Grace Sullivan')
      const boy = SAMPLE_OCCUPANCY[1]!.rooms[0]!.beds.find((b) => b.studentId)!
      if (date === TODAY) {
        return HttpResponse.json({
          date,
          session,
          absent: [],
          notTaken: [
            { residenceId: girls.residenceId, residenceName: girls.name, residents: girls.occupied },
            { residenceId: boys.residenceId, residenceName: boys.name, residents: boys.occupied },
          ],
        })
      }
      if (date === addDays(TODAY, -1)) {
        return HttpResponse.json({
          date,
          session,
          absent: [
            { residenceId: girls.residenceId, residenceName: girls.name, studentId: olivia.id, studentName: name(olivia) },
            { residenceId: girls.residenceId, residenceName: girls.name, studentId: grace.id, studentName: name(grace) },
            { residenceId: boys.residenceId, residenceName: boys.name, studentId: boy.studentId!, studentName: boy.studentName },
          ],
          notTaken: [],
        })
      }
      return HttpResponse.json({ date, session, absent: [], notTaken: [] })
    }),
  ],
  [`${TODAY_PAGE}:missing-older`]: [
    http.get(`${A}/schools/:schoolId/residential-roll-call-alerts`, ({ request }) => {
      const q = new URL(request.url).searchParams
      const date = q.get('date')
      const session = q.get('session')
      const girls = SAMPLE_OCCUPANCY[0]!.residence
      const olivia = studentNamed('Olivia Gordon')
      if (date === addDays(TODAY, -3)) {
        return HttpResponse.json({
          date,
          session,
          absent: [{ residenceId: girls.residenceId, residenceName: girls.name, studentId: olivia.id, studentName: name(olivia) }],
          notTaken: [],
        })
      }
      return HttpResponse.json({ date, session, absent: [], notTaken: [{ residenceId: girls.residenceId, residenceName: girls.name, residents: girls.occupied }] })
    }),
  ],
  [`${TODAY_PAGE}:missing-unread`]: [
    http.get(`${A}/schools/:schoolId/residential-roll-call-alerts`, failed('Night attendance')),
  ],
  [`${TODAY_PAGE}:bus-help`]: [
    http.get(`${A}/transport/live`, () => {
      const running = tripAt(at(TODAY, '08:15'))
      return HttpResponse.json({ items: running ? [{ ...running, help: { at: at(TODAY, '08:10') } }] : [] })
    }),
  ],
  [`${TODAY_PAGE}:bus-left`]: [
    http.get(`${A}/transport/trip-checks`, ({ request }) => {
      const date = new URL(request.url).searchParams.get('date')
      if (date !== TODAY) return HttpResponse.json({ items: [] })
      const bus2 = SAMPLE_ROUTES[1]!
      return HttpResponse.json({
        items: [{ tripId: 'trip-bus2-am', routeId: bus2.routeId, direction: 'to_school', status: 'checked', leftOnBoard: [studentNamed('Ethan Carter').id] }],
      })
    }),
  ],
  [`${TODAY_PAGE}:closed`]: [
    http.get(`${A}/sections`, ({ request }) => {
      const q = new URL(request.url).searchParams
      if (q.get('view') !== 'timetable') return undefined
      return HttpResponse.json({ date: TODAY, schoolId: SAMPLE.school.id, isSchoolDay: false, bell: { bellScheduleId: null, name: null, dayType: null, source: 'class_periods' }, periods: [] })
    }),
    http.get('/api/schools/:schoolId/calendar-dates', () =>
      HttpResponse.json({
        items: [
          { date: TODAY, isInstructionalDay: false, isHoliday: true, calendarEvents: [{ eventType: 'holiday', description: 'Presidents’ Day' }] },
          { date: addDays(TODAY, 1), isInstructionalDay: true, isHoliday: false, calendarEvents: [] },
        ],
      }),
    ),
  ],
  [`${TODAY_PAGE}:home-asked`]: [
    http.get(`${A}/approvals/inbox`, () => {
      const olivia = studentNamed('Olivia Gordon')
      const path = `/academics/students/${olivia.id}/leave-requests/home-ask-1?schoolId=${SAMPLE.school.id}`
      return HttpResponse.json({
        items: [
          {
            kind: 'student_leave',
            id: 'home-ask-1',
            title: `${name(olivia)}: family leave`,
            since: at(TODAY, '07:30'),
            approve: { method: 'PATCH', path, body: { action: 'approve', version: 1 } },
            reject: { method: 'PATCH', path, body: { action: 'reject', version: 1 } },
            studentLeave: { studentId: olivia.id, studentName: name(olivia), category: 'family', fromDate: TODAY, toDate: TODAY, days: 1, requestedVia: 'guardian' },
          },
        ],
      })
    }),
    LESSONS_ONLY,
  ],
  [`${TODAY_PAGE}:not-taken`]: [
    http.get(`${A}/schools/:schoolId/residential-roll-call-alerts`, ({ request }) => {
      const q = new URL(request.url).searchParams
      const date = q.get('date')
      const session = q.get('session')
      const girls = SAMPLE_OCCUPANCY[0]!.residence
      if (date === addDays(TODAY, -1)) {
        return HttpResponse.json({
          date,
          session,
          absent: [],
          notTaken: [{ residenceId: girls.residenceId, residenceName: girls.name, residents: girls.occupied }],
        })
      }
      return HttpResponse.json({ date, session, absent: [], notTaken: [] })
    }),
  ],
  // A student's own scores read the school as it is.
  'academics-exams-my-scores:default': [],
  ['shell-today-counselor:default']: [],
  ['shell-today-counselor:offline']: [],
  ['shell-today-counselor:empty']: [http.get(`${A}/attendance/follow-ups`, () => HttpResponse.json({ schoolId: 's', date: '2027-02-10', schoolDays: [], items: [], total: 0, hasMore: false, sources: { absences: 'available', referrals: 'not_recorded', selfRequests: 'not_recorded' } }))],
  ['shell-today-counselor:loading']: [http.get(`${A}/attendance/follow-ups`, held)],
  ['shell-today-counselor:error']: [http.get(`${A}/attendance/follow-ups`, failed('Follow-ups'))],
  // Bring scores in is opened from Enter scores by its button; it reads the school as it is.
  ...Object.fromEntries(['default', 'offline'].map((st) => [`academics-classes-grading-policies:${st}`, DRAWN_GRADING])),
  'academics-classes-grading-policies:empty': [http.get(`${A}/grading-policies`, () => HttpResponse.json([]))],
  'academics-classes-grading-policies:error': [http.get(`${A}/grading-policies`, failed('Grading policies'))],
  'academics-classes-grading-policies:loading': [http.get(`${A}/grading-policies`, held)],
  'academics-classes-grading-policies:no-access': [],
  'academics-classes-marks-bring:default': [],
  // The class is drawn already; only its posts are still coming.
  'academics-classes-classroom-stream:loading': [http.get('/api/academics/sections/:sectionId/stream', held)],
  [`${STUDENT_TODAY}:default`]: [],
  // A boarder reads the school as it is: the evening routine has no read yet.
  [`${STUDENT_TODAY}:boarder`]: [],
  [`${STUDENT_TODAY}:closed`]: [
    http.get(`${A}/sections`, ({ request }) => {
      const q = new URL(request.url).searchParams
      if (q.get('view') !== 'timetable') return undefined
      const from = q.get('from') ?? TODAY
      const to = q.get('to') ?? from
      return HttpResponse.json({ schoolId: SAMPLE.school.id, from, to, scope: q.get('scope') ?? 'me', items: [], nonSchoolDates: [TODAY] })
    }),
    http.get('/api/schools/:schoolId/calendar-dates', () =>
      HttpResponse.json({
        items: [
          { date: TODAY, isInstructionalDay: false, isHoliday: true, calendarEvents: [{ eventType: 'holiday', description: 'Presidents’ Day' }] },
          { date: new Date(Date.parse(`${TODAY}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10), isInstructionalDay: true, isHoliday: false, calendarEvents: [] },
        ],
      }),
    ),
  ],
  [`${STUDENT_TODAY}:offline`]: [],
  [`${STUDENT_TODAY}:empty`]: [http.get(`${A}/classwork`, () => HttpResponse.json({ topics: [], items: [] }))],
  [`${STUDENT_TODAY}:loading`]: [http.get(`${A}/sections`, held)],
  [`${STUDENT_TODAY}:error`]: [http.get(`${A}/sections`, ({ request }) => (new URL(request.url).searchParams.get('view') === 'timetable' ? failed('Timetable')() : undefined))],
  // Reached by opening a panel, coming back or going offline; the sample school has no larger twin for `big`.
  ...Object.fromEntries(['big', 'offline', 'panel', 'returned'].map((s) => [`${TODAY_PAGE}:${s}`, []])),
  // The office's Today can't read the payments; a leader's Staff away can't read the staff summary, and the day keeps the names and marks.
  [`${TODAY_PAGE}:error`]: [
    // The accountant's list of the day's payments can't be read; the takings still can.
    http.get('/api/finance/schools/:schoolId/payments', ({ request }) => (new URL(request.url).searchParams.get('limit') === '100' ? failed('Payments')() : undefined)),
    // A parent's second child can't be read; the first still draws.
    http.get(`${A}/students/:studentId/attendance`, ({ params }) => (params.studentId === studentNamed('Anna Carter').id ? failed('Attendance')() : undefined)),
    http.get(`${A}/sections`, ({ request }) => {
      const q = new URL(request.url).searchParams
      return q.get('view') === 'timetable' && q.get('teacher') === 'me' ? failed('Timetable')() : undefined
    }),
    http.get('/api/finance/schools/:schoolId/payments/summary', ({ request }) => {
      const q = new URL(request.url).searchParams
      return q.get('from') === q.get('to') ? failed('Payments')() : undefined
    }),
    http.get('/api/staff/summary', failed('Staff')),
  ],

  [`${DRIVER}:default`]: [],
  [`${DRIVER}:before`]: [],
  [`${DRIVER}:delay`]: [],
  [`${DRIVER}:done`]: [],
  // The server serves no school closure yet, so a closed day reads the school as it is.
  [`${DRIVER}:empty`]: [],
  [`${DRIVER}:stand-in`]: [],
  [`${DRIVER}:stopped`]: [],
  // "Location isn't sending from either phone": the server's last place is 17 minutes old.
  [`${DRIVER}:error`]: [http.get(`${T}/live`, () => HttpResponse.json({ items: [tripAt(SIGNAL_LOST.driver.now, SIGNAL_LOST.driver.last)] }))],
  // The trip was read before the signal went; the places sent since don't arrive.
  [`${DRIVER}:offline`]: [http.post(`${T}/routes/:routeId/trips/:tripId/locations`, noNetwork)],
  [`${DRIVER}:loading`]: [http.get(`${T}/*`, held)],

  [`${PARENT}:default`]: [onlyEthan],
  [`${PARENT}:afternoon`]: [onlyEthan],
  [`${PARENT}:late`]: [onlyEthan],
  [`${PARENT}:not-riding`]: [onlyEthan],
  [`${PARENT}:offline`]: [onlyEthan],
  [`${PARENT}:on-board`]: [onlyEthan],
  [`${PARENT}:two-children`]: [],
  // "Last update at Maple Avenue, 8:03 AM."
  [`${PARENT}:error`]: [onlyEthan, bus(({ params }) => HttpResponse.json({ bus: childBus(String(params.studentId), SIGNAL_LOST.parent.now, tripAt(SIGNAL_LOST.parent.now, SIGNAL_LOST.parent.last)) }))],
  [`${PARENT}:no-bus`]: [onlyEthan, bus(() => HttpResponse.json({ bus: null }))],
  [`${PARENT}:loading`]: [onlyEthan, bus(held)],

  'people-transport-bus:default': [],
  'people-transport-bus:added': [],
  'people-transport-bus:error': [],
  'people-transport-bus:loading': [],
  'people-transport-bus:offline': [],
  'people-transport-vehicles:default': [],
  'people-transport-vehicles:big': [],
  'people-transport-vehicles:drop': [],
  'people-transport-vehicles:empty': [],
  'people-transport-vehicles:error': [],
  'people-transport-vehicles:loading': [],
  'people-transport-vehicles:new': [],
  'people-transport-vehicles:offline': [],
  'people-transport-vehicles:upload': [],
  'people-transport-route-detail:default': [],
  'people-transport-route-detail:afternoon': [],
  'people-transport-route-detail:big': [],
  'people-transport-route-detail:empty': [],
  'people-transport-route-detail:error': [],
  'people-transport-route-detail:loading': [],
  'people-transport-route-detail:offline': [],
  'people-transport-add-route:default': [],
  'people-transport-add-route:done': [],
  'people-transport-add-route:empty': [],
  'people-transport-add-route:error': [],
  'people-transport-add-route:offline': [],
  [`${COLLECT}:default`]: [onlyEthan],
  [`${COLLECT}:new-person`]: [onlyEthan],
  [`${COLLECT}:friend`]: [onlyEthan],
  [`${COLLECT}:sent`]: [onlyEthan],
  [`${COLLECT}:save-error`]: [onlyEthan],
  [`${COLLECT}:offline`]: [onlyEthan],
  [`${COLLECT}:empty`]: [onlyEthan, collectors(({ params }) => HttpResponse.json({
    studentId: params.studentId,
    items: ['Sarah Carter:Mother', 'Robert Carter:Father'].map((p) => {
      const [name, relationship] = p.split(':')
      return { collectorId: `col-${name}`, name, relationship, kind: 'standing', source: 'guardian', status: 'active' }
    }),
  }))],
  [`${COLLECT}:error`]: [onlyEthan, collectors(failed('The list'))],
  [`${COLLECT}:loading`]: [onlyEthan, collectors(held)],

  // The winter exam's own page: its papers read, none, refused by the server or still on the way.
  'academics-exams-exam:default': [],
  'academics-exams-exam:offline': [],
  'academics-exams-exam:empty': [examPapers(() => HttpResponse.json({ items: [], hasMore: false }))],
  'academics-exams-exam:error': [examPapers(() => HttpResponse.json({ message: 'Papers could not be read' }, { status: 500 }))],
  'academics-exams-exam:loading': [examPapers(held)],

  [`${EXAMS}:default`]: [],
  // Offline reads the school as it is; the harness cuts the signal once the page has read it.
  [`${EXAMS}:offline`]: [],
  [`${EXAMS}:big`]: [exams(({ request }) => HttpResponse.json({ items: examsFor('admin', new URL(request.url), MANY_EXAMS), hasMore: false }))],
  [`${OVERVIEW}:default`]: [],
  [`${OVERVIEW}:offline`]: [],
  [`${OVERVIEW}:empty`]: [noClassesYet],
  [`${OVERVIEW}:big`]: [sixNotTaken],
  [`${OVERVIEW}:loading`]: [overviewDay(held)],
  [`${OVERVIEW}:error`]: [overviewDay(failed('Attendance'))],
  [`${OVERVIEW}:no-access`]: [overviewDay(forbidden)],

  [`${EXAMS}:empty`]: [exams(() => HttpResponse.json({ items: [], hasMore: false }))],
  [`${EXAMS}:error`]: [exams(() => HttpResponse.json({ message: 'Exams could not be read' }, { status: 500 }))],
  [`${EXAMS}:loading`]: [exams(held)],

  [`${STUDENTS}:default`]: [],
  [`${STUDENTS}:to-fix`]: [],
  [`${STUDENTS}:enrollments`]: [],
  [`${STUDENTS}:big`]: [bigSchool],
  [`${STUDENTS}:empty`]: [students(() => HttpResponse.json({ items: [], hasMore: false, total: 0 }))],
  [`${STUDENTS}:error`]: [students(() => HttpResponse.json({ message: 'Students could not be read' }, { status: 500 }))],
  [`${STUDENTS}:no-access`]: [students(({ request }) => (ownChildren(request) ? undefined : HttpResponse.json({ message: 'Forbidden' }, { status: 403 })))],
  [`${STUDENTS}:loading`]: [students(held)],
  [`${STUDENTS}:offline`]: [savedThenOffline],

  'academics-classes-marks:check': [],
  'academics-exams-scoring-teacher:default': [],
  'academics-exams-check-marks:default': [],
  // Every sheet locked and no change waiting.
  'academics-exams-check-marks:empty': [
    checkSheets(() => HttpResponse.json({ examId: UNIT_TEST.examId, examStatus: UNIT_TEST.status, items: unitSheets('leader').map((s) => ({ ...s, state: 'locked', allowed: [] })) })),
    http.get('/api/academics/exams/:examId/score-change-requests', () => HttpResponse.json({ items: [] })),
  ],
  'academics-exams-check-marks:error': [checkSheets(() => HttpResponse.json({ message: 'Score sheets could not be read' }, { status: 500 }))],
  'academics-exams-check-marks:loading': [checkSheets(held)],
  'academics-exams-check-marks:offline': [],
  // One paper, the send-back box and the change sheet are the usual day, reached by a press.
  'academics-exams-check-marks:paper': [],
  'academics-exams-check-marks:sendback': [],
  'academics-exams-check-marks:request': [],
  'academics-exams-check-marks:no-access': [checkSheets(() => HttpResponse.json({ code: 'FORBIDDEN', message: 'Only those who check scores can open this' }, { status: 403 }))],
  'academics-exams-results:offline': [],
  'academics-exams-results:ready': [],
  'academics-exams-results:scoring': [],
  [`${SCORES}:default`]: [],
  [`${SCORES}:empty`]: [scores(() => HttpResponse.json({ items: [], hasMore: false }))],
  [`${SCORES}:done`]: [scores(({ request }) => HttpResponse.json(scoresAsked(SCIENCE_SCORES_ALL, new URL(request.url))))],
  [`${SCORES}:error`]: [scores(() => HttpResponse.json({ message: 'Scores could not be read' }, { status: 500 }))],
  [`${SCORES}:loading`]: [scores(held)],

  // The whole school's week as the design draws it.
  ...Object.fromEntries(['default', 'quicklook', 'find', 'week', 'school', 'offline'].map((state) => [`academics-timetable-whole-school:${state}`, timetableHandlers()])),
  'academics-timetable-whole-school:friday': [...timetableHandlers(), ...winterPaperHandlers()],
  'academics-timetable-whole-school:no-access': [http.get('/api/academics/sections', ({ request }) => (new URL(request.url).searchParams.get('view') === 'timetable' ? HttpResponse.json({ message: 'Forbidden' }, { status: 403 }) : undefined))],
  'academics-timetable-whole-school:big': timetableHandlers({ big: true }),
  'academics-timetable-whole-school:empty': [http.get('/api/academics/sections', ({ request }) => (new URL(request.url).searchParams.get('view') === 'timetable' ? HttpResponse.json({ date: '2027-02-10', schoolId: SAMPLE.school.id, isSchoolDay: true, bell: null, periods: [] }) : undefined))],
  'academics-timetable-whole-school:error': [http.get('/api/academics/sections', ({ request }) => (new URL(request.url).searchParams.get('view') === 'timetable' ? HttpResponse.json({ message: 'The timetable could not be read' }, { status: 500 }) : undefined))],
  'academics-timetable-whole-school:loading': [http.get('/api/academics/sections', async ({ request }) => { if (new URL(request.url).searchParams.get('view') === 'timetable') await delay('infinite') })],
  [`${COVER}:default`]: [],
  // Elena Cooper was asked at 10:48 AM and hasn't answered.
  [`${COVER}:asked`]: coverHandlers({ persona: 'admin', offers: [drawnOffer('asked')] }),
  // Elena Cooper took it at 10:48 AM.
  [`${COVER}:covered`]: coverHandlers({ persona: 'admin', offers: [drawnOffer('covered')] }),
  // Undo was pressed and Elena Cooper couldn't be told (the capture presses Undo).
  // The release changes the day's offers, so every capture starts from its own.
  get [`${COVER}:untold`]() {
    return coverHandlers({ persona: 'admin', offers: [drawnOffer('covered')], told: false })
  },
  // The sheet as it was read; the browser is offline from then on (the capture's steps turn it off).
  [`${COVER}:offline`]: [],
  // Assign was pressed and the server didn't take it (the capture presses Assign).
  [`${COVER}:save-error`]: [http.post('/api/academics/cover-offers', () => coverFails()), http.patch('/api/academics/cover-offers/:offerId', () => coverFails())],
  [`${COVER}:error`]: [http.get('/api/academics/cover-offers', ({ request }) => (new URL(request.url).searchParams.get('view') === 'free' ? coverFails() : undefined))],
  [`${COVER}:loading`]: [http.get('/api/academics/cover-offers', held)],
  [`${COVER}:no-access`]: [http.get('/api/academics/cover-offers', () => HttpResponse.json({ code: 'COVER_LEADERS_ONLY', message: 'Only leaders can arrange cover' }, { status: 403 }))],
  // Grade 8 B at 9:41 AM or later: the school's own marks are the saved roll (Owen Wright late at 9:36 AM, Simon Myers absent).
  [`${ROLL}:default`]: [],
  [`${ROLL}:alert`]: [nursesLine],
  [`${ROLL}:saved`]: [],
  [`${ROLL}:reason`]: [savedDay(TODAY, { 'Owen Wright': { status: 'late', checkInTime: '09:36' }, 'Simon Myers': { status: 'excused', excuseReason: 'sick' } }, '09:41')],
  [`${ROLL}:changing`]: [],
  // The day before, reached from the saved page's date button.
  ...Object.fromEntries(['past', 'past-changing', 'past-menu', 'past-clear-ask', 'past-cleared'].map((state) => [`${ROLL}:${state}`, [dayBefore()]])),
  [`${ROLL}:pick`]: [],
  [`${ROLL}:clear-ask`]: [],
  // February 8: nothing was saved.
  [`${ROLL}:past-blank`]: [],
  [`${ROLL}:past-blank-marked`]: [],
  [`${ROLL}:past-blank-saved`]: savesBlankDay(),
  [`${ROLL}:closed`]: [closedClass, closedDay],
  [`${ROLL}:closed-blank`]: [closedClass],
  // Math in 9 B, which nobody has marked yet.
  [`${ROLL}:period`]: [],
  // The capture cuts the network once the roll is read.
  [`${ROLL}:offline`]: [],
  [`${ROLL}:notes`]: [yesterday],
  [`${ROLL}:cancel-ask`]: [unmarked],
  [`${ROLL}:saving`]: [unmarked, saveMarks(held)],
  [`${ROLL}:save-error`]: [unmarked, saveMarks(failed('Attendance'))],
  [`${ROLL}:empty`]: [
    unmarked,
    roster(({ params }) => {
      const s = sectionById(params.sectionId)
      return s && HttpResponse.json({ ...rosterDto(s), students: [], totalCount: 0 })
    }),
  ],
  [`${ROLL}:error`]: [roster(failed('The class list'))],
  [`${ROLL}:no-access`]: [roster(forbidden), marks(forbidden)],
  [`${ROLL}:loading`]: [roster(held)],

  // The drawn list offers No classwork yet in every state that has presets.
  [`${CLASSES}:default`]: [],
  [`${CLASSES}:not-marked`]: noClasswork,
  // The approved screen draws `big` with the same 26 classes.
  [`${CLASSES}:big`]: noClasswork,
  [`${CLASSES}:to-fix`]: [],
  [`${CLASSES}:fix-confirm`]: [],
  [`${CLASSES}:fix-move`]: [],
  [`${CLASSES}:searched`]: [],
  [`${CLASSES}:no-match`]: [],
  [`${CLASSES}:grade-menu`]: [],
  [`${CLASSES}:grade-picked`]: [],
  [`${CLASSES}:offline`]: [],
  [`${CLASSES}:no-classwork`]: noClasswork,
  [`${CLASSES}:reminded`]: reminders,
  // As drawn: 42 courses with History for Grades 9 and 10, and a school that offers Grades 6 to 10.
  ['academics-curriculum-add-course:default']: [
    http.get('/api/academics/courses/code-availability', () => HttpResponse.json({ code: 'PFN', available: true })),
    http.get('/api/schools/:schoolId', () => HttpResponse.json({ ...schoolDto(), enabledGradeLevels: GRADE_LEVEL_OPTIONS.filter((o) => /^Grade ([6-9]|10)$/.test(o.label)).map((o) => o.value) })),
    http.get('/api/academics/courses', () => HttpResponse.json({ items: [HISTORY, ...Array.from({ length: 41 }, (_, i) => ({ ...courseDto(LESSONS[i % LESSONS.length]), courseId: `course-${i}`, courseCode: `C${i + 100}` }))], hasMore: false, total: 42 })),
    http.get('/api/academics/sections', () => HttpResponse.json({ items: [...SECTIONS.map((s) => s.dto), ...HISTORY_CLASSES], hasMore: false, total: SECTIONS.length + HISTORY_CLASSES.length })),
  ],
  [`${CLASSES}:empty`]: [classes(() => HttpResponse.json({ items: [], hasMore: false, total: 0 })), http.get('/api/academics/courses', () => HttpResponse.json({ items: [], hasMore: false, total: 0 }))],
  [`${CLASSES}:error`]: [classes(failed('Classes'))],
  [`${CLASSES}:no-access`]: noClasses,
  [`${CLASSES}:loading`]: [classes(held)],

  // The refund that waits and the two receipts not sent yet are in the school as it is.
  [`${PAYMENTS}:default`]: [],
  [`${PAYMENTS}:selected`]: [],
  [`${PAYMENTS}:unsent`]: [],
  [`${PAYMENTS}:waiting`]: [],
  // The capture cuts the network once the page is read.
  [`${PAYMENTS}:offline`]: [],
  // Its totals only: the approved screen draws the same three payments taken back.
  [`${PAYMENTS}:big`]: bigCounter,
  [`${PAYMENTS}:empty`]: noPayments,
  [`${PAYMENTS}:error`]: [earlierPaymentsFail],
  [`${PAYMENTS}:loading`]: [http.get(`${F}/payments`, held), http.get(`${F}/payments/summary`, held), http.get(`${F}/dashboard/summary`, held)],

  [`${FINANCE_HOME}:default`]: homeAs(DRAWN_MONEY.usual),
  [`${FINANCE_HOME}:big`]: homeAs(DRAWN_MONEY.big),
  // The capture cuts the network once the page is read.
  [`${FINANCE_HOME}:offline`]: homeAs(DRAWN_MONEY.usual),
  [`${FINANCE_HOME}:empty`]: homeEmpty,
  [`${FINANCE_HOME}:error`]: [http.get('/api/finance/schools/:schoolId/dashboard/summary', failed('This term’s figures')), homeAccounts(DRAWN_MONEY.usual), reminding],
  [`${FINANCE_HOME}:loading`]: [http.get('/api/finance/schools/:schoolId/dashboard/summary', held)],

  [`${INVOICE}:default`]: [reminding],
  [`${INVOICE}:paid`]: [invoiceAs(paidInvoice), invoicePaper('paid'), settledAccount, http.get('/api/finance/schools/:schoolId/invoices/:invoiceId/payments', () => HttpResponse.json([paidInvoicePayment()]))],
  [`${INVOICE}:voided`]: [invoiceAs(voidedInvoice), invoicePaper('voided'), settledAccount],
  // The office asked; the principal has not decided.
  [`${INVOICE}:void-asked`]: [
    reminding,
    http.get('/api/finance/schools/:schoolId/money-requests', () => HttpResponse.json({ items: [askedVoid()], hasMore: false })),
    http.get('/api/finance/schools/:schoolId/approvals', () => HttpResponse.json({ items: [{ id: askedVoid().id, kind: 'invoice_void', canDecide: false, canWithdraw: false }], truncated: false })),
  ],
  // The capture cuts the network once the bill is read.
  [`${INVOICE}:offline`]: [reminding],
  [`${INVOICE}:void-sheet`]: [reminding],
  // The void does not save, and the server says nothing about why.
  [`${INVOICE}:void-failed`]: [reminding, http.patch('/api/finance/schools/:schoolId/invoices/:invoiceId', () => new HttpResponse(null, { status: 400 }))],
  [`${INVOICE}:error`]: [reminding, http.get('/api/finance/schools/:schoolId/invoices/:invoiceId/payments', failed('Payments'))],
  [`${INVOICE}:loading`]: [http.get('/api/finance/schools/:schoolId/invoices/:invoiceId', held)],
  // The sheet opens over the receipt as the school has it; the capture cuts the network for offline.
  ['finance-payments-refund:confirm']: [],
  ['finance-payments-refund:error']: [],
  ['finance-payments-refund:offline']: [],
  ['finance-payments-refund:save-error']: [http.post('/api/finance/schools/:schoolId/payments/:paymentId/refund', () => HttpResponse.json({}, { status: 409 }))],
  // The page reads the payment once; the sheet reads it again as it opens, and that read is held.
  ['finance-payments-refund:loading']: heldSecondRead(),
  [`${RECEIPT}:default`]: [],
  // Blake's receipt, with the refund that waits: both are in the school as it is.
  [`${RECEIPT}:waiting`]: [],
  // The capture cuts the network once the receipt is read.
  [`${RECEIPT}:offline`]: [],
  [`${RECEIPT}:refunded`]: [paymentAs(refundedPayment), receiptPaper('refunded')],
  [`${RECEIPT}:voided`]: [paymentAs(voidedPayment), receiptPaper('voided'), voidedTrail, billOpenAgain],
  [`${RECEIPT}:error`]: [bounced],
  [`${RECEIPT}:loading`]: [http.get('/api/finance/payments/:paymentId/receipt', held)],
}
