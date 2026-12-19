/**
 * A day with no school, from the ledger: "Closed: Bibah Panchami"; "Day off";
 * "Outside the school year". Nothing when the ledger doesn't know the day.
 */
import type { CalendarEvent } from '@edforge/ui'
import type { DayStatus } from '../../lib/calendar/source'
import type { PageText } from './text'

const covers = (e: CalendarEvent, day: string) => e.start <= day && (e.end && e.end > e.start ? e.end : e.start) >= day

export function dayStatus(
  day: string,
  days: Readonly<Record<string, DayStatus>> | undefined,
  events: readonly CalendarEvent[],
  text: PageText,
): string | undefined {
  const status = days?.[day]
  if (!status) return undefined
  if (status.reason === 'weekend') return text.t('month.dayOff')
  if (status.reason === 'outside_year') return text.t('day.outsideYear')
  const closure = events.find((e) => e.role === 'closure' && covers(e, day))
  return text.t('day.closedNamed', { name: closure?.title ?? text.words.closed(status.reason ?? 'holiday') })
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
