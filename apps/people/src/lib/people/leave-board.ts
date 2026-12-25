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

/** The most requests the waiting list opens on; past it the month counts people instead of naming them. */
export const MANY_WAITING = 10

/** The days the school is shut besides its weekly days off, with the calendar's name for each. */
export type Closures = ReadonlyMap<string, string | undefined>

export const leaveStart = (l: LeaveRequestResponseDto) => l.startDate.slice(0, 10)
export const leaveEnd = (l: LeaveRequestResponseDto) => l.endDate.slice(0, 10)

/** The days of a leave the school is open. */
export const openDays = (l: LeaveRequestResponseDto, schoolDays: readonly number[], closures: Closures): string[] =>
  daysBetween(leaveStart(l), leaveEnd(l)).filter((d) => schoolDays.includes(weekdayOf(d)) && !closures.has(d))

/** The requests still asking and the leave approved, each with its state today and the school days it takes. */
export function leaveRows(input: { leaves: readonly LeaveRequestResponseDto[]; today: string; schoolDays: readonly number[]; closures: Closures }): LeaveRow[] {
  const { today, schoolDays, closures } = input
  const days = (l: LeaveRequestResponseDto) => {
    const open = openDays(l, schoolDays, closures).length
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

/** A day's people away and asking. Two requests from one person are one person, as in the line under the title. */
export function leaveDayCounts(rows: readonly LeaveRow[], day: string): { away: number; asking: number } {
  const on = rows.filter((r) => covers(r.leave, day))
  return { away: people(on.filter((r) => r.state !== 'wait')), asking: people(on.filter((r) => r.state === 'wait')) }
}

/** The line under the title: requests waiting, people away today, and people with leave this month. */
export function leaveSummary(rows: readonly LeaveRow[], month: Pick<SchoolMonth, 'from' | 'to'>): { waiting: number; awayToday: number; month: number } {
  return { waiting: waitingRows(rows).length, awayToday: people(awayRows(rows)), month: people(rows.filter((r) => inSpan(r, month))) }
}

/** `weekOf`: a week of a month that isn't the current one. */
export type LeaveGroupName = 'week' | 'next' | 'later' | 'earlier' | 'weekOf'

export interface LeaveGroup {
  group: LeaveGroupName
  /** The first school day of a `weekOf` week. */
  from?: string
  rows: LeaveRow[]
}

/**
 * A month's leave as a list. The current month reads from today: this week
 * (to Saturday), next week, even where it runs into the month after, later in
 * the month, and last what is over. Any other month reads week by week.
 */
export function leaveGroups(rows: readonly LeaveRow[], month: Pick<SchoolMonth, 'from' | 'to'>, today: string, schoolDays: readonly number[]): LeaveGroup[] {
  if (today < month.from || today > month.to) {
    const weeks = new Map<string, LeaveRow[]>()
    for (const r of rows.filter((x) => inSpan(x, month)).sort(byStart)) {
      const first = leaveStart(r.leave) > month.from ? leaveStart(r.leave) : month.from
      const sunday = addDays(first, -weekdayOf(first))
      weeks.set(sunday, [...(weeks.get(sunday) ?? []), r])
    }
    return [...weeks].map(([sunday, own]) => ({ group: 'weekOf', from: addDays(sunday, schoolDays[0] ?? 0), rows: own }))
  }
  const saturday = addDays(today, 6 - weekdayOf(today))
  const nextSaturday = addDays(saturday, 7)
  const to = nextSaturday > month.to ? nextSaturday : month.to
  const groupOf = (r: LeaveRow): LeaveGroupName => {
    if (leaveEnd(r.leave) < today) return 'earlier'
    if (leaveStart(r.leave) <= saturday) return 'week'
    return leaveStart(r.leave) <= nextSaturday ? 'next' : 'later'
  }
  const shown = rows.filter((r) => inSpan(r, { from: month.from, to })).sort(byStart)
  return (['week', 'next', 'later', 'earlier'] as const).map((group) => ({ group, rows: shown.filter((r) => groupOf(r) === group) })).filter((g) => g.rows.length > 0)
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
