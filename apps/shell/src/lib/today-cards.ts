/**
 * The phone's Today per role (#756 §6.1, boards T1 to T4). Pure, so the card
 * sets, their order, the omission rules and the denominators are unit-tested.
 *
 * - Each role has a fixed order of cards. The first is the brand card and is
 *   never left out: on a quiet day it says so.
 * - Any other card whose data is missing or zero is left out, and the cards
 *   after it keep their order. A card whose source does not exist yet takes
 *   `null` and so never shows (see the phase report for the backend gaps).
 * - One denominator per figure (T-1). The share present is over the students
 *   marked today: a count per student per day from the server, never a sum
 *   of classroom seats. "Classes" are the classes expected to take attendance
 *   today under the school's policy. A once-a-day school (`daily_presence`)
 *   counts the classrooms that keep the daily register, its grade sections,
 *   never its subject classrooms; when none is marked as one, the class count
 *   is not known and is not shown.
 * - A button that names a count repeats the remainder of the figure it sits
 *   under (T-3): "See the 2 classes" under "38 of 40 classes marked".
 */
import { getArchetypeAttendanceDefaults, type AttendancePolicy } from '@aibrains/shared-types'
import { examReadyToPublish } from '@edforge/types'
import { basePersona, type PhonePersona } from './phone-persona'

// ---------------------------------------------------------------------------
// Attendance: the policy and its denominators (T-1)
// ---------------------------------------------------------------------------

/**
 * The school's attendance mode with no request of its own: the school's own
 * setting (school configuration), else its archetype's default (the tenant).
 * Both come with the first wave.
 */
export function attendanceMode(schoolSetting: unknown, archetype: string | null | undefined): AttendancePolicy {
  if (schoolSetting === 'daily_presence' || schoolSetting === 'per_section_granular') return schoolSetting
  return getArchetypeAttendanceDefaults(archetype ?? undefined).mode
}

/**
 * The mode the attendance overview says it counted the day under, when it
 * says one; else the inferred one (`attendanceMode`). The server's is the
 * school's resolved policy, so it wins.
 */
export function effectiveAttendanceMode(server: unknown, inferred: AttendancePolicy): AttendancePolicy {
  return server === 'daily_presence' || server === 'per_section_granular' ? server : inferred
}

/** A classroom expected to take attendance today, as the attendance overview reports it. */
export interface TodaySection {
  sectionId: string
  name: string
  isComplete: boolean
  keepsDailyRegister?: boolean
}

export interface ClassCount {
  /** Classes whose whole roster is marked. */
  taken: number
  /** Classes expected to take attendance today under the policy. */
  total: number
  /** The classes still to mark, by name. */
  notMarked: Array<{ sectionId: string; name: string }>
}

/**
 * The classes expected to take attendance today under the school's policy.
 * Per-period schools count every classroom expected today; a once-a-day
 * school counts only the classrooms that keep the daily register. Null when
 * a once-a-day school has not marked any classroom as one: the count is then
 * not known, and the subject classrooms must not stand in for it.
 */
export function classesToday(sections: readonly TodaySection[], mode: AttendancePolicy): ClassCount | null {
  const counted = mode === 'daily_presence' ? sections.filter((s) => s.keepsDailyRegister === true) : sections
  if (counted.length === 0 && sections.length > 0) return null
  const notMarked = counted.filter((s) => !s.isComplete).map((s) => ({ sectionId: s.sectionId, name: s.name }))
  return { taken: counted.length - notMarked.length, total: counted.length, notMarked }
}

/** Students marked today out of those enrolled, and the share present among those marked. */
export interface StudentCount {
  marked: number
  enrolled: number
  /** Present among the students marked; null until someone is marked. */
  rate: number | null
  /** Students marked absent today, when the read counts them. */
  absent?: number
}

/** "92%": a whole percentage that never rounds up to 100 or down to 0. */
export function wholePercent(rate: number): number {
  const whole = Math.round(rate)
  if (whole >= 100 && rate < 100) return 99
  if (whole <= 0 && rate > 0) return 1
  return Math.min(100, Math.max(0, whole))
}

export type AttendanceCard =
  | { state: 'loading' }
  /** The school has no current school year. */
  | { state: 'no_year' }
  | { state: 'no_school'; holiday?: string | null }
  | { state: 'unavailable' }
  /** The year has no classrooms yet. */
  | { state: 'no_classes' }
  /** No classroom is expected to take attendance today and nobody is marked. */
  | { state: 'quiet' }
  | { state: 'open'; students: StudentCount | null; classes: ClassCount | null }

export interface AttendanceInput {
  status: 'loading' | 'refused' | 'failed' | 'no_school' | 'ready'
  /** The current year was read and there is none. */
  yearMissing: boolean
  /** Open classrooms in the year; null while unknown. */
  classroomsInYear: number | null
  sections: readonly TodaySection[]
  students: StudentCount | null
  mode: AttendancePolicy
}

/** The admin's and the principal's brand card. */
export function attendanceCard(input: AttendanceInput): AttendanceCard {
  // Setting up comes first: a school with no year or no classrooms has nothing else to show.
  if (input.yearMissing) return { state: 'no_year' }
  if (input.classroomsInYear === 0) return { state: 'no_classes' }
  switch (input.status) {
    case 'loading':
      return { state: 'loading' }
    case 'refused':
    case 'failed':
      return { state: 'unavailable' }
    case 'no_school':
      return { state: 'no_school' }
  }
  if (input.sections.length === 0 && !(input.students && input.students.marked > 0)) return { state: 'quiet' }
  return { state: 'open', students: input.students, classes: classesToday(input.sections, input.mode) }
}

/** The classes a "See the N classes" button names: the remainder of the classes figure; null when it names none. */
export function classesLeft(card: AttendanceCard): number | null {
  if (card.state !== 'open' || !card.classes) return null
  const left = card.classes.total - card.classes.taken
  return left > 0 ? left : null
}

// ---------------------------------------------------------------------------
// The other brand cards
// ---------------------------------------------------------------------------

export type UpNextCard =
  | { state: 'loading' }
  | { state: 'no_classes' }
  | { state: 'no_school' }
  /** Nothing left to take today. */
  | { state: 'done' }
  | {
      state: 'next'
      sectionId: string
      name: string
      subject: string | null
      room: string | null
      /** "HH:MM", when the timetable is known. */
      start: string | null
      end: string | null
      /** The class is expected to take attendance today and has not: the button takes it. */
      take: boolean
    }

export type TakePaymentCard = { state: 'loading' } | { state: 'unavailable' } | { state: 'ready'; payments: number }

// ---------------------------------------------------------------------------
// The card row
// ---------------------------------------------------------------------------

export type DeckCard =
  | { id: 'attendance'; card: AttendanceCard }
  | { id: 'fees'; collected: number; payments: number }
  | { id: 'signIns'; staff: number }
  | { id: 'exams'; results: number; exam: string | null }
  | { id: 'comingUp'; date: string; title: string }
  | { id: 'notMarked'; classes: ClassCount['notMarked'] }
  | { id: 'staffAway'; count: number }
  | { id: 'upNext'; card: UpNextCard }
  | { id: 'marks'; entered: number; total: number; exam: string; examId: string }
  | { id: 'yourDay'; classes: number; nextFree: string | null; lastEnd: string | null }
  | { id: 'yourStudents'; count: number }
  | { id: 'takePayment'; card: TakePaymentCard }
  | { id: 'collected'; amount: number; payments: number; split?: CashBankSplit | null }
  | { id: 'overdue'; amount: number; invoices: number; accountsOver30: number | null }
  | { id: 'dueWeek'; amount: number; invoices: number; accounts: number }

export type DeckId = DeckCard['id']

/** Each role's cards, in order; the first is the brand card (boards T1 to T4). */
const DECK_ORDER: Record<PhonePersona, readonly DeckId[]> = {
  admin: ['attendance', 'fees', 'signIns', 'exams', 'comingUp'],
  principal: ['attendance', 'notMarked', 'exams', 'staffAway', 'comingUp'],
  teacher: ['upNext', 'marks', 'yourDay', 'yourStudents'],
  accountant: ['takePayment', 'collected', 'overdue', 'dueWeek'],
  vp: ['attendance', 'notMarked', 'exams', 'staffAway', 'comingUp'],
  staff: ['attendance', 'notMarked', 'exams', 'staffAway', 'comingUp'],
}

/**
 * The wide band's columns where they differ from the phone's cards (P-1, round 4):
 * the strip already names the classrooms not marked, so the principal's band
 * shows today's fees in that place; "Coming up" is a panel, not a column.
 */
const WIDE_ORDER: Partial<Record<PhonePersona, readonly DeckId[]>> = {
  admin: ['attendance', 'fees', 'signIns', 'exams'],
  principal: ['attendance', 'fees', 'exams', 'staffAway'],
  vp: ['attendance', 'fees', 'exams', 'staffAway'],
  staff: ['attendance', 'fees', 'exams', 'staffAway'],
}

/** Today's collection as cash and bank (every gateway but cash: bank transfer, cheque, wallets). */
export interface CashBankSplit {
  cash: number
  bank: number
}

/**
 * The cash and bank split of today's collection (T4 "Cash · bank"), from the
 * dashboard summary's `cashToday`: today's money per gateway in the school's
 * timezone. Null unless it is for `today` and its methods add up to the
 * collected figure the card shows, so the line never disagrees with the total
 * above it (the two come from different reads). Never the summary's
 * `paymentsByGatewayAmount`: that covers the year, not today.
 */
export function cashBankSplit(
  cashToday: { date: string; byMethod: Record<string, number> } | null | undefined,
  today: string,
  collected: number,
): CashBankSplit | null {
  if (!cashToday || cashToday.date !== today || !cashToday.byMethod) return null
  const amounts = Object.entries(cashToday.byMethod).filter(([, amount]) => Number.isFinite(amount))
  const total = amounts.reduce((sum, [, amount]) => sum + amount, 0)
  if (Math.abs(total - collected) >= 0.01) return null
  const cash = amounts.reduce((sum, [method, amount]) => (method === 'cash' ? sum + amount : sum), 0)
  return { cash: roundCents(cash), bank: roundCents(total - cash) }
}

const roundCents = (n: number) => Math.round(n * 100) / 100

/** What the cards are made from. `null` or absent: not known, so the card is left out. */
export interface DeckInput {
  attendance?: AttendanceCard
  feesToday?: { collected: number; payments: number } | null
  staffCantSignIn?: number | null
  examResults?: { count: number; exam: string | null } | null
  /** The next exam or named day after today, from the school calendar (R4B-9). */
  comingUp?: { date: string; title: string } | null
  /** Staff on approved leave today, from the calendar's leave layer (R4B-9). */
  staffAway?: number | null
  upNext?: UpNextCard
  /** A teacher's marks entered for the exam with the most left (edforge#1770); null while the read is off. */
  marks?: { entered: number; total: number; exam: string; examId: string } | null
  /** The teacher's classes today, when the next free period starts and when the last class ends ("HH:MM"). */
  yourDay?: { classes: number; nextFree: string | null; lastEnd: string | null } | null
  /** The students of the teacher's own classrooms (the server scopes the students list to them). */
  yourStudents?: number | null
  takePayment?: TakePaymentCard
  collectedToday?: { amount: number; payments: number; split?: CashBankSplit | null } | null
  /** The year's overdue money and invoices; `accountsOver30` is the server's account count, null when not sent. */
  overdue?: { amount: number; invoices: number; accountsOver30: number | null } | null
  /** Open invoices falling due in the school's next seven days, not yet overdue. */
  dueThisWeek?: { amount: number; invoices: number; accounts: number } | null
}

const positive = (n: number | null | undefined): n is number => typeof n === 'number' && n > 0

function candidate(id: DeckId, input: DeckInput): DeckCard | null {
  switch (id) {
    case 'attendance':
      return { id, card: input.attendance ?? { state: 'loading' } }
    case 'upNext':
      return { id, card: input.upNext ?? { state: 'loading' } }
    case 'takePayment':
      return { id, card: input.takePayment ?? { state: 'loading' } }
    case 'fees':
      return input.feesToday && positive(input.feesToday.payments) ? { id, ...input.feesToday } : null
    case 'signIns':
      return positive(input.staffCantSignIn) ? { id, staff: input.staffCantSignIn } : null
    case 'exams':
      return input.examResults && positive(input.examResults.count) ? { id, results: input.examResults.count, exam: input.examResults.exam } : null
    case 'comingUp':
      return input.comingUp ? { id, ...input.comingUp } : null
    case 'notMarked': {
      const card = input.attendance
      const left = card?.state === 'open' ? card.classes?.notMarked ?? [] : []
      return left.length > 0 ? { id, classes: left } : null
    }
    case 'staffAway':
      return positive(input.staffAway) ? { id, count: input.staffAway } : null
    case 'marks':
      return input.marks && input.marks.total > input.marks.entered ? { id, ...input.marks } : null
    case 'yourDay':
      return input.yourDay && positive(input.yourDay.classes) ? { id, ...input.yourDay } : null
    case 'yourStudents':
      return positive(input.yourStudents) ? { id, count: input.yourStudents } : null
    case 'collected':
      return input.collectedToday && positive(input.collectedToday.amount) ? { id, ...input.collectedToday } : null
    case 'overdue':
      return input.overdue && positive(input.overdue.amount) ? { id, ...input.overdue } : null
    case 'dueWeek':
      return input.dueThisWeek && positive(input.dueThisWeek.amount) ? { id, ...input.dueThisWeek } : null
  }
}

/** The role's card row (or, `wide`, its band columns): its cards in order, the brand card always first, the rest only with data. */
export function todayDeck(persona: PhonePersona, input: DeckInput, { wide = false }: { wide?: boolean } = {}): DeckCard[] {
  const order = (wide && WIDE_ORDER[persona]) || DECK_ORDER[persona]
  return order.flatMap((id) => {
    const card = candidate(id, input)
    return card ? [card] : []
  })
}

// ---------------------------------------------------------------------------
// Needs you: one line each (T-4)
// ---------------------------------------------------------------------------

export type NeedRow =
  /** The school's classes still to mark (admin, principal), or a teacher's when there are more than two. */
  | { id: 'classes'; count: number; mine: boolean }
  /** A teacher's class still to mark, named. */
  | { id: 'classAttendance'; sectionId: string; name: string }
  | { id: 'signIns'; count: number }
  | { id: 'staffNotSignedIn'; count: number }
  | { id: 'overdueAccounts'; count: number }
  | { id: 'examResults'; count: number }
  /** Classrooms with no classwork this term (#1628 R4B-2): the school's, or a teacher's own. */
  | { id: 'noClasswork'; count: number; mine: boolean }
  | { id: 'marksLeft'; exam: string; examId: string; left: number }
  | { id: 'draftInvoices'; count: number }
  /** A freshly onboarded school's setup, the getting-started checklist as one row (S9-07): its next step. */
  | { id: 'setup'; done: number; total: number; href: string }
  /** Setup problems only the school can decide (FE#1050), listed on School setup. */
  | { id: 'setupProblems'; count: number }
  /** Student leave waiting for this person's answer (approvals inbox). */
  | { id: 'studentLeave'; count: number }
  /** Published family forms past their due date, waiting to be reviewed and closed. */
  | { id: 'guardianForms'; count: number }
  /** A kind the approvals inbox could not read: never counted as zero, never left out. */
  | { id: 'inboxUnavailable'; kinds: readonly string[] }

type NeedKind = 'setup' | 'setupProblems' | 'classes' | 'signIns' | 'overdueAccounts' | 'examResults' | 'noClasswork' | 'marksLeft' | 'draftInvoices' | 'staffNotSignedIn' | 'studentLeave' | 'guardianForms' | 'inboxUnavailable'

/** Each role's Needs you rows, in order (boards T1 to T4). */
const NEEDS_ORDER: Record<PhonePersona, readonly NeedKind[]> = {
  admin: ['setup', 'setupProblems', 'studentLeave', 'guardianForms', 'inboxUnavailable', 'classes', 'signIns', 'staffNotSignedIn', 'overdueAccounts', 'examResults', 'noClasswork'],
  principal: ['setupProblems', 'studentLeave', 'guardianForms', 'inboxUnavailable', 'classes', 'examResults', 'signIns', 'staffNotSignedIn', 'noClasswork'],
  teacher: ['studentLeave', 'inboxUnavailable', 'classes', 'noClasswork', 'marksLeft'],
  accountant: ['overdueAccounts', 'draftInvoices'],
  vp: ['setupProblems', 'studentLeave', 'guardianForms', 'inboxUnavailable', 'classes', 'examResults', 'signIns', 'staffNotSignedIn', 'noClasswork'],
  staff: ['setupProblems', 'studentLeave', 'guardianForms', 'inboxUnavailable', 'classes', 'examResults', 'signIns', 'staffNotSignedIn', 'noClasswork'],
}

/** A teacher sees each class to mark by name up to this many; more read as one count. */
const NAMED_CLASSES = 2

export interface NeedsInput {
  /** The school's classes still to mark today under its policy; null when not known. */
  classesNotMarked?: number | null
  /** A teacher's own classes still to mark today. */
  myClassesNotMarked?: Array<{ sectionId: string; name: string }> | null
  staffCantSignIn?: number | null
  /** On-staff people with no present, late or half-day mark yet today (staff summary `notSignedInToday`); null when not sent. */
  staffNotSignedIn?: number | null
  /** Student accounts more than 30 days overdue (dashboard summary `overdueAccounts.over30`). */
  overdueAccounts?: number | null
  examResults?: number | null
  /** Classrooms with no classwork this term; null when not known. A teacher's are their own. */
  noClasswork?: number | null
  marksLeft?: { exam: string; examId: string; left: number } | null
  draftInvoices?: number | null
  /** The school's setup while it is unfinished and not dismissed; null when not shown. */
  setup?: SetupProgress | null
  /** The school's open setup problems; null when not known. */
  setupProblems?: number | null
  /** Approvals inbox: student leave waiting for this person; null when unknown or the inbox is dark. */
  studentLeave?: number | null
  /** Approvals inbox: published forms past due to review and close; null when unknown or dark. */
  guardianForms?: number | null
  /** Approvals inbox kinds that could not be read. */
  inboxUnavailable?: readonly string[]
}

export function needsYouRows(persona: PhonePersona, input: NeedsInput): NeedRow[] {
  return NEEDS_ORDER[persona].flatMap((kind): NeedRow[] => {
    switch (kind) {
      case 'setup':
        return input.setup && input.setup.done < input.setup.total ? [{ id: 'setup', ...input.setup }] : []
      case 'setupProblems':
        return positive(input.setupProblems) ? [{ id: 'setupProblems', count: input.setupProblems }] : []
      case 'studentLeave':
        return positive(input.studentLeave) ? [{ id: 'studentLeave', count: input.studentLeave }] : []
      case 'guardianForms':
        return positive(input.guardianForms) ? [{ id: 'guardianForms', count: input.guardianForms }] : []
      case 'inboxUnavailable':
        return input.inboxUnavailable?.length ? [{ id: 'inboxUnavailable', kinds: input.inboxUnavailable }] : []
      case 'classes': {
        if (basePersona(persona) !== 'teacher') return positive(input.classesNotMarked) ? [{ id: 'classes', count: input.classesNotMarked, mine: false }] : []
        const mine = input.myClassesNotMarked ?? []
        if (mine.length > NAMED_CLASSES) return [{ id: 'classes', count: mine.length, mine: true }]
        return mine.map((c) => ({ id: 'classAttendance' as const, sectionId: c.sectionId, name: c.name }))
      }
      case 'signIns':
        return positive(input.staffCantSignIn) ? [{ id: 'signIns', count: input.staffCantSignIn }] : []
      case 'staffNotSignedIn':
        return positive(input.staffNotSignedIn) ? [{ id: 'staffNotSignedIn', count: input.staffNotSignedIn }] : []
      case 'overdueAccounts':
        return positive(input.overdueAccounts) ? [{ id: 'overdueAccounts', count: input.overdueAccounts }] : []
      case 'examResults':
        return positive(input.examResults) ? [{ id: 'examResults', count: input.examResults }] : []
      case 'noClasswork':
        return positive(input.noClasswork) ? [{ id: 'noClasswork', count: input.noClasswork, mine: basePersona(persona) === 'teacher' }] : []
      case 'marksLeft':
        return input.marksLeft && positive(input.marksLeft.left) ? [{ id: 'marksLeft', ...input.marksLeft }] : []
      case 'draftInvoices':
        return positive(input.draftInvoices) ? [{ id: 'draftInvoices', count: input.draftInvoices }] : []
    }
  })
}

// ---------------------------------------------------------------------------
// Setting up a school (the getting-started checklist, S9-07)
// ---------------------------------------------------------------------------

export interface SetupProgress {
  done: number
  total: number
  /** The first step not done. */
  href: string
}

export const SCHOOL_SETUP_HREF = '/settings/organization/schools/new'

/**
 * The school's setup steps that Today's own reads can check, in order: a
 * school, its year, its classrooms, students in them. `null` facts are not
 * known yet, and the row waits. Inviting the team and fee structures were
 * never checked (always open until dismissed), so they are not counted.
 */
export function setupProgress(facts: {
  hasSchool: boolean
  /** Null while the year read is answering. */
  hasYear: boolean | null
  classrooms: number | null
  students: number | null
}): SetupProgress | null {
  const noYear = facts.hasYear === false
  const steps: Array<[boolean | null, string]> = [
    [facts.hasSchool, SCHOOL_SETUP_HREF],
    [facts.hasYear, '/academics/setup/year'],
    [noYear ? false : facts.classrooms === null ? null : facts.classrooms > 0, '/academics/classrooms'],
    [noYear ? false : facts.students === null ? null : facts.students > 0, '/academics/students'],
  ]
  if (facts.hasSchool && steps.some(([done]) => done === null)) return null
  const next = steps.find(([done]) => !done)
  return { done: steps.filter(([done]) => done === true).length, total: steps.length, href: next ? next[1] : SCHOOL_SETUP_HREF }
}

// ---------------------------------------------------------------------------
// Exams and money
// ---------------------------------------------------------------------------

/** Results ready to publish: closed exams whose results are generated and still have draft cards (the Exams list's "Ready to publish"). */
export function examResultsReady(
  exams: ReadonlyArray<{ examName: string; status: string; resultGenerationStatus?: string; resultCardsDraftCount?: number }>,
): { count: number; exam: string | null } {
  const ready = exams.filter((e) => examReadyToPublish(e, e.resultCardsDraftCount))
  const names = new Set(ready.map((e) => e.examName))
  return { count: ready.length, exam: names.size === 1 ? ready[0].examName : null }
}

/** The "Due this week" card's figures from the summary's `agingDueNext7Days`; null when not sent. */
export function dueWeekOf(
  due: { count: number; accountCount: number; amount: number } | null | undefined,
): { amount: number; invoices: number; accounts: number } | null {
  return due ? { amount: due.amount, invoices: due.count, accounts: due.accountCount } : null
}

// ---------------------------------------------------------------------------
// The calendar ahead (R4B-9): Coming up and Staff away
// ---------------------------------------------------------------------------

/** The part of the school-calendar read the two cards use; `exams` and `leave` are absent without access, null when failed. */
export interface CalendarAhead {
  blocks?: ReadonlyArray<{ blockName: string; startDate: string; endDate?: string }> | null
  exams?: ReadonlyArray<{ examName: string; startDate: string; status: string }> | null
  leave?: ReadonlyArray<{ date: string; count: number }> | null
}

/**
 * The next named day after today: an exam (not a draft) or a calendar block
 * (holiday, event, monthly test). On the same day an exam comes first. Null
 * when nothing is ahead in the range read.
 */
export function comingUpOf(cal: CalendarAhead | undefined, today: string): { date: string; title: string } | null {
  if (!cal) return null
  const next: { date: string; title: string; rank: number }[] = [
    ...(cal.exams ?? []).filter((e) => e.status !== 'draft' && e.status !== 'cancelled').map((e) => ({ date: e.startDate.slice(0, 10), title: e.examName, rank: 0 })),
    ...(cal.blocks ?? []).map((b) => ({ date: b.startDate.slice(0, 10), title: b.blockName, rank: 1 })),
  ].filter((x) => x.date > today && x.title)
  next.sort((a, b) => a.date.localeCompare(b.date) || a.rank - b.rank)
  return next[0] ? { date: next[0].date, title: next[0].title } : null
}

/** The next upcoming day after today from the upcoming read (edforge#1770); null when none. */
export function upcomingOf(items: ReadonlyArray<{ title: string; startDate: string }> | undefined, today: string): { date: string; title: string } | null {
  const next = (items ?? []).filter((i) => i.title && i.startDate.slice(0, 10) > today).sort((a, b) => a.startDate.localeCompare(b.startDate))[0]
  return next ? { date: next.startDate.slice(0, 10), title: next.title } : null
}

/** Staff on approved leave today; null when the leave layer is not readable or its read failed. */
export function staffAwayOf(cal: CalendarAhead | undefined, today: string): number | null {
  if (!cal || !Array.isArray(cal.leave)) return null
  return cal.leave.find((d) => d.date.slice(0, 10) === today)?.count ?? 0
}

/** The name of the calendar block (a holiday, a break) that covers today, if any. */
export function holidayOf(cal: CalendarAhead | undefined, today: string): string | null {
  const block = (cal?.blocks ?? []).find((b) => b.startDate.slice(0, 10) <= today && today <= (b.endDate ?? b.startDate).slice(0, 10))
  return block?.blockName ?? null
}
