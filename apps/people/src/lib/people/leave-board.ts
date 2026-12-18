/**
 * The Leave board, as data (P6, plan §7 "Leave requests and the board"): one
 * row per request in the month (or waiting for an answer), who else is away
 * those days, the presets by who is looking, the groups the rows read in, and
 * the month as weeks with its closed days. A waiting request is never counted
 * as away. No allowance and no days left anywhere: the school keeps no leave
 * policy (A9).
 */
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { addDays, covers, isTaken, isWaiting, weekdayOf, workingDaysOff } from './leave'
import { dayNumber, type SchoolMonth } from './month'

export type LeaveState = 'wait' | 'away' | 'ok' | 'taken' | 'no' | 'cancelled'

export interface LeaveRow {
  leave: LeaveRequestResponseDto
  state: LeaveState
  /** Working days it takes (half a day = 0.5). */
  days: number
  /** Other people's approved leave on at least one of its days. */
  others: LeaveRequestResponseDto[]
  /** How many other people are away on those days. */
  overlaps: number
}

/** Principal and admin: Waiting on you · Coming up · Earlier. A vice principal: Coming up · Earlier. */
export const LEAVE_PRESETS = ['wait', 'soon', 'past'] as const
export type LeavePreset = (typeof LEAVE_PRESETS)[number]
export const presetsFor = (decides: boolean): LeavePreset[] => (decides ? ['wait', 'soon', 'past'] : ['soon', 'past'])

export const LEAVE_GROUPS = ['wait', 'now', 'week', 'later', 'past'] as const
export type LeaveGroup = (typeof LEAVE_GROUPS)[number]

const endOf = (l: LeaveRequestResponseDto) => l.endDate.slice(0, 10)
const startOf = (l: LeaveRequestResponseDto) => l.startDate.slice(0, 10)

function leaveState(l: LeaveRequestResponseDto, today: string): LeaveState {
  if (isWaiting(l.status)) return 'wait'
  if (l.status === 'rejected') return 'no'
  if (l.status === 'cancelled') return 'cancelled'
  if (isTaken(l.status)) {
    if (covers(l, today)) return 'away'
    return endOf(l) < today ? 'taken' : 'ok'
  }
  return 'ok'
}

/** The month's requests and every waiting one, cancelled left out. */
export function leaveRows(input: { leaves: readonly LeaveRequestResponseDto[]; month: Pick<SchoolMonth, 'from' | 'to'>; today: string; schoolDays: readonly number[] }): LeaveRow[] {
  const { month, today, schoolDays } = input
  const inMonth = (l: LeaveRequestResponseDto) => startOf(l) <= month.to && endOf(l) >= month.from
  const approved = input.leaves.filter((l) => isTaken(l.status))
  return input.leaves
    .filter((l) => l.status !== 'cancelled' && (inMonth(l) || isWaiting(l.status)))
    .map((l) => {
      const others = approved.filter((o) => o.leaveId !== l.leaveId && o.staffId !== l.staffId && startOf(o) <= endOf(l) && endOf(o) >= startOf(l))
      return { leave: l, state: leaveState(l, today), days: workingDaysOff(l, schoolDays), others, overlaps: new Set(others.map((o) => o.staffId)).size }
    })
}

/**
 * The presets add up to All. Whoever decides keeps every waiting request
 * under Waiting on you, however old; a vice principal reads them by date.
 */
export function inLeavePreset(row: LeaveRow, preset: LeavePreset, today: string, decides: boolean): boolean {
  const waiting = row.state === 'wait'
  if (preset === 'wait') return waiting
  if (decides && waiting) return false
  return preset === 'past' ? endOf(row.leave) < today : endOf(row.leave) >= today
}

export function leavePresetCounts(rows: readonly LeaveRow[], today: string, decides: boolean): Record<string, number> {
  const out: Record<string, number> = { '': rows.length }
  for (const p of presetsFor(decides)) out[p] = rows.filter((r) => inLeavePreset(r, p, today, decides)).length
  return out
}

export function groupOf(row: LeaveRow, today: string): LeaveGroup {
  if (row.state === 'wait') return 'wait'
  if (endOf(row.leave) < today) return 'past'
  if (startOf(row.leave) <= today) return 'now'
  return startOf(row.leave) <= addDays(today, 7) ? 'week' : 'later'
}

/** Waiting first, the oldest ask first; then away now, this week, later, each soonest first; then earlier, latest first. */
export function orderLeaveRows(rows: readonly LeaveRow[], today: string): LeaveRow[] {
  const rank = (r: LeaveRow) => LEAVE_GROUPS.indexOf(groupOf(r, today))
  const byName = (a: LeaveRow, b: LeaveRow) => a.leave.staffName.localeCompare(b.leave.staffName)
  return [...rows].sort((a, b) => {
    const g = rank(a) - rank(b)
    if (g) return g
    const group = groupOf(a, today)
    if (group === 'wait') return (a.leave.createdAt ?? '').localeCompare(b.leave.createdAt ?? '') || byName(a, b)
    if (group === 'past') return startOf(b.leave).localeCompare(startOf(a.leave)) || byName(a, b)
    return startOf(a.leave).localeCompare(startOf(b.leave)) || byName(a, b)
  })
}

/** Where each group starts in rows already in `orderLeaveRows` order. */
export function leaveGroupStarts(rows: readonly LeaveRow[], today: string): Array<{ at: number; group: LeaveGroup }> {
  const out: Array<{ at: number; group: LeaveGroup }> = []
  rows.forEach((r, at) => {
    const group = groupOf(r, today)
    if (out[out.length - 1]?.group !== group) out.push({ at, group })
  })
  return out
}

/**
 * Why the picked requests can't be approved together, or nothing when they
 * can: only waiting requests, none with someone else already away those days,
 * and no two on the same days. Each of those opens its own panel instead, so
 * the overlap is seen before the answer.
 */
export function bulkApproveBlock(rows: readonly LeaveRow[]): 'notWaiting' | 'othersAway' | 'eachOther' | undefined {
  if (rows.some((r) => r.state !== 'wait')) return 'notWaiting'
  if (rows.some((r) => r.overlaps > 0)) return 'othersAway'
  for (let i = 0; i < rows.length; i++) {
    for (let j = i + 1; j < rows.length; j++) {
      const a = rows[i]!.leave
      const b = rows[j]!.leave
      if (startOf(a) <= endOf(b) && endOf(a) >= startOf(b)) return 'eachOther'
    }
  }
  return undefined
}

/** The line under the title: waiting, away today, and people with leave this month. */
export function leaveSummary(rows: readonly LeaveRow[], month: Pick<SchoolMonth, 'from' | 'to'>): { waiting: number; awayToday: number; month: number } {
  const counted = rows.filter((r) => r.state !== 'no')
  return {
    waiting: rows.filter((r) => r.state === 'wait').length,
    awayToday: new Set(rows.filter((r) => r.state === 'away').map((r) => r.leave.staffId)).size,
    month: new Set(counted.filter((r) => startOf(r.leave) <= month.to && endOf(r.leave) >= month.from).map((r) => r.leave.staffId)).size,
  }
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
export function monthWeeks(month: SchoolMonth, schoolDays: readonly number[], today: string, closures: ReadonlyMap<string, string | undefined>): MonthDay[][] {
  const first = addDays(month.from, -weekdayOf(month.from))
  const last = addDays(month.to, 6 - weekdayOf(month.to))
  const open = new Set(schoolDays)
  const weeks: MonthDay[][] = []
  for (let day = first; day <= last; day = addDays(day, 1)) {
    if (weekdayOf(day) === 0) weeks.push([])
    const inMonth = day >= month.from && day <= month.to
    const closed = !open.has(weekdayOf(day)) ? { name: closures.get(day) } : closures.has(day) ? { name: closures.get(day) } : false
    weeks[weeks.length - 1]!.push({ day, num: dayNumber(day, month.kind), inMonth, today: day === today, closed: inMonth ? closed : false })
  }
  return weeks
}
