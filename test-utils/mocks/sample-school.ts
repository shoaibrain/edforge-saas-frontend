/**
 * MSW handlers that serve the US sample school (test-utils/fixtures/sample-school): the reads the
 * shell, Students, Classes, Take attendance, the staff directory and Today open with, holding the
 * figures those approved screens draw (fixtures/sample-school/drawn.ts). Module worlds (accounts,
 * residence, marks) join here as each module's screens are built against the approved design.
 *
 *   sampleSchoolHandlers()                                     the school, for a unit test
 *   sampleSchoolHandlers({ persona: 'teacher', drawn: true })  as one persona sees it, lists in the
 *                                                              order the screens draw them
 *
 * Test only: never import this from application code.
 */

import { sampleNotes, sampleNotices, sampleOfficeTalks, sampleStaffTalks, sampleSupervised, sampleTalks } from '../fixtures/sample-school/messages'
import { http, HttpResponse, type HttpHandler } from 'msw'
import { BUS_LOCATION_CONSENT_VERSION, PLATFORM_ATTENDANCE_COUNTING_POLICY } from '@aibrains/shared-types'
import type { AttendancePolicyResponseDto, DashboardSummary, ExamScoreResponseDto, Payment, SchoolConfigResponseDto, StaffAttendanceDayDto, StaffAttendanceEntryDto, TripViewDto } from '@aibrains/shared-types'
import type { StudentAccountSummary } from '@edforge/types'
import {
  classByKey,
  SAMPLE,
  academicYearDto,
  credentialDtos,
  departmentDtos,
  enrollmentDto,
  familyListItem,
  name,
  schoolDto,
  sessionPersona,
  staffDirectoryDto,
  relatedId,
  SAMPLE_PHOTO,
  staffDto,
  studentDto,
  workspaceSettingsDto,
  sectionDto,
  studentNamed,
} from '../fixtures/sample-school'
import { healthAlerts, studentAttendance, studentFamily, studentProfileDto } from '../fixtures/sample-school/student-record'
import { LEAVING_PUPIL } from '../fixtures/sample-school/leaving'
import {
  SECTIONS,
  STAFF_LEAVE,
  STAFF_LEAVE_HISTORY,
  STUDENT_LEAVE,
  EARLIER_LEAVE,
  ownLeave,
  studentLeaveQueue,
  attendanceOverview,
  calendarDate,
  classPeriodDto,
  courseDto,
  daysBetween,
  eventsOn,
  gradeMismatches,
  gradingPeriodDto,
  isSchoolDay,
  lessonList,
  noticeReaders,
  periodsOn,
  rosterDto,
  sectionAttendance, sectionAttendanceDays,
  sectionById,
  sectionsSummary,
  staffAttendanceDay,
  staffInOrder,
  staffLastSeen,
  staffLeaveBetween,
  staffSummary,
  todaySummary,
  absences,
  at,
  lates,
} from '../fixtures/sample-school/day'
import { HOLDS, sampleAbsenceTemplate, sampleAbsences, sampleTextQueue } from '../fixtures/sample-school/absence-notes'
import { MEETING_DAY, mayBook, mayCancel, meetingDays, meetingTimes, timeFor } from '../fixtures/sample-school/meetings'
import { classroomComments, classroomGradebook, classroomPosts, classroomNoticeReaders } from '../fixtures/sample-school/stream'
import { staffPapers } from '../fixtures/sample-school/papers'
import { LESSONS, LEFT_ON, MONEY_IN_FEBRUARY, MONEY_TODAY, RECEIPT_NOT_SENT, STUDENT_DAY } from '../fixtures/sample-school/drawn'
import { coverHandlers } from './sample-school-cover'
import { accountOf, daysLate, DRAWN_INVOICE, drawnAccount, EXPECTED_ACCOUNTS, expectedNotes, FAMILY_BILLS_PAID, FEES, invoiceDelivery, LATE_ACCOUNTS, LATE_INVOICES, OPEN_INVOICES, LATEST_PAPER, PAYMENTS_AUDIT, PAYMENTS_EARLIER, PAYMENTS_REVERSED, PAYMENTS_TODAY, REFUNDS_DONE, statementOf } from '../fixtures/sample-school/money'
import { boardList, boardReceipts } from '../fixtures/sample-school/notice-board'
import { DRAWN_RECEIPTS, WAITING_RECEIPT, waitingRefund } from '../fixtures/sample-school/receipts'
import { invoicePaper, receiptPaper } from './sample-papers'
import { healthDay, healthDayFor, healthMedicine } from '../fixtures/sample-school/health-room'
import { SAMPLE_OCCUPANCY, SAMPLE_RESIDENCES, SAMPLE_RESIDENCIES, passesAt, sheetFor } from '../fixtures/sample-school/residence'
import { SAMPLE_BUSES, SAMPLE_ROUTES, BUS_2_ROUTE, childBus, consentOf, tripAt, routeRiders, vehiclePapers, TRANSPORT_RULES } from '../fixtures/sample-school/transport'
import { byName, duplicateCandidates, movementsBetween, secondRecords, studentListItem, studentsListed, studentsViewOf, studentsWithClass } from '../fixtures/sample-school/students'
import { examsFor, ownProctorDuties, readsExams, setupAttention } from '../fixtures/sample-school/exams'
import { sheetRoster, EXAM_ONLY_COURSES, UNIT_CHANGE_REQUESTS, UNIT_PAPERS, UNIT_SCORES, UNIT_TEST, WINTER_EXAM, WINTER_PAPERS, unitSheets } from '../fixtures/sample-school/exam-sheets'
import { FALL_CARDS } from '../fixtures/sample-school/result-cards'
import { GRADING_POLICY, PROMOTION_RULES } from '../fixtures/sample-school/scores'
import { staffTaps, studentTaps } from '../fixtures/sample-school/gate'
import { approvalsInbox, schoolSearch } from '../fixtures/sample-school/waiting'
import { SURVEY_FORM, answersBack, noneBack, surveyForm, surveyResponses, tripForm, tripResponses } from '../fixtures/sample-school/form-answers'
import { formsList } from '../fixtures/sample-school/forms-list'

const A = '/api/academics'
const TODAY = SAMPLE.now.date

export interface SampleSchoolOptions {
  /** False where the drawn page has no family's leave request waiting (the shell's Today drawing). */
  studentLeave?: boolean
  /** Who is signed in: a teacher reads the students of their own classes, leaders also read possible second records. */
  persona?: string
  /** Lists come in the order the approved screens draw them, whatever sort the page asks for: for captures only. */
  drawn?: boolean
  /** The moment the page is read (ISO), when it isn't the school's own `now`: it decides which bus trip is running. */
  now?: string
}

function withoutStudentLeave(inbox: ReturnType<typeof approvalsInbox>) {
  const items = inbox.items.filter((i) => i.kind !== 'student_leave')
  return { ...inbox, items, total: items.length, counts: { ...inbox.counts, student_leave: 0 } }
}

function page<T>(rows: readonly T[], url: URL, fallbackLimit = 50) {
  const limit = Number(url.searchParams.get('limit') ?? fallbackLimit) || fallbackLimit
  const start = Number(url.searchParams.get('cursor') ?? 0) || 0
  const end = start + Math.max(1, limit)
  const hasMore = end < rows.length
  return { items: rows.slice(start, end), hasMore, ...(hasMore ? { lastEvaluatedKey: String(end) } : {}), total: rows.length }
}
/** One paper's or one student's scores, as the page asks for them. */
export function scoresAsked(all: readonly ExamScoreResponseDto[], url: URL) {
  const is = (key: string, value: string) => !url.searchParams.get(key) || url.searchParams.get(key) === value
  return page(all.filter((x) => is('examCourseId', x.examCourseId) && is('enrollmentId', x.enrollmentId)), url, 100)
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

export function configuration(): SchoolConfigResponseDto {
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

/**
 * The switches the approved screens take as on, each one whose data this school holds. A module's own
 * switches (residence, library) join with its data: on without it, its pages would only fail.
 */
export const SWITCHES_ON = {
  acadCoverOffers: true,
  acadInquiries: true,
  acadStudentLeave: true,
  acadGuardianForms: true,
  acadStaffSelfLeave: true,
  acadApprovalsInbox: true,
  acadCalendarEventDetail: true,
  acadFamilyCount: true,
  acadAttendanceNudge: true,
  acadLessonLog: true,
  acadPtm: true,
  acadRecordDocuments: true,
  acadResidential: true,
  acadHealthRoom: true,
  acadRollCall: true,
  acadResidenceRoomRules: true,
  acadTransport: true,
  acadBusTracking: true,
  acadCollectors: true,
  acadTransportPlanChanges: true,
  acadVehicleDocuments: true,
  acadTransportGateBoarding: true,
  acadBusAides: true,
  acadTransportRules: true,
  acadTransportHandovers: true,
  // Behind 'internal' UI flags, which also wait for the server's switch (packages/config acad-flags).
  acadSectionClosedLock: true,
  acadRegisterSections: true,
  acadSectionStaffWrite: true,
  acadAddClass: true,
  acadRollNumbers: true,
  acadSharedContacts: true,
  acadStandards: true,
  acadClassworkSchedule: true,
  acadScoreSheets: true,
  acadDevices: true,
  acadClassworkAttachments: true,
  acadTransferCertificate: true,
  acadStudentDocuments: true,
  acadStaffMessages: true,
  acadConversations: true,
  acadSystemMessages: true,
  acadAbsenceTexts: true,
  acadNotices: true,
  acadWhatsappQueue: true,
  // The classroom page's stream.
  acadClassroomStream: true,
  // Proposed for backend release 2 (edforge #2426, #2546, #2547, #2479, #2534, #2403): the approved screens draw them.
  acadExamWriters: true,
  acadLeaveReturnTime: true,
  acadEventAgenda: true,
  acadNoticeReaders: true,
  acadBusAideGaps: true,
  acadProctorDuties: true,
}
/** The switches this school holds, for a scenario that turns one more on. */
export const switchesOn = () => SWITCHES_ON
const conflict = (code: string) => HttpResponse.json({ code, message: 'Someone changed this first' }, { status: 409 })
const refused = (code: string) => HttpResponse.json({ code, message: 'Permission denied' }, { status: 403 })
/** Who the server lets read the school's money: no persona named is a test's own office reader. */
const leads = (persona?: string) => !persona || ['admin', 'principal', 'vice-principal'].includes(persona)
const readsMoney = (persona?: string) => !persona || ['admin', 'principal', 'vice-principal', 'accountant'].includes(persona)

const studentPapers = (studentId: string) => {
  const s = studentNamed('Ethan Carter')
  if (studentId !== s.id) return []
  return (['birth_certificate', 'transfer_certificate', 'photo', 'other'] as const).map((documentType, i) => ({
    documentId: `${s.id}-doc-${i}`, studentId, schoolId: SAMPLE.school.id, documentType, fileName: `${documentType}.pdf`, fileType: 'application/pdf', fileSize: 120_000,
    ...(documentType === 'other' && { documentTitle: 'Immunization record' }), status: 'ready' as const, uploadedAt: '2025-08-25T09:00:00.000Z', uploadedBy: 'system',
  }))
}

/** Every account of the school: 102 students owe, the 14 late and 88 with the activities fee not yet due. */
export const accountsSummary = (): StudentAccountSummary => ({ totalAccounts: 438, accountsWithBalance: 102, accountsFullyPaid: 336, totalOutstanding: 174080, totalPaid: 4218960, truncated: false })

/** What is owed this year by age: the late bills by their days, and the activities fee not yet due. */
export function yearMoney() {
  const bucket = (label: string, minDays: number, maxDays: number | null) => {
    const bills = LATE_INVOICES.filter((i) => daysLate(i.dueDate) >= minDays && (maxDays === null || daysLate(i.dueDate) <= maxDays))
    return { label, minDays, maxDays, count: bills.length, amount: bills.reduce((n, i) => n + i.amountDue, 0) }
  }
  return {
    outstanding: 174080, studentsOwing: 102, totalInvoiced: 4393040, totalCollected: 4218960,
    agingReport: [{ label: 'Current', minDays: 0, maxDays: 0, count: 88, amount: 30800 }, bucket('1-30', 1, 30), bucket('31-60', 31, 60), bucket('61-90', 61, 90), bucket('90+', 91, null)],
  }
}

/** The money on Today, the late invoices and this morning's payments. Every other money read belongs to the Finance screens and is not answered here. */
interface MoneyIn { total: number; payments: number }
interface Reversed { count: number; amount: number }
const NONE: Reversed = { count: 0, amount: 0 }
/** The published summary: a refunded payment is still one that came in, so `money.payments` counts it. */
export function paymentsSummaryOf(from: string, to: string, money: MoneyIn, voided = NONE, refunded = NONE) {
  return {
    schoolId: SAMPLE.school.id, from, to, completed: { count: money.payments - refunded.count, amount: money.total }, partiallyRefunded: { ...NONE, refundedAmount: 0, netAmount: 0 }, refunded, voided, pending: NONE, failed: NONE,
    netCollected: money.total, totalRefunded: refunded.amount, totalCount: money.payments + voided.count, truncated: false, generatedAt: SAMPLE.now.iso,
  }
}
const reversed = (status: Payment['status']): Reversed => {
  const rows = PAYMENTS_REVERSED.filter((p) => p.status === status)
  return { count: rows.length, amount: rows.reduce((n, p) => n + p.amount, 0) }
}
/** A day, the month from its first, or the week. */
function paymentsSummary(from: string, to: string) {
  if (from === to) return paymentsSummaryOf(from, to, from === TODAY ? MONEY_TODAY.morning : { total: 0, payments: 0 })
  if (from === `${TODAY.slice(0, 8)}01`) return paymentsSummaryOf(from, to, MONEY_IN_FEBRUARY, reversed('cancelled'), reversed('refunded'))
  if (to < `${TODAY.slice(0, 8)}01`) {
    const rows = paymentsHeld().filter((p) => p.createdAt.slice(0, 10) >= from && p.createdAt.slice(0, 10) <= to)
    const gone = rows.filter((p) => p.status === 'cancelled')
    const kept = rows.filter((p) => p.status !== 'cancelled')
    return paymentsSummaryOf(from, to, { total: kept.reduce((n, p) => n + p.amount, 0), payments: kept.length }, { count: gone.length, amount: gone.reduce((n, p) => n + p.amount, 0) })
  }
  return paymentsSummaryOf(from, to, MONEY_TODAY.week)
}
export const cashTodayOf = (total: number, paymentCount: number, byMethod: Record<string, number>) => ({ date: TODAY, total, paymentCount, byMethod, lastPaymentAt: paymentCount ? PAYMENTS_TODAY[0].paidAt : null })
const thisMorning = () => {
  const byMethod: Record<string, number> = {}
  for (const p of PAYMENTS_TODAY) byMethod[p.gateway] = (byMethod[p.gateway] ?? 0) + p.amount
  return cashTodayOf(MONEY_TODAY.morning.total, MONEY_TODAY.morning.payments, byMethod)
}
export const moneyDashboard = (cashToday: ReturnType<typeof cashTodayOf> = thisMorning()): Pick<DashboardSummary, 'invoicesByStatus' | 'overdue' | 'truncated' | 'cashToday'> => ({ invoicesByStatus: { overdue: MONEY_TODAY.late.count }, overdue: MONEY_TODAY.late.amount, truncated: false, cashToday })
/** Every payment held here, the latest first: this morning's 14, February's three taken back, and the two receipts drawn. */
export const paymentsHeld = (): Payment[] => [...PAYMENTS_TODAY, ...PAYMENTS_REVERSED, ...PAYMENTS_EARLIER, ...DRAWN_RECEIPTS.map((r) => r.payment)].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
/** Every receipt here has reached its parent, but the two Payments draws as not sent. */
function receiptDelivery(paymentId: string): object[] {
  const p = paymentsHeld().find((x) => x.id === paymentId)
  if (!p?.paidAt || DRAWN_RECEIPTS.some((r) => r.payment.id === paymentId)) return []
  const item = { kind: 'receipt', id: paymentId, deliveryKnown: true }
  if ((RECEIPT_NOT_SENT as readonly string[]).includes(p.studentName ?? '')) return [{ ...item, state: 'not_sent', messages: [] }]
  return [{ ...item, state: 'read', at: p.paidAt, messages: [{ messageId: relatedId(p.id, 'c8000000'), sentAt: p.paidAt, sentBy: p.paidBy, state: 'read', at: p.paidAt, people: [{ name: p.payerName, state: 'read', at: p.paidAt, channels: { inApp: { state: 'read', at: p.paidAt } } }] }] }]
}
const STAMPED = '2027-02-01T15:00:00.000Z'

const LEADER_PERSONAS = new Set(['admin', 'principal', 'vice-principal'])
const ownSections = () => STUDENT_DAY.map((c, i) => ({ sectionId: `own-${i + 1}`, sectionName: c.subject, courseId: `own-course-${i + 1}`, courseName: c.subject, teacherName: c.teacher }))

/** The fall term's final marks, published at its end; the winter term's are not final yet. */
const ownGrades = (studentId: string) => ({
  studentId,
  academicYearId: SAMPLE.year.id,
  gpa: null,
  grades: ownSections().slice(0, 2).map((s, i) => ({
    courseId: s.courseId, courseName: s.courseName, termId: SAMPLE.year.terms[0]!.id, isFinal: true,
    letterGrade: i === 0 ? 'A−' : 'B+', publishedAt: `2026-12-${18 - i}T17:00:00.000Z`,
  })),
})

/** The design's two assignments due tomorrow, in the student's Science and English classes. */
function dueSoon() {
  return [['Science', 'Science lab write-up'], ['English', 'English reading, chapter 7']].flatMap(([subject, title], i) => {
    const section = ownSections().find((s) => s.courseName === subject)
    return section ? [{ itemId: `due-${i + 1}`, sectionId: section.sectionId, schoolId: SAMPLE.school.id, type: 'assignment', status: 'published', title, sortOrder: i, dueDate: '2027-02-11', createdAt: STAMPED }] : []
  })
}

/** As the design's parent Today says them: Ethan in off Bus 2, Anna late. */
function childMarks() {
  return new Map(([['Ethan Carter', 'present', '08:56'], ['Anna Carter', 'late', '10:05']] as const).map(([child, status, checkInTime]) => {
    const studentId = studentNamed(child).id
    return [studentId, { id: `${studentId}-${TODAY}`, studentId, date: TODAY, status, checkInTime, createdAt: STAMPED, updatedAt: STAMPED }]
  }))
}

export function sampleSchoolHandlers({ persona, drawn = false, now = SAMPLE.now.iso, studentLeave = true }: SampleSchoolOptions = {}): HttpHandler[] {
  answersBack.none = false
  const students = SAMPLE.students
  const view = studentsViewOf(persona)
  const me = persona && persona !== 'visitor' ? sessionPersona(persona).persona : undefined
  const exits = Object.keys(LEFT_ON).length
  const family = persona === 'parent' || persona === 'student'
  let day = staffAttendanceDay()
  let trip = tripAt(now)
  let times = meetingTimes()
  let consent = me?.staffId && SAMPLE_ROUTES.some((r) => r.driverStaffId === me.staffId) ? consentOf(me.staffId) : null
  // The one student who signs in (the design's Ethan Carter) sees their own record and classes only.
  const self = persona === 'student' ? studentNamed('Ethan Carter') : null
  // His classes and homework, as he or his parents read them.
  const ethan = self ?? (persona === 'parent' ? studentNamed('Ethan Carter') : null)
  const ownChildren = self ? new Set([self.id]) : persona === 'parent' ? new Set(SAMPLE.families.find((f) => f.guardians.some((g) => g.id === me?.guardianId))?.studentIds) : null

  const studentRows = (url: URL) => {
    const include = new Set(csv(url, 'include'))
    // The second records come last: the approved list draws none of them among its rows, only behind To fix.
    const rows = [...(include.has('classSection') ? studentsWithClass(view) : studentsListed(view)).filter((s) => !ownChildren || ownChildren.has(s.id)).map((s) => studentListItem(s, view, include)), ...(view === 'leader' ? secondRecords(include) : [])]
    return drawn ? rows : url.searchParams.get('sort') === 'name' ? rows.sort(byName) : rows
  }
  const classOf = new Map(students.map((s) => [s.id, s.classId]))

  /** One person's, student's or class's day; the whole school's with scope=school. */
  const timetable = (url: URL, date: string) => {
    const q = url.searchParams
    const staffId = q.get('teacher') === 'me' ? me?.staffId ?? '' : q.get('staffId')
    const studentId = q.get('studentId') ?? self?.id
    const classId = studentId ? classOf.get(studentId) ?? '' : null
    const section = q.get('sectionId')
    const classDay = SAMPLE.classes.find((c) => c.id === q.get('classOf'))?.name
    const key = classId ? SAMPLE.classes.find((c) => c.id === classId)?.name : undefined
    const periods = periodsOn(date).filter(
      (p) =>
        (staffId === null || p.staff.some((t) => t.staffId === staffId) || p.cover?.substituteStaffId === staffId) &&
        (classId === null || p.sectionName === key) &&
        (!section || p.sectionId === section) &&
        (!classDay || p.sectionName === classDay) &&
        (q.get('cover') !== 'needed' || !!p.coverNeeded),
    )
    if (!self || studentId !== self.id) return periods
    return periods.map((p) => {
      const own = ownSections()[p.order - 1]
      return own ? { ...p, sectionId: own.sectionId, courseName: own.courseName, room: STUDENT_DAY[p.order - 1].room, staff: [], cover: null } : p
    })
  }

  const search = (find: (q: string, limit: number) => object) => ({ params, request }: { params: Record<string, unknown>; request: Request }) => {
    if (family) return refused('SEARCH_STAFF_ONLY')
    const url = new URL(request.url)
    const q = (url.searchParams.get('q') ?? '').trim()
    if (q.length < 2) return HttpResponse.json({ code: 'SEARCH_QUERY_INVALID', message: 'q must be 2 to 100 characters' }, { status: 400 })
    return HttpResponse.json({ schoolId: params.schoolId, q, groups: find(q, Number(url.searchParams.get('limit') ?? 5)) })
  }

  const tripEnded = () => HttpResponse.json({ code: 'TRANSPORT_TRIP_ENDED', message: 'This trip has ended; stop sending its location' }, { status: 409 })
  const running = (tripId: unknown) => trip?.tripId === tripId

  const reader = persona === 'parent' || persona === 'student' ? persona : null
  const colleague = !reader && me?.staffId ? { staffId: me.staffId } : null
  // The office's inbox is shared: its staff and the school's leaders read it, teachers never do.
  const answersForOffice = ['admin', 'principal', 'vp', 'vice-principal', 'staff'].includes(persona ?? '')
  const talks = reader ? sampleTalks(reader) : [...(answersForOffice ? sampleOfficeTalks() : []), ...(colleague ? sampleStaffTalks(colleague) : [])]
  const notices = sampleNotices(reader ?? 'teacher')
  const supervised = leads(persona) ? sampleSupervised() : null
  const notSupervisor = () => refused('SUPERVISION_NOT_ALLOWED')
  const dayEvents = (date: string) =>
    eventsOn(date).map(({ event, detail, proposed }, i) => ({ eventKey: `${event.eventType}.${date.replaceAll('-', '')}${String(i).padStart(2, '0')}.0`, ...event, ...detail, ...proposed, changeStamp: `${date}-${i}`, seenByMe: true }))

  return [
    // The family forms a school has sent and who answered them.
    http.get(`${A}/forms`, () => HttpResponse.json({ items: formsList() })),
    // A teacher's own send is the drawn survey; leaders and the office read the trip.
    http.get(`${A}/forms/:formId`, ({ params }) => HttpResponse.json(params.formId === SURVEY_FORM || persona === 'teacher' ? surveyForm() : tripForm())),
    http.get(`${A}/forms/:formId/responses`, ({ request }) => {
      const read = request.url.includes(SURVEY_FORM) || persona === 'teacher' ? surveyResponses : tripResponses
      const state = new URL(request.url).searchParams.get('state') ?? 'answered'
      return HttpResponse.json(answersBack.none ? noneBack(read, state) : read(state))
    }),
    ...coverHandlers({ persona }),
    http.get('/api/messages/conversations/supervised', () => (supervised ? HttpResponse.json({ items: supervised.map((t) => t.conversation) }) : notSupervisor())),
    http.get('/api/messages/conversations/supervised/:id/messages', ({ params, request }) => {
      if (!supervised) return notSupervisor()
      const talk = supervised.find((t) => t.conversation.conversationId === params.id)
      return talk ? HttpResponse.json(talk.messages) : notFound(new URL(request.url).pathname)
    }),
    http.get('/api/messages/conversations', () => (reader || colleague || answersForOffice ? HttpResponse.json({ items: talks.map((t) => t.conversation) }) : refused('FORBIDDEN'))),
    http.get('/api/messages/conversations/:id/messages', ({ params, request }) => {
      const talk = talks.find((t) => t.conversation.conversationId === params.id)
      return talk ? HttpResponse.json(talk.messages) : notFound(new URL(request.url).pathname)
    }),
    http.post('/api/messages/conversations/:id/read', () => HttpResponse.json({ lastReadSeq: 0 })),
    http.get('/api/messages/inbox', () => HttpResponse.json({ items: [] })),
    http.get('/api/messages/system/inbox', () => (reader || persona === 'teacher' || persona === 'staff' ? HttpResponse.json({ items: sampleNotes(reader ?? (persona === 'staff' ? 'staff' : 'teacher')) }) : refused('FORBIDDEN'))),
    http.post('/api/messages/system/read', () => HttpResponse.json({ read: true })),
    // Who a staff member can write to.
    http.get('/api/messages/conversations/recipients', () =>
      HttpResponse.json({ items: persona === 'parent' && ethan
          ? [{ party: { kind: 'staff', id: SAMPLE.staff.find((x) => `${x.firstName} ${x.lastName}` === 'Claire Greene')!.id }, kind: 'staff', name: 'Claire Greene', about: { studentId: ethan.id } }]
          : colleague
          ? [
              ...SAMPLE.staff.filter((x) => x.id !== colleague.staffId).map((x) => ({ party: { kind: 'staff', id: x.id }, kind: 'staff', name: `${x.firstName} ${x.lastName}`, ...(x.lastName === 'Okafor' ? { role: 'VicePrincipal' } : {}) })),
              // A teacher may also write to the families of the students they teach.
              ...(persona === 'teacher' ? SAMPLE.families.flatMap((f) => f.guardians).slice(0, 6).map((g) => ({ party: { kind: 'guardian', id: g.id }, kind: 'guardian', name: `${g.firstName} ${g.lastName}` })) : []),
            ]
          : [], hasMore: false }),
    ),
    http.get('/api/academics/notices', () => HttpResponse.json({ items: notices, count: notices.length })),
    http.get('/api/academics/notices/:id', ({ params, request }) => {
      const found = notices.find((n) => n.noticeId === params.id)
      return found ? HttpResponse.json(found) : notFound(new URL(request.url).pathname)
    }),
    http.post('/api/academics/notices/:id/acknowledge', ({ params, request }) => {
      const found = notices.find((n) => n.noticeId === params.id)
      return found ? HttpResponse.json({ ...found, acknowledgedAt: '2027-02-10T18:12:00Z' }) : notFound(new URL(request.url).pathname)
    }),
    http.get('/api/schools/:schoolId', ({ params, request }) => (params.schoolId === SAMPLE.school.id ? HttpResponse.json(schoolDto()) : notFound(new URL(request.url).pathname))),
    http.get('/api/schools/:schoolId/academic-years', () => HttpResponse.json({ items: [academicYearDto()], hasMore: false })),
    http.get('/api/schools/:schoolId/academic-years/current', () => HttpResponse.json(academicYearDto())),
    http.get('/api/schools/:schoolId/academic-years/:yearId/grading-periods', () => HttpResponse.json({ items: SAMPLE.year.terms.map(gradingPeriodDto), hasMore: false })),
    http.get('/api/schools/:schoolId/class-periods', () => HttpResponse.json({ items: SAMPLE.bell.map(classPeriodDto), hasMore: false })),
    http.get('/api/schools/:schoolId/departments', () => HttpResponse.json({ items: departmentDtos(), hasMore: false })),
    http.get('/api/schools/:schoolId/configuration', () => HttpResponse.json(configuration())),
    http.get('/api/schools/:schoolId/calendar-dates', ({ request }) => {
      const url = new URL(request.url)
      // The server takes from/to as well as startDate/endDate.
      const from = url.searchParams.get('startDate') || url.searchParams.get('from') || SAMPLE.year.startDate
      const to = url.searchParams.get('endDate') || url.searchParams.get('to') || SAMPLE.year.endDate
      return HttpResponse.json(page(daysBetween(from, to).map((d) => calendarDate(d, !family)), url, 100))
    }),
    http.get('/api/schools/:schoolId/calendar-dates/:date', ({ params }) => HttpResponse.json(calendarDate(String(params.date), !family))),
    // edforge PR 2465. How many parents have not seen a message about an event is not in it.
    http.get('/api/schools/:schoolId/calendar-dates/:date/events', ({ params }) => {
      if (family) return refused('CALENDAR_EVENTS_STAFF_ONLY')
      const date = String(params.date)
      return HttpResponse.json({ schoolId: params.schoolId, date, items: dayEvents(date) })
    }),
    // The same days in one read.
    http.get('/api/schools/:schoolId/calendar-events', ({ params, request }) => {
      if (family) return refused('CALENDAR_EVENTS_STAFF_ONLY')
      const query = new URL(request.url).searchParams
      const [from, to] = [String(query.get('from')), String(query.get('to'))]
      const items = []
      for (let at = Date.parse(`${from}T00:00:00Z`); at <= Date.parse(`${to}T00:00:00Z`); at += 86_400_000) {
        const date = new Date(at).toISOString().slice(0, 10)
        // A closed day holds its own event, as the server's calendar does.
        const closed = isSchoolDay(date) ? [] : calendarDate(date).calendarEvents.filter((e) => e.eventType !== 'non_instructional_day')
        items.push(...closed.map((e) => ({ date, eventKey: `${e.eventType}.${date.replaceAll('-', '')}00.0`, ...e })), ...dayEvents(date).map((e) => ({ date, ...e })))
      }
      return HttpResponse.json({ schoolId: params.schoolId, from, to, items })
    }),
    // edforge #2403 (proposed): Bus 3's aide is off, as the approved Today draws it.
    http.get(`${A}/transport/aide-gaps`, () => HttpResponse.json({ items: [{ routeId: 'bus-3', busLabel: 'Bus 3', provider: 'Pine Valley Coaches', coveredThisMorningBy: 'Nathan Lawson' }] })),
    // The school's colour, which its crest is drawn in.
    http.get('/api/schools/:schoolId/branding', () => HttpResponse.json({ branding: { formalName: SAMPLE.school.name, tagline: 'Learning with purpose', addressLines: ['240 Linden Street, Ridgeton, CO'], phone: '(970) 555-0145', colorPalette: { primary: '#1d3a6e' } }, urls: {} })),
    // The notice board is the leaders' and the office's; other readers fall through to their own notices.
    http.get(`${A}/notices`, () => (['admin', 'principal', 'vp', 'vice-principal', 'staff'].includes(persona ?? '') ? HttpResponse.json(boardList()) : undefined)),
    http.get(`${A}/notices/:noticeId/receipts`, ({ params }) => HttpResponse.json(boardReceipts(String(params.noticeId)))),
    http.get(`${A}/notices/:noticeId/readers`, ({ params, request }) => {
      if (family) return refused('NOTICE_READERS_STAFF_ONLY')
      const posted = classroomNoticeReaders(String(params.noticeId))
      if (posted) return HttpResponse.json(posted)
      const readers = noticeReaders(String(params.noticeId))
      return readers ? HttpResponse.json({ ...readers, requiresAck: false, read: [], notRead: [] }) : notFound(new URL(request.url).pathname)
    }),
    // Before tenants/:tenantId, which would read "my" as an id.
    http.get('/api/tenants/my/settings', ({ request }) => HttpResponse.json({ regional: workspaceSettingsDto().regional, ...(csv(new URL(request.url), 'include').includes('switches') && { featureSwitches: SWITCHES_ON }) })),
    http.get('/api/tenants/:tenantId/settings', () => HttpResponse.json(workspaceSettingsDto())),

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
      // A parent's read of their own child carries the home address and the health record, as the server sends them.
      if (s && persona === 'parent' && ownChildren?.has(s.id)) {
        const { contactInfo, medicalInfo } = studentProfileDto(s)
        // Their own child's read lists no allergy, as the record drawing does; the staff record keeps the long list for its alert states.
        return HttpResponse.json({ ...studentDto(s), ...(contactInfo && { contactInfo }), ...(medicalInfo && { medicalInfo: { ...medicalInfo, allergies: [] } }), ...(s.id === ethan?.id && { residency: 'day_scholar', homeLanguage: 'English' }) })
      }
      if (s) return HttpResponse.json(studentDto(s))
      if (view === 'leader' && params.studentId === LEAVING_PUPIL.studentId) return HttpResponse.json(LEAVING_PUPIL)
      return notFound(new URL(request.url).pathname)
    }),
    // The record: a parent or the student reads their own children's or their own; anyone else's is not found.
    http.get(`${A}/students/:studentId/profile`, ({ params, request }) => {
      const s = students.find((x) => x.id === params.studentId)
      if (!s) return notFound(new URL(request.url).pathname)
      if (ownChildren && !ownChildren.has(s.id)) return HttpResponse.json({ code: 'STUDENT_NOT_FOUND', message: 'No such student at this school' }, { status: 404 })
      return HttpResponse.json(studentProfileDto(s, { health: family || ['admin', 'principal', 'nurse'].includes(persona ?? '') }))
    }),
    http.get(`${A}/students/:studentId/family`, ({ params, request }) => {
      const s = students.find((x) => x.id === params.studentId)
      if (family) return refused('FAMILIES_STAFF_ONLY')
      return s ? HttpResponse.json(studentFamily(s)) : notFound(new URL(request.url).pathname)
    }),
    http.get(`${A}/attendance/student/:studentId`, ({ params, request }) => {
      const url = new URL(request.url)
      // As the server: another family's child reads as no days, not as an error.
      if (ownChildren && !ownChildren.has(String(params.studentId))) return HttpResponse.json([])
      return HttpResponse.json(studentAttendance(String(params.studentId), url.searchParams.get('startDate'), url.searchParams.get('endDate')))
    }),
    // The planned read: staff who look after the student, and a family for its own.
    http.get(`${A}/schools/:schoolId/health-alerts`, ({ request }) => {
      const studentId = new URL(request.url).searchParams.get('studentId')
      // The server would name Ethan Carter here. The drawing shows an alert only in Take attendance's `alert` state, which serves its own.
      if (!studentId && !family) return HttpResponse.json({ items: [] })
      return family || ['admin', 'principal', 'vice-principal', 'teacher', 'nurse'].includes(persona ?? '') ? HttpResponse.json(healthAlerts(studentId, ownChildren)) : refused('FORBIDDEN')
    }),

    http.get(`${A}/leave-requests`, ({ request }) => {
      const q = new URL(request.url).searchParams
      return HttpResponse.json({ items: studentLeaveQueue(view, { status: q.get('status'), from: q.get('from'), to: q.get('to') }) })
    }),
    http.get(`${A}/students/:studentId/leave-requests`, ({ params }) => HttpResponse.json({
      items: [...STUDENT_LEAVE, ...EARLIER_LEAVE].filter((l) => l.studentId === params.studentId),
      // A guardian is also told the child's homeroom teacher, by name only.
      ...(persona === 'parent' && ethan && params.studentId === ethan.id && { homeroomTeacherName: 'Claire Greene' }),
    })),
    // What the school told this family about Ethan.
    http.get(`${A}/health-room/family`, ({ request }) => {
      if (persona !== 'parent') return refused('FORBIDDEN')
      const asked = ethan && new URL(request.url).searchParams.get('studentId') === ethan.id
      return HttpResponse.json({ items: asked ? [{ visitId: 'aaaaaaaa-0000-4000-8000-000000000001', studentId: ethan.id, arrivedAt: '2027-02-09T20:20:00.000Z', message: 'Ethan came in short of breath after lunch. He used his inhaler, rested for twenty minutes and went back to class. He may be tired tonight.', toldAt: '2027-02-09T21:05:00.000Z', acknowledgedAt: '2027-02-10T17:48:00.000Z' }] : [] })
    }),
    http.get(`${A}/incidents/family`, ({ request }) => {
      if (persona !== 'parent') return refused('FORBIDDEN')
      const asked = ethan && new URL(request.url).searchParams.get('studentId') === ethan.id
      return HttpResponse.json({ items: asked ? [{ incidentId: 'aaaaaaaa-0000-4000-8000-000000000002', studentId: ethan.id, kind: 'care', occurredAt: '2027-01-14T19:05:00.000Z', message: 'Ethan slipped on the wet steps by the gym and scraped his elbow. The nurse cleaned it and put on a bandage. He finished the day in class.', toldAt: '2027-01-14T21:00:00.000Z', acknowledgedAt: '2027-01-14T23:30:00.000Z' }] : [] })
    }),

    http.get(`${A}/exam-duties/mine`, ({ request }) => HttpResponse.json(ownProctorDuties(persona, new URL(request.url).searchParams.get('date')))),
    // The overview drawing: three applications open, the oldest from February 6.
    http.get(`${A}/inquiries/summary`, () => HttpResponse.json({ total: 3, byStage: { new: 3 }, bySource: {}, followUpsDue: 0, oldestOpenCreatedOn: '2027-02-06', conversionRate: null })),
    http.get(`${A}/exams`, ({ request }) => (readsExams(persona) ? HttpResponse.json(page(examsFor(persona, new URL(request.url)), new URL(request.url))) : refused('FORBIDDEN'))),
    // The schedule of the winter term exams and Unit test 2 being scored are held; other exams' papers are not.
    http.get(`${A}/exams/:examId/courses`, ({ params }) => {
      if (!readsExams(persona)) return refused('FORBIDDEN')
      const papers = params.examId === UNIT_TEST.examId ? UNIT_PAPERS : params.examId === WINTER_EXAM.examId ? WINTER_PAPERS : undefined
      return papers && HttpResponse.json({ items: papers, hasMore: false })
    }),
    http.get(`${A}/exams/:examId/scores`, ({ params, request }) => {
      if (!readsExams(persona)) return refused('FORBIDDEN')
      return params.examId === UNIT_TEST.examId ? HttpResponse.json(scoresAsked(UNIT_SCORES, new URL(request.url))) : undefined
    }),
    http.get(`${A}/exams/:examId/score-sheets`, ({ params, request }) => {
      if (!readsExams(persona)) return refused('FORBIDDEN')
      const paperId = new URL(request.url).searchParams.get('examCourseId')
      const unit = params.examId === UNIT_TEST.examId
      const items = unit ? unitSheets(persona).filter((s) => !paperId || s.examCourseId === paperId) : []
      return unit || params.examId === WINTER_EXAM.examId ? HttpResponse.json({ examId: params.examId, examStatus: (unit ? UNIT_TEST : WINTER_EXAM).status, items }) : undefined
    }),
    http.get(`${A}/exams/:examId/score-change-requests`, ({ params, request }) => {
      if (!readsExams(persona)) return refused('FORBIDDEN')
      const status = new URL(request.url).searchParams.get('status')
      return params.examId === UNIT_TEST.examId ? HttpResponse.json({ items: UNIT_CHANGE_REQUESTS.filter((r) => !status || r.status === status) }) : undefined
    }),
    http.get(`${A}/grading-policies`, () => (readsExams(persona) || family ? HttpResponse.json([GRADING_POLICY]) : refused('FORBIDDEN'))),
    http.get(`${A}/promotion-rules`, () => (readsExams(persona) ? HttpResponse.json(PROMOTION_RULES) : refused('FORBIDDEN'))),
    // The exam itself. Its timetable and progress (`view`) belong to the exam's own screens and are not answered here.
    // The fall term's report cards are held; no other exam's are. Teachers read them as leaders do.
    http.get(`${A}/result-cards`, ({ request }) => {
      const url = new URL(request.url)
      // A student and a parent read published cards of their own only, one child at a time.
      const studentId = url.searchParams.get('studentId')
      if (family) return studentId && ownChildren?.has(studentId) ? HttpResponse.json(page(FALL_CARDS.filter((c) => c.studentId === studentId && c.status === 'published'), url)) : refused('FORBIDDEN')
      if (!readsExams(persona)) return refused('FORBIDDEN')
      const examId = url.searchParams.get('examId')
      // One student's record asks for their published cards.
      if (studentId && !examId) return HttpResponse.json(page(FALL_CARDS.filter((c) => c.studentId === studentId && c.status === 'published'), url))
      return examId ? HttpResponse.json(page(FALL_CARDS.filter((c) => c.examId === examId), url)) : undefined
    }),
    http.get(`${A}/exams/:examId`, ({ params, request }) => {
      if (!readsExams(persona)) return refused('FORBIDDEN')
      const url = new URL(request.url)
      const exam = !url.searchParams.has('view') && examsFor(persona, new URL(url.pathname, url)).find((e) => e.examId === params.examId)
      return exam ? HttpResponse.json(exam) : notFound(url.pathname)
    }),

    http.get(`${A}/approvals/inbox`, () => (family ? refused('FORBIDDEN') : HttpResponse.json(studentLeave ? approvalsInbox(persona, view) : withoutStudentLeave(approvalsInbox(persona, view))))),
    http.get(`${A}/schools/:schoolId/search`, search((q, limit) => schoolSearch.academics(q, limit, view))),
    http.get('/api/schools/:schoolId/search', search(schoolSearch.identity)),
    http.get('/api/finance/schools/:schoolId/search', (info) => (readsMoney(persona) ? search(schoolSearch.finance)(info) : refused('SEARCH_NOT_PERMITTED'))),

    http.get(`${A}/students/:studentId/sections`, ({ params, request }) => {
      if (ethan && params.studentId === ethan.id) return HttpResponse.json(ownSections())
      // His sister's homework isn't drawn: she has none here.
      if (ownChildren?.has(String(params.studentId))) return HttpResponse.json([])
      // Staff see any student's classes; the grade and the class they belong to are read from them.
      const s = family ? undefined : students.find((x) => x.id === params.studentId)
      const home = SECTIONS.find((x) => !x.dto.courseId && x.class.id === s?.classId)?.dto
      return s ? HttpResponse.json([{ studentId: s.id, currentGradeLevel: studentDto(s).currentGradeLevel, sectionId: home?.sectionId, sectionName: home?.sectionName }]) : notFound(new URL(request.url).pathname)
    }),
    // This morning's mark, for a parent's own children.
    http.get(`${A}/students/:studentId/attendance`, ({ params, request }) => {
      const url = new URL(request.url)
      const [from, to] = [url.searchParams.get('startDate'), url.searchParams.get('endDate')]
      // A parent asking for more than one day reads the child's days of the term.
      if (persona === 'parent' && ownChildren?.has(String(params.studentId)) && from && to && from !== to) {
        return HttpResponse.json({ items: studentAttendance(String(params.studentId), from, to), hasMore: false })
      }
      const mark = persona === 'parent' ? childMarks().get(String(params.studentId)) : undefined
      return mark ? HttpResponse.json({ items: [mark], hasMore: false }) : notFound(new URL(request.url).pathname)
    }),
    http.get(`${A}/students/:studentId/grades`, ({ params, request }) =>
      ethan && params.studentId === ethan.id
        ? HttpResponse.json(ownGrades(ethan.id))
        : notFound(new URL(request.url).pathname)),
    http.get(`${A}/classwork`, ({ request }) => {
      const url = new URL(request.url)
      if (!ethan) return notFound(url.pathname)
      const sectionId = url.searchParams.get('sectionId')
      return HttpResponse.json({ sectionId, topics: [], items: dueSoon().filter((i) => i.sectionId === sectionId) })
    }),
    // The counselor holds no courses:view or grades:view (edforge role-assignment.entity).
    http.get(`${A}/courses`, ({ request }) => (persona === 'counselor' ? refused('FORBIDDEN') : HttpResponse.json(page([...LESSONS.map(courseDto), ...EXAM_ONLY_COURSES], new URL(request.url), 200)))),
    http.get(`${A}/sections`, ({ request }) => {
      const url = new URL(request.url)
      const q = url.searchParams
      if (q.get('view') === 'attention') return leads(persona) ? HttpResponse.json(setupAttention()) : refused('SECTIONS_ATTENTION_LEADERS_ONLY')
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
      // The server gives a teacher only their own classes (listSections' data scope), asked or not.
      const teacherId = q.get('teacherId') ?? (persona === 'teacher' ? me?.staffId : null)
      return HttpResponse.json(page(SECTIONS.map((s) => s.dto).filter((s) => !teacherId || s.primaryTeacherId === teacherId), url, 200))
    }),
    // Before sections/:sectionId, which would read these words as an id.
    http.get(`${A}/sections/summary`, ({ request }) => onlyToday(request, () => sectionsSummary(new URL(request.url).searchParams.get('teacher') === 'me' ? me?.staffId ?? '-' : undefined))),
    http.get(`${A}/sections/grade-mismatches`, () => HttpResponse.json(gradeMismatches())),
    http.get(`${A}/sections/:sectionId/students`, ({ params, request }) => {
      const s = sectionById(params.sectionId)
      const roster = s ? rosterDto(s) : sheetRoster(String(params.sectionId))
      return roster ? HttpResponse.json(roster) : notFound(new URL(request.url).pathname)
    }),
    http.get(`${A}/sections/:sectionId/stream`, ({ params }) => HttpResponse.json({ sectionId: params.sectionId, items: params.sectionId === classByKey('8B').id ? classroomPosts(persona) : [] })),
    http.get(`${A}/sections/:sectionId/stream/:kind/:postId/comments`, ({ params }) => HttpResponse.json({ items: classroomComments(String(params.postId)) })),
    // The quizzes on the class page, read by the homeroom teacher and leaders, and shared with families.
    http.get(`${A}/grades/section/:sectionId`, ({ params, request }) =>
      params.sectionId !== classByKey('8B').id ? (sectionById(params.sectionId) ? HttpResponse.json([]) : notFound(new URL(request.url).pathname)) : family || persona === 'counselor' ? refused('FORBIDDEN') : HttpResponse.json(classroomGradebook())),
    http.get(`${A}/grades/section/:sectionId/shares`, ({ params, request }) => {
      if (persona === 'counselor') return refused('FORBIDDEN')
      // The homeroom's two quizzes went out to families the afternoon of Feb 9.
      const items = params.sectionId === classByKey('8B').id ? classroomGradebook()[0]!.assignments.map(({ assignmentId }) => ({ assignmentId, sharedAt: '2027-02-09T21:30:00.000Z' })) : []
      return sectionById(params.sectionId) ? HttpResponse.json({ items }) : notFound(new URL(request.url).pathname)
    }),
    http.get(`${A}/sections/:sectionId/lessons`, ({ params }) => {
      const s = sectionById(params.sectionId)
      return s && !family ? HttpResponse.json(lessonList(s)) : refused('FORBIDDEN')
    }),
    http.get(`${A}/sections/class-teachers`, ({ request }) => {
      const staffId = new URL(request.url).searchParams.get('staffId')
      const kept = SAMPLE.classes.filter((c) => sectionDto(c).primaryTeacherId && (!staffId || c.homeroomStaffId === staffId))
      const ids = [...new Set(kept.map((c) => c.homeroomStaffId))]
      return family
        ? refused('FORBIDDEN')
        : HttpResponse.json({
            academicYearId: SAMPLE.year.id,
            items: ids.map((id) => ({
              staffId: id,
              sections: kept.filter((c) => c.homeroomStaffId === id).map((c) => ({ sectionId: c.id, sectionName: c.name, gradeLevel: c.gradeLevel, sectionLetter: c.section || 'A' })),
            })),
          })
    }),
    http.get(`${A}/sections/:sectionId`, ({ params, request }) => {
      const s = sectionById(params.sectionId)
      return s ? HttpResponse.json(s.dto) : notFound(new URL(request.url).pathname)
    }),

    // Only the drawn record's papers are held.
    http.get(`${A}/students/:studentId/documents`, ({ params }) => HttpResponse.json({ items: studentPapers(String(params.studentId)) })),
    http.get(`${A}/staff/:staffId/documents`, ({ params }) => {
      const papers = staffPapers(String(params.staffId), persona)
      return papers ? HttpResponse.json(papers) : refused('DOCUMENT_TYPE_NOT_ALLOWED')
    }),
    http.get(`${A}/ptm`, ({ request }) => HttpResponse.json(meetingDays(persona, new URL(request.url).searchParams.get('from') ?? '2026-11-12'))),
    http.get(`${A}/ptm/:ptmId/slots`, ({ params, request }) => {
      const url = new URL(request.url)
      const teacher = url.searchParams.get('teacherUserId')
      const visible = params.ptmId === MEETING_DAY.ptmId && meetingDays(persona, MEETING_DAY.date).items.length > 0
      return visible ? HttpResponse.json({ items: times.filter((t) => !teacher || t.teacherUserId === teacher).map((t) => timeFor(t, persona)) }) : notFound(url.pathname)
    }),
    http.post(`${A}/ptm/:ptmId/slots/:slotId/:step`, async ({ params, request }) => {
      const time = times.find((t) => t.ptmId === params.ptmId && t.slotId === params.slotId)
      if (!time || (params.step !== 'book' && params.step !== 'cancel')) return notFound(new URL(request.url).pathname)
      const keep = (next: typeof time) => {
        times = times.map((t) => (t === time ? next : t))
        return HttpResponse.json(timeFor(next, persona))
      }
      const { bookedStudentId, bookedAt: _bookedAt, ...open } = time
      if (params.step === 'cancel') {
        if (!mayCancel(persona, time)) return refused('PTM_CANCEL_NOT_ALLOWED')
        return bookedStudentId ? keep({ ...open, booked: false, version: time.version + 1 }) : conflict('PTM_SLOT_NOT_BOOKED')
      }
      const { studentId } = (await request.json()) as { studentId: string }
      if (!mayBook(persona, studentId)) return refused('PTM_BOOK_NOT_ALLOWED')
      if (bookedStudentId) return conflict('PTM_SLOT_TAKEN')
      if (times.some((t) => t.teacherUserId === time.teacherUserId && t.bookedStudentId === studentId)) return conflict('PTM_ALREADY_BOOKED')
      return keep({ ...time, booked: true, bookedStudentId: studentId, bookedAt: now, version: time.version + 1 })
    }),
    // The sample school's day marks already say who came late.
    http.get(`${A}/section-attendance/student/:studentId`, () => HttpResponse.json([])),
    http.get(`${A}/section-attendance`, ({ request }) => {
      const url = new URL(request.url)
      const s = sectionById(url.searchParams.get('sectionId'))
      const from = url.searchParams.get('from')
      const to = url.searchParams.get('to')
      if (from && to) return HttpResponse.json({ sectionId: url.searchParams.get('sectionId'), schoolId: SAMPLE.school.id, from, to, dates: s ? sectionAttendanceDays(s, from, to) : [] })
      const marks = s ? sectionAttendance(s, url.searchParams.get('date') ?? TODAY) : []
      return HttpResponse.json({ items: marks, hasMore: false })
    }),
    http.get(`${A}/attendance`, ({ request }) => {
      const q = new URL(request.url).searchParams
      // Late arrivals only for a read that asks for them.
      const late = q.get('status')?.split(',').includes('late') ? lates() : []
      // Guardians' phones leave the server only when asked for.
      const out = q.get('include') === 'guardianContact' || !q.get('status') ? absences() : absences().map(({ guardianContact: _, ...r }) => r)
      return HttpResponse.json({ items: (q.get('date') ?? TODAY) === TODAY ? [...out, ...late] : [], hasMore: false })
    }),
    http.get(`${A}/attendance/policy`, () => HttpResponse.json(policy())),
    http.get(`${A}/attendance/presence-locks`, ({ request }) => HttpResponse.json({ schoolId: SAMPLE.school.id, date: new URL(request.url).searchParams.get('date') ?? TODAY, locks: [] })),
    // Who is out today; other attendance lists are not held here.
    http.get(`${A}/attendance`, ({ request }) => (new URL(request.url).searchParams.get('status')?.includes('absent') ? HttpResponse.json({ items: sampleAbsences(), hasMore: false }) : undefined)),
    // Absence notes: the school's approved note, the dry run and the text queue.
    http.get('/api/messages/guardians/absence/template', () => HttpResponse.json(sampleAbsenceTemplate())),
    http.post('/api/messages/guardians/absence', async ({ request }) => {
      const body = (await request.json()) as { studentIds: string[]; date: string }
      const names = new Map(sampleAbsences().map((a) => [a.studentId, a.studentName ?? '']))
      return HttpResponse.json({ date: body.date, recipients: body.studentIds.map((studentId) => ({ studentId, reason: HOLDS[names.get(studentId) ?? ''] })) })
    }),
    http.get('/api/messages/whatsapp/queue', () => HttpResponse.json(sampleTextQueue())),
    http.post('/api/messages/whatsapp/queue/mark', async ({ request }) => HttpResponse.json({ status: ((await request.json()) as { status: string }).status, alreadyDone: false })),
    // Absence notes: who has agreed to the text queue. One family has not.
    http.get('/api/messages/consents', ({ request }) => {
      const studentId = new URL(request.url).searchParams.get('studentId') ?? ''
      const agreed = sampleAbsences().find((x) => x.studentId === studentId)?.studentName !== 'Theo Richardson'
      return HttpResponse.json({ items: agreed ? [{ studentId, guardianId: `guardian-${studentId}`, channel: 'whatsapp', status: 'granted', coversCurrentPhone: true }] : [] })
    }),
    http.get(`${A}/attendance/overview`, ({ request }) => onlyToday(request, attendanceOverview)),
    // `view=backlog` is another answer, which this school does not hold.
    // The counselor's follow-ups: only the absences are recorded; referrals and self requests are not.
    http.get(`${A}/attendance/follow-ups`, () =>
      HttpResponse.json({
        schoolId: SAMPLE.school.id,
        date: TODAY,
        schoolDays: ['2027-02-08', '2027-02-09', TODAY],
        items: [{ studentId: studentNamed('Isaac Lawson').id, studentName: 'Isaac Lawson', gradeLevel: '10', reason: 'absent_no_note', absentDates: ['2027-02-08', '2027-02-09', TODAY], since: '2027-02-08', absentToday: true }],
        total: 1,
        hasMore: false,
        sources: { absences: 'available', referrals: 'not_recorded', selfRequests: 'not_recorded' },
      }),
    ),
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
    http.get(`${A}/schools/:schoolId/years/:yearId/enrollments`, ({ request }) => {
      const url = new URL(request.url)
      const is = (key: string, value: string) => !url.searchParams.get(key) || url.searchParams.get(key) === value
      return HttpResponse.json(page(students.map(enrollmentDto).filter((e) => is('gradeLevel', e.gradeLevel) && is('status', e.status)), url, 200))
    }),
    http.get(`${A}/schools/:schoolId/movements`, ({ params, request }) => {
      const url = new URL(request.url)
      const from = url.searchParams.get('from') ?? SAMPLE.year.startDate
      const to = url.searchParams.get('to') ?? TODAY
      const rows = movementsBetween(from, to)
      const left = rows.filter((m) => m.kind === 'exit').length
      return HttpResponse.json({ schoolId: params.schoolId, from, to, counts: { entries: rows.length - left, exits: left }, ...page(rows, url, 100) })
    }),
    http.get(`${A}/schools/:schoolId/families`, ({ request }) => HttpResponse.json(page(SAMPLE.families.map(familyListItem), new URL(request.url)))),

    // Admit finds a family by the parent's mobile.
    http.get(`${A}/schools/:schoolId/families/search`, ({ request }) => {
      const q = (new URL(request.url).searchParams.get('q') ?? '').replace(/\D/g, '')
      const items = SAMPLE.families.filter((f) => q.length >= 7 && f.guardians.some((g) => g.phone.replace(/\D/g, '').endsWith(q))).map((f) => {
        const list = familyListItem(f)
        return { family: list, children: list.children, guardians: f.guardians.map((g) => ({ ...g, students: f.studentIds.map((studentId) => ({ studentId, relationship: g.relation })) })), matchedOn: ['guardian_phone'] }
      })
      return HttpResponse.json({ items, hasMore: false, total: items.length })
    }),

    // Residence: the school's own staff read it, never a family.
    http.get(`${A}/schools/:schoolId/residences`, () => (family ? refused('PERMISSION_DENIED') : HttpResponse.json(SAMPLE_RESIDENCES))),
    http.get(`${A}/schools/:schoolId/residences/:residenceId/occupancy`, ({ params, request }) => {
      if (family) return refused('PERMISSION_DENIED')
      const found = SAMPLE_OCCUPANCY.find((h) => h.residence.residenceId === params.residenceId)
      return found ? HttpResponse.json(found) : notFound(new URL(request.url).pathname)
    }),
    http.get(`${A}/schools/:schoolId/residencies`, ({ request }) => {
      if (family) return refused('PERMISSION_DENIED')
      const q = new URL(request.url).searchParams
      const status = q.get('status') ?? 'active'
      return HttpResponse.json(SAMPLE_RESIDENCIES.filter((r) => (status === 'all' || r.status === status) && (!q.get('studentId') || r.studentId === q.get('studentId')) && (!q.get('residenceId') || r.residenceId === q.get('residenceId'))))
    }),
    http.get(`${A}/schools/:schoolId/residential-leaves`, ({ request }) => {
      if (family) return refused('PERMISSION_DENIED')
      const q = new URL(request.url).searchParams
      const status = q.get('status') ?? 'open'
      const rows = passesAt(now).filter((p) => (status === 'all' || (status === 'open' ? ['requested', 'approved', 'out'].includes(p.status) : p.status === status)) && (!q.get('studentId') || p.studentId === q.get('studentId')) && (q.get('overdue') !== 'true' || p.overdue))
      return HttpResponse.json(rows)
    }),
    http.get(`${A}/schools/:schoolId/residences/:residenceId/roll-calls/:date/:session`, ({ params, request }) => {
      if (family) return refused('PERMISSION_DENIED')
      // The approved screen is drawn part way through the count: 24 in, 9 to go.
      const sheet = sheetFor(String(params.residenceId), String(params.date), params.session as 'night', 24)
      return sheet ? HttpResponse.json(sheet) : notFound(new URL(request.url).pathname)
    }),

    // Every boarder was in, and every house took its roll call: the approved Today draws nothing here.
    http.get(`${A}/schools/:schoolId/residential-roll-call-alerts`, ({ request }) => {
      if (family) return refused('PERMISSION_DENIED')
      const q = new URL(request.url).searchParams
      return HttpResponse.json({ date: q.get('date'), session: q.get('session'), absent: [], notTaken: [] })
    }),

    // The health room: who is there this morning, and the medicine due.
    http.get(`${A}/health-room`, () => (family ? refused('PERMISSION_DENIED') : HttpResponse.json(healthDayFor(persona, TODAY)))),
    http.get(`${A}/health-room/visits/:visitId`, ({ params, request }) => {
      if (persona && !['nurse', 'admin'].includes(persona)) return refused('HEALTH_ROOM_NOT_ALLOWED')
      const { open, earlier } = healthDay(TODAY)
      const visit = [...open, ...earlier].find((v) => v.visitId === params.visitId)
      return visit ? HttpResponse.json(visit) : notFound(new URL(request.url).pathname)
    }),
    http.get(`${A}/health-room/medicine`, () => (family ? refused('PERMISSION_DENIED') : HttpResponse.json({ date: TODAY, items: healthMedicine() }))),
    http.get(`${A}/transport/rules`, () => (family ? refused('PERMISSION_DENIED') : HttpResponse.json({ schoolId: SAMPLE.school.id, rules: TRANSPORT_RULES }))),
    http.get(`${A}/transport/vehicles`, () => (family ? refused('PERMISSION_DENIED') : HttpResponse.json({ items: SAMPLE_BUSES }))),
    http.get(`${A}/transport/routes`, () => (family ? refused('PERMISSION_DENIED') : HttpResponse.json({ items: SAMPLE_ROUTES }))),
    http.get(`${A}/transport/routes/:routeId`, ({ params, request }) => {
      if (family) return refused('PERMISSION_DENIED')
      const route = SAMPLE_ROUTES.find((r) => r.routeId === params.routeId)
      return route ? HttpResponse.json(route) : notFound(new URL(request.url).pathname)
    }),
    http.get(`${A}/transport/routes/:routeId/riders`, ({ params, request }) => {
      if (family) return refused('PERMISSION_DENIED')
      const route = SAMPLE_ROUTES.find((r) => r.routeId === params.routeId)
      return route ? HttpResponse.json({ route, items: routeRiders(route.routeId) }) : notFound(new URL(request.url).pathname)
    }),
    http.get(`${A}/transport/vehicles/:vehicleId/documents`, ({ params }) => (family ? refused('PERMISSION_DENIED') : HttpResponse.json({ items: vehiclePapers(String(params.vehicleId)) }))),
    http.get(`${A}/transport/trip-checks`, () => (family ? refused('PERMISSION_DENIED') : HttpResponse.json({ items: [] }))),
    // Bus 2's trip only: Bus 1's and Bus 3's are not held, so a leader's list of the morning's trips is not whole yet.
    http.get(`${A}/transport/live`, () => (family ? refused('TRANSPORT_LIVE_SCHOOL_ONLY') : HttpResponse.json({ items: trip ? [trip] : [] }))),
    http.get(`${A}/students/:studentId/collectors`, ({ params }) =>
      HttpResponse.json({
        studentId: params.studentId,
        items: [
          { collectorId: 'col-maya', name: 'Maya Carter', relationship: 'Aunt', kind: 'standing', status: 'active' },
          { collectorId: 'col-sarah', name: 'Sarah Carter', relationship: 'Mother', kind: 'standing', source: 'guardian', status: 'active' },
          { collectorId: 'col-robert', name: 'Robert Carter', relationship: 'Father', kind: 'standing', source: 'guardian', status: 'active' },
          { collectorId: 'col-linda', name: 'Linda Carter', relationship: 'Grandmother', kind: 'standing', status: 'active' },
        ],
      }),
    ),
    http.get(`${A}/transport/students/:studentId/bus`, ({ params, request }) => {
      const id = String(params.studentId)
      if (ownChildren && !ownChildren.has(id)) return HttpResponse.json({ code: 'STUDENT_NOT_FOUND', message: 'No such student at this school' }, { status: 404 })
      const bus = childBus(id, now, trip)
      return bus ? HttpResponse.json({ bus }) : notFound(new URL(request.url).pathname)
    }),
    http.get(`${A}/transport/my-trips`, () => {
      if (!me?.staffId) return refused('TRANSPORT_NOT_STAFF')
      return HttpResponse.json({
        items: SAMPLE_ROUTES.flatMap((route) => {
          const crewRole = route.driverStaffId === me.staffId ? 'driver' : route.aideStaffId === me.staffId ? 'aide' : null
          if (!crewRole) return []
          const vehicle = SAMPLE_BUSES.find((b) => b.vehicleId === route.vehicleId)
          const running = trip?.routeId === route.routeId ? trip : null
          const studentName = new Map(SAMPLE.students.map((s) => [s.id, name(s)]))
          const first = (staffId?: string) => SAMPLE.staff.find((s) => s.id === staffId)?.firstName
          return [{
            routeId: route.routeId, routeName: route.name, vehicle: vehicle ? { vehicleId: vehicle.vehicleId, label: vehicle.label, plate: vehicle.registrationNumber } : null,
            crewRole, driverFirstName: first(route.driverStaffId), aideFirstName: first(route.aideStaffId), stops: route.stops,
            riders: routeRiders(route.routeId)
              .filter((r) => !running || !r.directions || r.directions.includes(running.direction))
              .map((r) => ({ studentId: r.studentId, name: studentName.get(r.studentId), pickupStopId: r.pickupStopId, dropStopId: r.dropStopId, ...(r.notRiding && { notRiding: r.notRiding }) })),
            trip: running,
            // Everyone whose morning stop the bus has passed is on, unless they told the school they aren't riding.
            rides: running?.direction !== 'to_school' ? [] : routeRiders(route.routeId).flatMap((r) => {
              const time = route.stops.find((stop) => stop.stopId === r.pickupStopId)?.pickupTime
              const boardedAt = time && at(SAMPLE.now.date, time)
              return boardedAt && boardedAt <= now && !r.notRiding ? [{ tripId: running.tripId, direction: running.direction, studentId: r.studentId, boardedAt }] : []
            }),
          }]
        }),
      })
    }),
    http.get(`${A}/transport/location-consent`, () => (me?.staffId ? HttpResponse.json({ consentVersion: BUS_LOCATION_CONSENT_VERSION, consent }) : refused('TRANSPORT_NOT_STAFF'))),
    http.put(`${A}/transport/location-consent`, () => {
      if (!me?.staffId) return refused('TRANSPORT_NOT_STAFF')
      consent = consentOf(me.staffId, now)
      return HttpResponse.json(consent)
    }),
    http.post(`${A}/transport/routes/:routeId/trips`, async ({ params, request }) => {
      const route = SAMPLE_ROUTES.find((r) => r.routeId === params.routeId)
      if (!route) return HttpResponse.json({ code: 'TRANSPORT_ROUTE_NOT_FOUND', message: 'No such route at this school' }, { status: 404 })
      if (!me?.staffId || route.driverStaffId !== me.staffId) return refused('TRANSPORT_NOT_ROUTE_DRIVER')
      if (!consent) return HttpResponse.json({ code: 'TRANSPORT_CONSENT_NEEDED', message: 'Agree to share your location before starting a trip' }, { status: 409 })
      if (trip) return HttpResponse.json({ code: 'TRANSPORT_TRIP_RUNNING', message: 'A trip is already running on this route; end it first' }, { status: 409 })
      const { direction } = (await request.json()) as Pick<TripViewDto, 'direction'>
      trip = { routeId: route.routeId, tripId: relatedId(route.routeId, 'b7000009'), direction, startedAt: now, vehicleId: route.vehicleId, stale: true }
      return HttpResponse.json(trip, { status: 201 })
    }),
    http.post(`${A}/transport/routes/:routeId/trips/:tripId/locations`, ({ params }) => (running(params.tripId) ? HttpResponse.json({ kept: true }) : tripEnded())),
    http.delete(`${A}/transport/routes/:routeId/trips/:tripId`, ({ params }) => {
      if (!running(params.tripId)) return tripEnded()
      if (persona !== 'admin' && me?.staffId !== BUS_2_ROUTE.driverStaffId) return refused('TRANSPORT_NOT_TRIP_DRIVER')
      trip = null
      return new HttpResponse(null, { status: 204 })
    }),

    http.get('/api/schools/:schoolId/staff', ({ request }) => HttpResponse.json(page((drawn ? staffInOrder : SAMPLE.staff).map((p) => ({ ...staffDto(p), photoUrl: SAMPLE_PHOTO })), new URL(request.url), 100))),
    // The school's colour, which its crest is drawn in.
    http.get('/api/schools/:schoolId/branding', () => HttpResponse.json({ branding: { formalName: SAMPLE.school.name, tagline: 'Learning with purpose', addressLines: ['240 Linden Street, Ridgeton, CO'], phone: '(970) 555-0145', colorPalette: { primary: '#1d3a6e' } }, urls: {} })),
    http.get('/api/schools/:schoolId/branding', () => HttpResponse.json({ branding: { formalName: SAMPLE.school.name, colorPalette: { primary: '#1d3a6e' } }, urls: {} })),
    http.get('/api/staff', ({ request }) => HttpResponse.json(page((drawn ? staffInOrder : SAMPLE.staff).map((p) => ({ ...staffDto(p), photoUrl: SAMPLE_PHOTO })), new URL(request.url), 100))),
    // Before staff/:staffId, which would read "summary" as an id.
    http.get('/api/staff/summary', () => HttpResponse.json(staffSummary())),
    // Your own leave is the list My leave draws; anyone else's is the school's month and the year before it.
    http.get('/api/staff/:staffId/leave', ({ params }) => HttpResponse.json({ items: me?.staffId && params.staffId === me.staffId ? ownLeave(me.staffId) : [...STAFF_LEAVE, ...STAFF_LEAVE_HISTORY].filter((l) => l.staffId === params.staffId), hasMore: false })),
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
    http.get('/api/academics/devices/punches', ({ request }) => {
      const q = new URL(request.url).searchParams
      const date = q.get('date') ?? TODAY
      return HttpResponse.json({ items: date !== TODAY ? [] : q.get('personType') === 'student' ? studentTaps(date) : staffTaps(date) })
    }),
    http.get('/api/users/summary', () => HttpResponse.json({ items: staffLastSeen() })),
    http.get('/api/users/:userId/display-name', ({ params }) => {
      const p = SAMPLE.personas.find((x) => x.userId === params.userId)
      return p ? HttpResponse.json({ userId: p.userId, displayName: name(p) }) : undefined
    }),
    http.get('/api/users/:userId', ({ params }) => {
      const p = SAMPLE.personas.find((x) => x.userId === params.userId)
      return p ? HttpResponse.json({ userId: p.userId, firstName: p.firstName, lastName: p.lastName, displayName: name(p), ...(p.staffId && { staffId: p.staffId }) }) : undefined
    }),

    http.get('/api/finance/schools/:schoolId/fee-structures/usage', () => (readsMoney(persona) ? HttpResponse.json({ items: FEES.map((f) => f.usage), truncated: false }) : refused('FORBIDDEN'))),
    http.get('/api/finance/schools/:schoolId/fee-structures/:feeStructureId/assignments', () => (readsMoney(persona) ? HttpResponse.json({ items: [], hasMore: false }) : refused('FORBIDDEN'))),
    http.get('/api/finance/schools/:schoolId/fee-structures', ({ request }) => (readsMoney(persona) ? HttpResponse.json(page(FEES.map((f) => f.structure), new URL(request.url), 100)) : refused('FORBIDDEN'))),
    http.get('/api/finance/schools/:schoolId/payments/summary', ({ request }) => {
      const q = new URL(request.url).searchParams
      return HttpResponse.json(paymentsSummary(q.get('from') ?? TODAY, q.get('to') ?? TODAY))
    }),
    // The year's figures are asked for by year; Today asks for the morning.
    http.get('/api/finance/schools/:schoolId/dashboard/summary', ({ request }) => HttpResponse.json({ ...moneyDashboard(), ...(new URL(request.url).searchParams.get('academicYear') ? yearMoney() : {}) })),
    // The payments the screens draw; the year's others are not held, so a question about one student, family or word is not answered.
    http.get('/api/finance/schools/:schoolId/payments', ({ request }) => {
      if (!readsMoney(persona)) return refused('FORBIDDEN')
      const url = new URL(request.url)
      const status = url.searchParams.get('status')
      return ['studentId', 'familyId', 'search'].some((k) => url.searchParams.has(k)) ? undefined : HttpResponse.json(page(paymentsHeld().filter((p) => !status || p.status === status), url))
    }),
    // The two receipts the receipt screen draws, this morning's latest, and the money decisions about them.
    http.get('/api/finance/payments/:paymentId', ({ params }) => {
      const held = paymentsHeld().find((p) => p.id === params.paymentId)
      return !readsMoney(persona) ? refused('FORBIDDEN') : held && HttpResponse.json(held)
    }),
    receiptPaper(),
    invoicePaper(),
    http.get('/api/finance/payments/:paymentId/receipt', ({ params }) => {
      const receipt = [...DRAWN_RECEIPTS.map((r) => r.receipt), LATEST_PAPER].find((r) => r.paymentId === params.paymentId)
      return !readsMoney(persona) ? refused('FORBIDDEN') : receipt && HttpResponse.json(receipt)
    }),
    // The page keeps a copy of the paper, to share and print with no connection.
    http.get('/api/finance/payments/:paymentId/receipt/pdf', () => (readsMoney(persona) ? new HttpResponse('%PDF-1.4', { headers: { 'content-type': 'application/pdf' } }) : refused('FORBIDDEN'))),
    // Asked about one paper, no message is held and none bounced, except the drawn invoice. Asked about
    // receipts, the ones the Payments list draws as unsent are not sent.
    http.get('/api/finance/schools/:schoolId/billing-messages', ({ request }) => {
      if (!readsMoney(persona)) return refused('FORBIDDEN')
      const url = new URL(request.url)
      if (url.searchParams.get('kind') === 'invoice' && csv(url, 'ids').includes(DRAWN_INVOICE.id)) return HttpResponse.json({ items: [invoiceDelivery()] })
      return HttpResponse.json({ items: url.searchParams.get('kind') === 'receipt' ? csv(url, 'ids').flatMap(receiptDelivery) : [] })
    }),
    // The counter's brothers and sisters.
    http.get(`${A}/students/:studentId/family`, ({ params }) => {
      if (!readsMoney(persona)) return refused('FORBIDDEN')
      const household = SAMPLE.families.find((f) => f.studentIds.includes(String(params.studentId)))
      if (!household) return HttpResponse.json({ family: null, siblings: [] })
      const { children, memberStudentIds: _members, ...family } = familyListItem(household)
      return HttpResponse.json({ family: { ...family, updatedAt: STAMPED }, siblings: (children ?? []).filter((c) => c.studentId !== params.studentId).map((c) => ({ studentId: c.studentId, studentName: `${c.firstName} ${c.lastName}`, gradeLevel: c.gradeLevel, status: c.status })) })
    }),
    // What the families expected today said, as written on their accounts.
    http.get('/api/finance/schools/:schoolId/collection-notes', ({ request }) => {
      if (!readsMoney(persona)) return refused('FORBIDDEN')
      const notes = expectedNotes(new URL(request.url).searchParams.get('studentId'))
      return notes.length ? HttpResponse.json({ items: notes, hasMore: false }) : undefined
    }),
    http.get('/api/finance/flags/my', () => (readsMoney(persona) ? HttpResponse.json({ switches: { finRemindSend: false, finDeliveryStatus: true } }) : refused('FORBIDDEN'))),
    // Who took back a payment. Only February's void is drawn; no other record's history is held here.
    http.get('/api/finance/schools/:schoolId/audit', ({ request }) => {
      if (!readsMoney(persona)) return refused('FORBIDDEN')
      const q = new URL(request.url).searchParams
      return q.get('entityType') === 'PAYMENT' ? HttpResponse.json({ items: PAYMENTS_AUDIT.filter((e) => e.subjectId === q.get('entityId')), hasMore: false }) : undefined
    }),
    http.get('/api/finance/schools/:schoolId/money-requests', () => (readsMoney(persona) ? HttpResponse.json({ items: [], hasMore: false }) : refused('FORBIDDEN'))),
    http.get('/api/finance/schools/:schoolId/refunds', ({ request }) => {
      if (!readsMoney(persona)) return refused('FORBIDDEN')
      const status = new URL(request.url).searchParams.get('status')
      return HttpResponse.json({ items: [waitingRefund(), ...REFUNDS_DONE].filter((r) => !status || r.status === status), hasMore: false })
    }),
    http.get('/api/finance/schools/:schoolId/approvals', () =>
      readsMoney(persona) ? HttpResponse.json({ items: [{ id: waitingRefund().id, kind: 'refund', paymentId: WAITING_RECEIPT.payment.id, canDecide: persona === 'principal', canWithdraw: persona === 'accountant' }], truncated: false }) : refused('FORBIDDEN'),
    ),
    // The late ones, asked for as late. The year's other invoices are not held, so any other question is not answered.
    http.get('/api/finance/schools/:schoolId/invoices', ({ request }) => {
      const url = new URL(request.url)
      const student = url.searchParams.get('studentId')
      // A parent reads one child's bills: what is open is what is late.
      // What is paid stands beside it, for the receipts.
      if (persona === 'parent' && student && ownChildren?.has(student)) {
        return HttpResponse.json(page([...LATE_INVOICES, ...FAMILY_BILLS_PAID.map((b) => b.invoice)].filter((i) => i.studentId === student), url))
      }
      if (!readsMoney(persona)) return refused('FORBIDDEN')
      const status = url.searchParams.get('status')
      // One student's bills are all held; of the school's, only the late ones.
      if (student && !status) return HttpResponse.json(page([...LATE_INVOICES, ...OPEN_INVOICES].filter((i) => i.studentId === student), url))
      if (status !== 'overdue') return undefined
      return HttpResponse.json(page(LATE_INVOICES.filter((i) => !student || i.studentId === student), url))
    }),
    http.get('/api/finance/schools/:schoolId/invoices/:invoiceId', ({ params }) => {
      const invoice = LATE_INVOICES.find((i) => i.id === params.invoiceId) ?? DRAWN_RECEIPTS.find((r) => r.invoice.id === params.invoiceId)?.invoice
      return !readsMoney(persona) ? refused('FORBIDDEN') : invoice && HttpResponse.json(invoice)
    }),
    http.get('/api/finance/schools/:schoolId/invoices/:invoiceId/payments', ({ params }) => {
      const paid = FAMILY_BILLS_PAID.find((b) => b.invoice.id === params.invoiceId)
      if (persona !== 'parent' || !paid || !ownChildren?.has(paid.invoice.studentId)) return undefined
      return HttpResponse.json([paid.payment])
    }),
    http.get('/api/finance/schools/:schoolId/student-accounts/:accountId/statement', ({ params, request }) => {
      if (!readsMoney(persona)) return refused('FORBIDDEN')
      const url = new URL(request.url)
      const statement = statementOf(String(params.accountId), url.searchParams.get('from') ?? '0000-00-00', url.searchParams.get('to') ?? '9999-12-31')
      return statement && HttpResponse.json(statement)
    }),
    // Ranked by lateness only: the accounts with nothing late are left out, as on the server.
    http.get('/api/finance/schools/:schoolId/student-accounts/summary', () => (readsMoney(persona) ? HttpResponse.json(accountsSummary()) : refused('FORBIDDEN'))),
    http.get('/api/finance/schools/:schoolId/student-accounts', ({ request }) => {
      if (!readsMoney(persona)) return refused('FORBIDDEN')
      const url = new URL(request.url)
      const student = url.searchParams.get('studentId')
      if (student === DRAWN_INVOICE.studentId) return HttpResponse.json({ items: [drawnAccount()], hasMore: false })
      if (student) {
        const account = accountOf(student)
        return HttpResponse.json({ items: account ? [account] : [], hasMore: false })
      }
      const sort = url.searchParams.get('sort')
      // The list with follow-up (edforge#1768) asks for the late ones by follow-up or amount. Here follow-up is days late.
      const lateView = url.searchParams.get('late') === 'true' && (sort === 'followUp' || sort === 'owed')
      if (sort !== 'daysLate' && sort !== 'overdueAmount' && !lateView) return undefined
      // Three families said they would pay today: their accounts carry that promise.
      const late = LATE_ACCOUNTS.map((a) => EXPECTED_ACCOUNTS.find((e) => e.studentId === a.studentId) ?? a)
      const rows = sort === 'daysLate' || sort === 'followUp' ? late : late.sort((a, b) => b.overdueAmount! - a.overdueAmount!)
      return HttpResponse.json({ items: rows.slice(0, Number(url.searchParams.get('limit') ?? 20)), hasMore: false })
    }),
  ]
}
