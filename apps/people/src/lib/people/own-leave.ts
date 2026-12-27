/** One person's own leave since the school year began: the days of it, and what is ahead or over. */
import { isHalfDay } from './leave'
import { leaveEnd, leaveStart, openDays, type Closures, type LeaveRow } from './leave-board'

export type OwnDayState = 'taken' | 'booked' | 'asked'

export interface OwnLeave {
  /** Each school day away or asked for, in order. A day counts once, as the surest it is. */
  days: Array<{ day: string; state: OwnDayState }>
  /** School days, half a day = 0.5. */
  taken: number
  booked: number
  asked: number
  /** Still waiting, or not over yet, soonest first. */
  ahead: LeaveRow[]
  /** Over, latest first. */
  past: LeaveRow[]
}

const SURE: readonly OwnDayState[] = ['taken', 'booked', 'asked']

export function ownLeave(input: { rows: readonly LeaveRow[]; since: string; today: string; schoolDays: readonly number[]; closures: Closures }): OwnLeave {
  const { since, today, schoolDays, closures } = input
  const rows = input.rows.filter((r) => leaveEnd(r.leave) >= since)
  const total = { taken: 0, booked: 0, asked: 0 }
  const days = new Map<string, OwnDayState>()
  for (const r of rows) {
    for (const day of openDays(r.leave, schoolDays, closures)) {
      if (day < since) continue
      const state: OwnDayState = r.state === 'wait' ? 'asked' : day <= today ? 'taken' : 'booked'
      total[state] += isHalfDay(r.leave.durationType) ? 0.5 : 1
      const had = days.get(day)
      if (!had || SURE.indexOf(state) < SURE.indexOf(had)) days.set(day, state)
    }
  }
  const over = (r: LeaveRow) => r.state !== 'wait' && leaveEnd(r.leave) < today
  const byStart = (a: LeaveRow, b: LeaveRow) => leaveStart(a.leave).localeCompare(leaveStart(b.leave))
  return {
    ...total,
    days: [...days].map(([day, state]) => ({ day, state })).sort((a, b) => a.day.localeCompare(b.day)),
    ahead: rows.filter((r) => !over(r)).sort(byStart),
    past: rows.filter(over).sort((a, b) => byStart(b, a)),
  }
}
