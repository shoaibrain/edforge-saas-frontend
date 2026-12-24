/** Asking for leave, and recording someone's: the days on offer, which of them the school is open, and what is sent. */
import type { CreateLeaveRequestDto, LeaveRequestResponseDto, LeaveType } from '@aibrains/shared-types'
import { addDays, daysBetween, isWaiting, weekdayOf } from './leave'
import { leaveEnd, leaveStart, type Closures } from './leave-board'

/** The four the page offers, in its order. */
export const ASK_TYPES: readonly LeaveType[] = ['personal', 'sick', 'annual', 'unpaid']

export type LeaveLength = 'full_day' | 'half_day_am' | 'half_day_pm'
export interface Days {
  from: string
  to: string
}

/** A day up to a year away can be picked; past it a mistyped year would count thousands of days. */
export const ASK_AHEAD_DAYS = 400

/** Tomorrow, the last two school days of next week, and all of next week. One that falls on no school day is left out. */
export function dayPresets(today: string, schoolDays: readonly number[]): { tomorrow?: Days; end?: Days; week?: Days } {
  const open = (day: string) => schoolDays.includes(weekdayOf(day))
  const tomorrow = addDays(today, 1)
  const sunday = addDays(today, 7 - weekdayOf(today))
  const week = daysBetween(sunday, addDays(sunday, 6)).filter(open)
  const [first, last] = [week[0], week.at(-1)]
  return {
    ...(open(tomorrow) && { tomorrow: { from: tomorrow, to: tomorrow } }),
    ...(first && last && week.length > 2 && { end: { from: week.at(-2)!, to: last } }),
    ...(first && last && { week: { from: first, to: last } }),
  }
}

/** Today, tomorrow, and the rest of this week. One that falls on no school day is left out, and so is a week with one day left. */
export function recordPresets(today: string, schoolDays: readonly number[]): { today?: Days; tomorrow?: Days; week?: Days } {
  const week = daysBetween(today, addDays(today, 6 - weekdayOf(today))).filter((day) => schoolDays.includes(weekdayOf(day)))
  const tomorrow = addDays(today, 1)
  return {
    ...(week[0] === today && { today: { from: today, to: today } }),
    ...(schoolDays.includes(weekdayOf(tomorrow)) && { tomorrow: { from: tomorrow, to: tomorrow } }),
    ...(week.length > 1 && { week: { from: week[0]!, to: week.at(-1)! } }),
  }
}

/** Why the picked days can't be asked for yet; undefined when they can. */
export function daysProblem(days: Partial<Days> | undefined, today: string, pastToo = false): 'missing' | 'past' | 'order' | 'far' | undefined {
  if (!days?.from || !days.to) return 'missing'
  if (days.from < today && !pastToo) return 'past'
  if (days.to < days.from) return 'order'
  return days.to > addDays(today, ASK_AHEAD_DAYS) || days.from < addDays(today, -ASK_AHEAD_DAYS) ? 'far' : undefined
}

/** The school days in a range, and the days the calendar shuts that would otherwise count. */
export function askedDays({ from, to }: Days, schoolDays: readonly number[], closures: Closures): { open: string[]; closed: Array<{ day: string; name?: string }> } {
  const week = daysBetween(from, to).filter((d) => schoolDays.includes(weekdayOf(d)))
  return { open: week.filter((d) => !closures.has(d)), closed: week.filter((d) => closures.has(d)).map((day) => ({ day, name: closures.get(day) })) }
}

/** The request as the server takes it, from the first school day away to the last. */
export function askBody(input: { type: LeaveType; length: LeaveLength; open: readonly string[]; reason: string }): CreateLeaveRequestDto {
  const reason = input.reason.trim()
  return { leaveType: input.type, startDate: input.open[0]!, endDate: input.open.at(-1)!, durationType: input.length, ...(reason && { reason }) }
}

/** The request already made for the same days, when an earlier try reached the server but its answer did not come back. */
export function alreadyAsked(leaves: readonly LeaveRequestResponseDto[], body: CreateLeaveRequestDto, stands: (status: string) => boolean = isWaiting): LeaveRequestResponseDto | undefined {
  return leaves.find(
    (l) => stands(l.status) && l.leaveType === body.leaveType && l.durationType === body.durationType && leaveStart(l) === body.startDate && leaveEnd(l) === body.endDate,
  )
}
