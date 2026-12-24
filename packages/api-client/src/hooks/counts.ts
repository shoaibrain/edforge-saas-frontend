/**
 * Every count a screen shows, defined once (RB-2). A screen never counts for
 * itself: Today, a list's title, a report and a badge that show the same thing
 * call the same function here. These are pure, over the server's own shapes;
 * the reads are in `useCounts.ts`.
 */
import type {
  ApprovalInboxKind,
  ApprovalInboxResponseDto,
  AttendanceOverviewResponseDto,
  DashboardSummary,
  EnrollmentSummaryDto,
  ResidenceResponseDto,
  StaffSummaryDto,
  TransportRouteResponseDto,
} from '@aibrains/shared-types'
import { known, NOT_TAKEN, OFF, UNAVAILABLE, type Figure } from './figure'

// ── People ──────────────────────────────────────────────────────────────────

/** Students enrolled this year. */
export const studentsEnrolled = (summary: Pick<EnrollmentSummaryDto, 'totalEnrolled'>): Figure => known(summary.totalEnrolled)

/**
 * Families with a child enrolled, siblings in one household counted once
 * (`familyCount`, edforge PR 2407 at 79cf99e0eb3b1cdaea1ec0919ec2f076cadf2726).
 * The server leaves the count out when it could not read it.
 */
export const familiesEnrolled = ({ familyCount }: { familyCount?: number }): Figure => (familyCount === undefined ? UNAVAILABLE : known(familyCount))

/** Staff whose employment has not ended, teaching or not, each once. */
export function staffOnStaff(summary: Pick<StaffSummaryDto, 'byRole'>): Figure {
  if (!summary.byRole) return UNAVAILABLE
  return known(Object.values(summary.byRole).reduce((sum, role) => sum + role.active, 0))
}

/** Staff not signed in today; those away on leave are among them. */
export const staffNotIn = (summary: Pick<StaffSummaryDto, 'notSignedInToday'>): Figure =>
  summary.notSignedInToday === undefined ? NOT_TAKEN : known(summary.notSignedInToday)

/** Staff away on leave today. */
export const staffAway = (summary: Pick<StaffSummaryDto, 'awayToday'>): Figure =>
  summary.awayToday === undefined ? NOT_TAKEN : known(summary.awayToday)

/** Staff signed in today. */
export function staffIn(summary: Pick<StaffSummaryDto, 'byRole' | 'notSignedInToday'>): Figure {
  const onStaff = staffOnStaff(summary)
  const out = staffNotIn(summary)
  if (onStaff.state !== 'known') return onStaff
  if (out.state !== 'known') return out
  return known(Math.max(0, onStaff.value - out.value))
}

// ── Today's attendance ──────────────────────────────────────────────────────

type Overview = Pick<AttendanceOverviewResponseDto, 'isInstructionalDay' | 'todaySummary' | 'sectionCompletion'>

export interface AttendanceToday {
  /** In school: marked in, or in late. */
  in: Figure
  /** Of those, late. */
  late: Figure
  /** Marked absent, excused or not. */
  absent: Figure
  /** In a class whose teacher has taken attendance, but with no mark yet. */
  notMarked: Figure
}

/**
 * `present` can't be added to `late`: where attendance is taken by class the
 * server already counts a late student as present. Everyone with a mark who
 * is not absent, excused or remote is in, whichever way the school takes it.
 */
export function attendanceToday(overview: Overview): AttendanceToday {
  const { totalRecorded, absent, excused, late, remote = 0 } = overview.todaySummary
  if (overview.isInstructionalDay === false || totalRecorded === 0) {
    return { in: NOT_TAKEN, late: NOT_TAKEN, absent: NOT_TAKEN, notMarked: NOT_TAKEN }
  }
  return {
    in: known(Math.max(0, totalRecorded - absent - excused - remote)),
    late: known(late),
    absent: known(absent + excused),
    notMarked: notMarked(overview.sectionCompletion),
  }
}

function notMarked(completion: Overview['sectionCompletion']): Figure {
  if (completion.unavailable) return UNAVAILABLE
  const registers = registerClasses(completion)
  if (registers === null) return UNAVAILABLE
  return known(registers.filter((s) => s.recordedCount > 0).reduce((sum, s) => sum + Math.max(0, s.studentCount - s.recordedCount), 0))
}

/** The classes that keep the daily register (homerooms), or null when the server doesn't say which do. */
function registerClasses(completion: Overview['sectionCompletion']) {
  if (completion.sections.length > 0 && completion.sections.every((s) => s.keepsDailyRegister === undefined)) return null
  return completion.sections.filter((s) => s.keepsDailyRegister === true)
}

/** Homeroom classes: the ones that keep the daily register. */
export function homeroomClasses(overview: Pick<Overview, 'sectionCompletion'>): Figure {
  if (overview.sectionCompletion.unavailable) return UNAVAILABLE
  const registers = registerClasses(overview.sectionCompletion)
  return registers === null ? UNAVAILABLE : known(registers.length)
}

// ── Money ───────────────────────────────────────────────────────────────────

export interface LateBills {
  count: Figure
  /** What is still owed on them, in the school's currency. */
  amount: Figure
}

/** Bills past their due date and not paid in full, from every year: last year's unpaid bill is still late. */
export function lateBills(summary: Partial<Pick<DashboardSummary, 'invoicesByStatus' | 'overdue' | 'truncated'>>): LateBills {
  const figure = (value: number | undefined) => (value === undefined ? UNAVAILABLE : known(value, summary.truncated === true))
  return { count: figure(summary.invoicesByStatus?.overdue), amount: figure(summary.overdue) }
}

// ── Residence and transport ─────────────────────────────────────────────────

/** Students who sleep at school: the beds taken in every open residence. */
export const boarders = (residences: ReadonlyArray<Pick<ResidenceResponseDto, 'isActive' | 'occupied'>>): Figure =>
  known(residences.filter((r) => r.isActive).reduce((sum, r) => sum + r.occupied, 0))

/** Students with a seat on a running route. */
export const riders = (routes: ReadonlyArray<Pick<TransportRouteResponseDto, 'isActive' | 'riderCount'>>): Figure =>
  known(routes.filter((r) => r.isActive).reduce((sum, r) => sum + r.riderCount, 0))

// ── Approvals ───────────────────────────────────────────────────────────────

/** The inbox's groups, in the order the panel lists them, and the server's kind for each. */
const APPROVAL_GROUPS = {
  staffLeave: 'staff_leave',
  studentLeave: 'student_leave',
  money: 'finance',
  results: 'results_publish',
} as const satisfies Record<string, ApprovalInboxKind>

export type ApprovalGroup = keyof typeof APPROVAL_GROUPS

export interface ApprovalsWaiting {
  /** The one total: the panel's title, Today's rows and the badge all say this. */
  total: Figure
  /** Only the groups this person sees; `money` is absent for a vice principal (R-9). */
  groups: Partial<Record<ApprovalGroup, Figure>>
  /** Family forms past their due date and ready to close. Nothing to approve, so outside the total. */
  formsToClose: Figure
}

/** Local copy of what the inbox gains, from edforge PR 2408 at 11719ed740daf9fde0c704ebc18bcb51f2811bd3. See `unpublished-types.test.ts`. */
type InboxCounts = Pick<ApprovalInboxResponseDto, 'counts' | 'unavailable'> & {
  /** Kinds this person never decides at this school. */
  notForCaller?: ApprovalInboxKind[]
  /** Kinds the school doesn't use. */
  switchedOff?: ApprovalInboxKind[]
}

/**
 * What waits for a decision, from the one inbox read. That read already holds
 * leave, results and money, so nothing else may be added to it. A group the
 * server couldn't read is unavailable, and the total then says it is partial.
 * One this person never decides is left out, and one the school doesn't use is
 * off: the server sends 0 for all three, and none of them is a real 0.
 */
export function approvalsWaiting(inbox: InboxCounts, { money }: { money: boolean }): ApprovalsWaiting {
  const has = (list: ApprovalInboxKind[] | undefined, kind: ApprovalInboxKind) => list?.includes(kind) === true
  const count = (kind: ApprovalInboxKind): Figure => {
    if (has(inbox.notForCaller, kind) || has(inbox.switchedOff, kind)) return OFF
    return has(inbox.unavailable, kind) ? UNAVAILABLE : known(inbox.counts[kind] ?? 0)
  }
  const groups: ApprovalsWaiting['groups'] = {}
  for (const [group, kind] of Object.entries(APPROVAL_GROUPS) as [ApprovalGroup, ApprovalInboxKind][]) {
    if (!has(inbox.notForCaller, kind) && (group !== 'money' || money)) groups[group] = count(kind)
  }
  const used = Object.values(groups).filter((f) => f.state !== 'off')
  const read = used.filter((f) => f.state === 'known')
  let total: Figure = OFF
  if (read.length > 0) total = known(read.reduce((sum, f) => sum + f.value, 0), read.length < used.length)
  else if (used.length > 0) total = UNAVAILABLE
  return { total, groups, formsToClose: count('guardian_form') }
}
