/**
 * The school's moment (#717 spec §11.6, plan A2 T1). Pure, so every moment
 * and the ranking are unit-tested.
 *
 * Today ranks what is true right now and the top moment fills the card:
 *   1. attendance open: classes are still unmarked on a school day;
 *   2. attendance done: every class is marked;
 *   3. marks due: an exam's marks are not all entered. No single read gives
 *      a marks-due date and per-exam progress yet (plan §5.1), so callers
 *      never pass `marks` and the moment is never selected;
 *   4. quiet day.
 * There is no marking cutoff in the school settings, so "open" lasts until
 * every class is marked.
 */
import { encodeFilters } from '@edforge/ui'
import type { TodayAttendance } from '../hooks/useHomeData'

/** Where "See the classes" lands: Classrooms › Attendance. */
export const ATTENDANCE_BOARD_HREF = '/academics/classrooms?tab=attendance'

/** Where "N invoices not issued yet" lands: Invoices filtered to Draft, the place it names (§6.1). */
export const DRAFT_INVOICES_HREF = `/finance/invoices?filters=${encodeFilters({ status: ['draft'] })}`

/** Where "Find a student" lands: Accounts with its search focused (#777 QA A-8). */
export const FIND_A_STUDENT_HREF = '/finance/accounts?focus=search'

/** Where "Take attendance" lands: the classroom's roll. */
export const classAttendanceHref = (sectionId: string) => `/academics/classrooms/${sectionId}?tab=progress&mode=attendance`

export interface MarksProgress {
  exam: string
  entered: number
  total: number
}

export interface TodaySignals {
  attendance: Pick<TodayAttendance, 'status' | 'taken' | 'total' | 'rate'>
  marks?: MarksProgress | null
}

export type Moment =
  | { kind: 'attendance_open'; taken: number; total: number; rate: number | null }
  | { kind: 'attendance_done'; total: number; rate: number | null }
  | { kind: 'marks_due'; exam: string; entered: number; total: number }
  | { kind: 'quiet' }

export type MomentKind = Moment['kind']

const RANK: Record<MomentKind, number> = {
  attendance_open: 1,
  attendance_done: 2,
  marks_due: 3,
  quiet: 4,
}

/** Every moment that is true now, most important first; quiet only when nothing else is. */
export function rankMoments(signals: TodaySignals): Moment[] {
  const moments: Moment[] = []
  const { attendance, marks } = signals
  if (attendance.status === 'ready' && attendance.total > 0) {
    moments.push(
      attendance.taken < attendance.total
        ? { kind: 'attendance_open', taken: attendance.taken, total: attendance.total, rate: attendance.rate }
        : { kind: 'attendance_done', total: attendance.total, rate: attendance.rate },
    )
  }
  if (marks && marks.total > 0 && marks.entered < marks.total) {
    moments.push({ kind: 'marks_due', exam: marks.exam, entered: marks.entered, total: marks.total })
  }
  if (moments.length === 0) moments.push({ kind: 'quiet' })
  return moments.sort((a, b) => RANK[a.kind] - RANK[b.kind])
}

export function topMoment(signals: TodaySignals): Moment {
  return rankMoments(signals)[0]
}

/** "Usually 91%": the median of the daily rates, or null with fewer than two days. */
export function usualRate(rates: readonly number[]): number | null {
  const finite = rates.filter((r) => Number.isFinite(r)).sort((a, b) => a - b)
  if (finite.length < 2) return null
  const mid = Math.floor(finite.length / 2)
  return finite.length % 2 === 1 ? finite[mid] : (finite[mid - 1] + finite[mid]) / 2
}

/** Whether the school needs the person now: the hub sorts these first. */
export function needsYou(moment: Moment): boolean {
  return moment.kind === 'attendance_open' || moment.kind === 'marks_due'
}
