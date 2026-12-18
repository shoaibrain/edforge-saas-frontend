/**
 * The days of a student leave ask, counted the way the family reads them: a
 * leave is a calendar range (the server caps it at 31 calendar days), and the
 * school days in it are the days the child would miss. A day is closed when
 * it is the school's weekly day off or a calendar date the school closed.
 */
import { addIsoDays, adToBS } from '@edforge/date-utils'
import { STUDENT_LEAVE_MAX_DAYS } from '@aibrains/shared-types'

/** How far back and ahead a guardian may ask (handoff 1.2): 30 days back, 180 ahead. */
export const GUARDIAN_DAYS_BACK = 30
export const GUARDIAN_DAYS_AHEAD = 180

export interface ClosedDay {
  /** The closure's name when the calendar has one ("Christmas"); none for the weekly day off. */
  name?: string
}

export type ClosedDays = ReadonlyMap<string, ClosedDay>

const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay()

/** Calendar days from `from` to `to`, both counted. */
export function calendarDays(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1
}

function eachDay(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to; d = addIsoDays(d, 1)) out.push(d)
  return out
}

export function closedOn(day: string, schoolDays: readonly number[], closed: ClosedDays): ClosedDay | null {
  const named = closed.get(day)
  if (named) return named
  return schoolDays.includes(weekday(day)) ? null : {}
}

export interface LeaveSpan {
  calendarDays: number
  schoolDays: number
  /** The closed days inside the range, in order, so the sheet can name them. */
  closed: { day: string; name?: string }[]
}

export function leaveSpan(from: string, to: string, schoolDays: readonly number[], closed: ClosedDays): LeaveSpan {
  const days = eachDay(from, to)
  const shut = days.flatMap((day) => {
    const c = closedOn(day, schoolDays, closed)
    return c ? [{ day, name: c.name }] : []
  })
  return { calendarDays: days.length, schoolDays: days.length - shut.length, closed: shut }
}

export type AskProblem =
  | { key: 'tooLong'; days: number; lastDay: string }
  | { key: 'tooEarly'; firstDay: string }
  | { key: 'tooLate'; lastDay: string }
  | { key: 'noSchoolDays' }

/** What stops a guardian's ask before it goes, in the server's own rules (LEAVE_TOO_LONG, LEAVE_DATES_OUT_OF_RANGE). */
export function askProblem(from: string, to: string, today: string, schoolDays: readonly number[], closed: ClosedDays): AskProblem | null {
  const days = calendarDays(from, to)
  if (days > STUDENT_LEAVE_MAX_DAYS) return { key: 'tooLong', days, lastDay: addIsoDays(from, STUDENT_LEAVE_MAX_DAYS - 1) }
  const firstDay = addIsoDays(today, -GUARDIAN_DAYS_BACK)
  if (from < firstDay) return { key: 'tooEarly', firstDay }
  const lastDay = addIsoDays(today, GUARDIAN_DAYS_AHEAD)
  if (to > lastDay) return { key: 'tooLate', lastDay }
  if (leaveSpan(from, to, schoolDays, closed).schoolDays === 0) return { key: 'noSchoolDays' }
  return null
}

/** The next press on the calendar: the first press starts a range, the second ends it (or restarts it when earlier). */
export function pickDay(range: { from: string; to: string } | null, day: string, picking: 'from' | 'to'): { range: { from: string; to: string }; next: 'from' | 'to' } {
  if (!range || picking === 'from' || day < range.from) return { range: { from: day, to: day }, next: 'to' }
  return { range: { from: range.from, to: day }, next: 'from' }
}

export interface MonthRef {
  year: number
  month: number
}

/** The month that holds an AD day, in the school's calendar. */
export function monthOf(day: string, bs: boolean): MonthRef {
  if (bs) {
    const b = adToBS(day)
    if (b) return { year: b.year, month: b.month }
  }
  return { year: Number(day.slice(0, 4)), month: Number(day.slice(5, 7)) }
}
