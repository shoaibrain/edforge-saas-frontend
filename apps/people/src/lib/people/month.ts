/**
 * The month the Leave board shows, in the school's calendar: a Bikram Sambat
 * month on a BS school, a Gregorian month otherwise. Days are ISO dates.
 */
import { bsMonthName, bsOf, getBsMonthDays, schoolDayOf } from '@edforge/date-utils'
import { addDays, daysBetween } from './leave'

export type CalendarKind = 'bs' | 'ad'

export interface SchoolMonth {
  kind: CalendarKind
  year: number
  /** 1–12 in the school's calendar. */
  month: number
  from: string
  to: string
  days: string[]
}

export function calendarKindOf(calendarSystem: string | null | undefined): CalendarKind {
  return calendarSystem === 'bikram_sambat' ? 'bs' : 'ad'
}

function adMonth(day: string): SchoolMonth {
  const y = Number(day.slice(0, 4))
  const m = Number(day.slice(5, 7))
  const from = `${day.slice(0, 7)}-01`
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const to = `${day.slice(0, 7)}-${String(last).padStart(2, '0')}`
  return { kind: 'ad', year: y, month: m, from, to, days: daysBetween(from, to) }
}

/** The school's calendar day of a value: a date-only string as is, a timestamp in the school's zone. */
function dayKey(value: string): string {
  return schoolDayOf(value) ?? value.slice(0, 10)
}

export function schoolMonthOf(value: string, kind: CalendarKind): SchoolMonth {
  const day = dayKey(value)
  if (kind === 'ad') return adMonth(day)
  const bs = bsOf(day)
  // Outside the converter's range (BS 2000–2090): read it as a Gregorian month.
  if (!bs) return adMonth(day)
  const from = addDays(day, 1 - bs.day)
  const to = addDays(from, getBsMonthDays(bs.year, bs.month) - 1)
  return { kind, year: bs.year, month: bs.month, from, to, days: daysBetween(from, to) }
}

/** A day in the month `delta` months away. */
export function shiftMonth(m: SchoolMonth, delta: number): string {
  return delta < 0 ? addDays(m.from, -1) : addDays(m.to, 1)
}

export function monthLabel(m: SchoolMonth, locale: 'en' | 'ne' = 'en'): string {
  if (m.kind === 'bs') return `${bsMonthName(m.month, locale)} ${m.year}`
  return new Intl.DateTimeFormat(locale === 'ne' ? 'ne-NP' : 'en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(m.year, m.month - 1, 1)))
}

/** The month's name alone: "February", "Falgun". */
export function monthName(m: SchoolMonth, locale: 'en' | 'ne' = 'en'): string {
  if (m.kind === 'bs') return bsMonthName(m.month, locale)
  return new Intl.DateTimeFormat(locale === 'ne' ? 'ne-NP' : 'en-US', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(m.year, m.month - 1, 1)))
}

/** The day of the month in the school's calendar (1-based). */
export function dayNumber(value: string, kind: CalendarKind): number {
  const day = dayKey(value)
  const bs = kind === 'bs' ? bsOf(day) : null
  return bs ? bs.day : Number(day.slice(8, 10))
}
