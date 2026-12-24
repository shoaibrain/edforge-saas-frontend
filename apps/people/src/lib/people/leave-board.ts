/**
 * The Leave place, as data: who is asking, who is away today, and the month
 * they fall in. A waiting request is never counted as away. No allowance and
 * no days left anywhere: the school keeps no leave policy (A9).
 */
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { addDays, covers, daysBetween, isHalfDay, isTaken, isWaiting, weekdayOf } from './leave'
import { dayNumber, type SchoolMonth } from './month'

export type LeaveState = 'wait' | 'away' | 'ok' | 'taken' | 'no' | 'cancelled'

export interface LeaveRow {
  leave: LeaveRequestResponseDto
  state: LeaveState
  /** School days it takes (half a day = 0.5). */
  days: number
}

/** More than this many waiting, and the list opens on the oldest three. */
export const MANY_WAITING = 10

/** The days the school is shut besides its weekly days off, with the calendar's name for each. */
export type Closures = ReadonlyMap<string, string | undefined>

export const leaveStart = (l: LeaveRequestResponseDto) => l.startDate.slice(0, 10)
export const leaveEnd = (l: LeaveRequestResponseDto) => l.endDate.slice(0, 10)

/** The requests still asking and the leave approved, each with its state today and the school days it takes. */
export function leaveRows(input: { leaves: readonly LeaveRequestResponseDto[]; today: string; schoolDays: readonly number[]; closures: Closures }): LeaveRow[] {
  const { today, schoolDays, closures } = input
  const days = (l: LeaveRequestResponseDto) => {
    const open = daysBetween(leaveStart(l), leaveEnd(l)).filter((d) => schoolDays.includes(weekdayOf(d)) && !closures.has(d)).length
    return isHalfDay(l.durationType) ? Math.min(open, 1) * 0.5 : open
  }
  const state = (l: LeaveRequestResponseDto): LeaveState => (isWaiting(l.status) ? 'wait' : covers(l, today) ? 'away' : leaveEnd(l) < today ? 'taken' : 'ok')
  return input.leaves.filter((l) => isWaiting(l.status) || isTaken(l.status)).map((l) => ({ leave: l, state: state(l), days: days(l) }))
}

const byName = (a: LeaveRow, b: LeaveRow) => a.leave.staffName.localeCompare(b.leave.staffName)
const byAsked = (a: LeaveRow, b: LeaveRow) => (a.leave.createdAt ?? '').localeCompare(b.leave.createdAt ?? '') || byName(a, b)
/** By the first day, then the longer leave, then the name. */
const byStart = (a: LeaveRow, b: LeaveRow) => leaveStart(a.leave).localeCompare(leaveStart(b.leave)) || leaveEnd(b.leave).localeCompare(leaveEnd(a.leave)) || byName(a, b)

/** What waits for an answer, the oldest ask first. */
export const waitingRows = (rows: readonly LeaveRow[]): LeaveRow[] => rows.filter((r) => r.state === 'wait').sort(byAsked)

export const awayRows = (rows: readonly LeaveRow[]): LeaveRow[] => rows.filter((r) => r.state === 'away').sort(byStart)

const inSpan = (r: LeaveRow, span: Pick<SchoolMonth, 'from' | 'to'>) => leaveStart(r.leave) <= span.to && leaveEnd(r.leave) >= span.from

/** The order names stand in on a day: away now, then asking (the oldest ask first), then the rest by name. */
export function dayOrder(rows: readonly LeaveRow[]): LeaveRow[] {
  const away = awayRows(rows)
  const waiting = waitingRows(rows)
  const rest = rows.filter((r) => r.state !== 'away' && r.state !== 'wait').sort(byName)
  return [...away, ...waiting, ...rest]
}

const people = (rows: readonly LeaveRow[]) => new Set(rows.map((r) => r.leave.staffId)).size

/** The line under the title: requests waiting, people away today, and people with leave this month. */
export function leaveSummary(rows: readonly LeaveRow[], month: Pick<SchoolMonth, 'from' | 'to'>): { waiting: number; awayToday: number; month: number } {
  return { waiting: waitingRows(rows).length, awayToday: people(awayRows(rows)), month: people(rows.filter((r) => inSpan(r, month))) }
}

/** `month` holds a month that isn't the current one, whole. */
export type LeaveGroup = 'week' | 'next' | 'later' | 'earlier' | 'month'

/**
 * A month's leave as a list. The current month reads from today: this week
 * (to Saturday), next week, even where it runs into the month after, later in
 * the month, and last what is over.
 */
export function leaveGroups(rows: readonly LeaveRow[], month: Pick<SchoolMonth, 'from' | 'to'>, today: string): Array<{ group: LeaveGroup; rows: LeaveRow[] }> {
  const current = month.from <= today && today <= month.to
  const saturday = addDays(today, 6 - weekdayOf(today))
  const nextSaturday = addDays(saturday, 7)
  const to = current && nextSaturday > month.to ? nextSaturday : month.to
  const groupOf = (r: LeaveRow): LeaveGroup => {
    if (!current) return 'month'
    if (leaveEnd(r.leave) < today) return 'earlier'
    if (leaveStart(r.leave) <= saturday) return 'week'
    return leaveStart(r.leave) <= nextSaturday ? 'next' : 'later'
  }
  const shown = rows.filter((r) => inSpan(r, { from: month.from, to })).sort(byStart)
  return (['week', 'next', 'later', 'earlier', 'month'] as const).map((group) => ({ group, rows: shown.filter((r) => groupOf(r) === group) })).filter((g) => g.rows.length > 0)
}

export interface MonthDay {
  day: string
  /** The day of the month in the school's calendar. */
  num: number
  inMonth: boolean
  today: boolean
  /** The weekly day off, or a holiday or closure (with its name when the calendar has one). */
  closed: false | { name?: string }
}

/** The month as weeks from Sunday, padded with the days around it. */
export function monthWeeks(month: SchoolMonth, schoolDays: readonly number[], today: string, closures: Closures): MonthDay[][] {
  const first = addDays(month.from, -weekdayOf(month.from))
  const last = addDays(month.to, 6 - weekdayOf(month.to))
  const open = new Set(schoolDays)
  const weeks: MonthDay[][] = []
  for (let day = first; day <= last; day = addDays(day, 1)) {
    if (weekdayOf(day) === 0) weeks.push([])
    const inMonth = day >= month.from && day <= month.to
    const closed = !open.has(weekdayOf(day)) || closures.has(day) ? { name: closures.get(day) } : false
    weeks[weeks.length - 1]!.push({ day, num: dayNumber(day, month.kind), inMonth, today: day === today, closed: inMonth ? closed : false })
  }
  return weeks
}
