/**
 * A day's status line from the ledger (#717 CA-03, plan §4.2): "School day
 * 170 of 274" when the year's ledger is read, else "School day"; "Closed:
 * Bibah Panchami"; "Day off". Nothing when the ledger doesn't know the day.
 */
import type { CalendarEvent } from '@edforge/ui'
import type { DayStatus } from '../../lib/calendar/source'
import type { PageText } from './text'

export interface SchoolDayCount {
  /** By AD day: which school day of the year it is. */
  index: Map<string, number>
  total: number
}

export function countSchoolDays(days: Readonly<Record<string, DayStatus>> | undefined): SchoolDayCount | undefined {
  if (!days) return undefined
  const index = new Map<string, number>()
  let n = 0
  for (const day of Object.keys(days).sort()) {
    if (days[day].instructional) index.set(day, ++n)
  }
  return n > 0 ? { index, total: n } : undefined
}

const covers = (e: CalendarEvent, day: string) => e.start <= day && (e.end && e.end > e.start ? e.end : e.start) >= day

export function dayStatus(
  day: string,
  days: Readonly<Record<string, DayStatus>> | undefined,
  events: readonly CalendarEvent[],
  text: PageText,
  year?: SchoolDayCount,
): string | undefined {
  const status = days?.[day]
  if (!status) return undefined
  if (status.instructional) {
    const n = year?.index.get(day)
    return n && year ? text.t('day.schoolDayOf', { n: text.n(n), total: text.n(year.total) }) : text.t('day.schoolDay')
  }
  if (status.reason === 'weekend') return text.t('month.dayOff')
  if (status.reason === 'outside_year') return text.t('day.outsideYear')
  const closure = events.find((e) => e.role === 'closure' && covers(e, day))
  return text.t('day.closedNamed', { name: closure?.title ?? text.words.closed(status.reason ?? 'holiday') })
}

/** School days among `days` that the ledger knows to be instructional; undefined when no ledger is loaded. */
export function schoolDaysIn(days: readonly string[], ledger: Readonly<Record<string, DayStatus>> | undefined): number | undefined {
  if (!ledger || Object.keys(ledger).length === 0) return undefined
  return days.filter((day) => ledger[day]?.instructional === true).length
}

/** School days between two AD days inclusive, from the year's ledger; undefined until it is read. */
export function schoolDaysInRange(
  start: string,
  end: string,
  ledger: Readonly<Record<string, DayStatus>> | undefined,
): number | undefined {
  if (!ledger || Object.keys(ledger).length === 0) return undefined
  return Object.keys(ledger).filter((day) => day >= start && day <= end && ledger[day].instructional).length
}

/** Whether the loaded ledger covers every day of `[start, end]`, so a span's count would be whole. */
export function ledgerCovers(start: string, end: string, days: Readonly<Record<string, DayStatus>> | undefined): boolean {
  if (!days) return false
  const keys = Object.keys(days)
  if (keys.length === 0) return false
  let min = keys[0]
  let max = keys[0]
  for (const k of keys) {
    if (k < min) min = k
    if (k > max) max = k
  }
  return start >= min && end <= max
}
