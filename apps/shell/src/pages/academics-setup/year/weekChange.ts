/**
 * The figures behind a school week that changes on a date during a running
 * year: the body the server takes, and what the sheet says the change does,
 * counted from the school calendar as it stands.
 */
import { addIsoDays } from '@edforge/date-utils'
import type { Ledger, LedgerDay, PlanTerm } from './plan'

export interface WeekChangeBody {
  schoolDays: number[]
  schoolDaysFrom: string
}

const sortedWeek = (days: readonly number[]): number[] => [...new Set(days)].sort((a, b) => a - b)

export const sameWeek = (a: readonly number[], b: readonly number[]) => sortedWeek(a).join() === sortedWeek(b).join()

export function weekChangeBody(days: readonly number[], from: string): WeekChangeBody {
  return { schoolDays: sortedWeek(days), schoolDaysFrom: from }
}

const weekdayOf = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).getUTCDay()

/** The next term's first day when one is ahead, else tomorrow. */
export function defaultStart(terms: readonly PlanTerm[], today: string, latest: string): string {
  const next = terms.find((term) => term.start > today && term.start <= latest)
  return next?.start ?? addIsoDays(today, 1)
}

export interface WeekEffect {
  stopping: { weekday: number; days: number }[]
  starting: { weekday: number; days: number }[]
  term: { name: string; before: number; after: number } | null
  year: { before: number; after: number } | null
  /** The first exam week from the start date that runs over a weekday that stops. */
  exam: { term: string; start: string; end: string; day: string } | null
}

/** Holidays and closures stay as they are, whichever way the week turns. */
const movesOff = (day: LedgerDay) => day.isInstructionalDay
const movesOn = (day: LedgerDay) => !day.isInstructionalDay && day.reason === 'weekend'

export function weekEffect(ledger: Ledger | undefined, terms: readonly PlanTerm[], current: readonly number[], next: readonly number[], from: string): WeekEffect {
  const stopped = sortedWeek(current).filter((d) => !next.includes(d))
  const added = sortedWeek(next).filter((d) => !current.includes(d))
  const days = ledger?.days ?? []
  const change = new Map<string, 1 | -1>()
  for (const day of days) {
    const date = day.date.slice(0, 10)
    if (date < from) continue
    if (stopped.includes(weekdayOf(date)) && movesOff(day)) change.set(date, -1)
    if (added.includes(weekdayOf(date)) && movesOn(day)) change.set(date, 1)
  }
  const count = (weekdays: number[]) => weekdays.map((weekday) => ({ weekday, days: [...change.keys()].filter((d) => weekdayOf(d) === weekday).length }))
  const totals = (start: string, end: string) => {
    let before = 0
    let shift = 0
    for (const day of days) {
      const date = day.date.slice(0, 10)
      if (date < start || date > end) continue
      if (day.isInstructionalDay) before += 1
      shift += change.get(date) ?? 0
    }
    return { before, after: before + shift }
  }
  const term = terms.find((t) => t.end >= from)
  let exam: WeekEffect['exam'] = null
  for (const t of terms) {
    const start = t.examStart ?? t.examOnCalendar?.start
    const end = t.examEnd ?? t.examOnCalendar?.end
    if (!start || !end || end < from) continue
    for (let d = start < from ? from : start; d <= end && !exam; d = addIsoDays(d, 1)) {
      if (stopped.includes(weekdayOf(d))) exam = { term: t.name, start, end, day: d }
    }
    if (exam) break
  }
  return {
    stopping: count(stopped),
    starting: count(added),
    term: days.length && term ? { name: term.name, ...totals(term.start, term.end) } : null,
    year: days.length ? totals('0000', '9999') : null,
    exam,
  }
}
