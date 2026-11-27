/**
 * The month the Leave board shows, in the school's calendar: a Bikram Sambat
 * month on a BS school, a Gregorian month otherwise. Days are ISO dates.
 */
import { bsToGregorian, getBsMonthDays, getBsMonthNames, gregorianToBs } from '@aibrains/shared-types'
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

export function schoolMonthOf(day: string, kind: CalendarKind): SchoolMonth {
  if (kind === 'ad') return adMonth(day)
  try {
    const bs = gregorianToBs(day)
    const from = bsToGregorian(bs.year, bs.month, 1)
    const to = addDays(from, getBsMonthDays(bs.year, bs.month) - 1)
    return { kind, year: bs.year, month: bs.month, from, to, days: daysBetween(from, to) }
  } catch {
    // Outside the converter's range (BS 2000–2090): read it as a Gregorian month.
    return adMonth(day)
  }
}

/** A day in the month `delta` months away. */
export function shiftMonth(m: SchoolMonth, delta: number): string {
  return delta < 0 ? addDays(m.from, -1) : addDays(m.to, 1)
}

const AD_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export function monthLabel(m: SchoolMonth, locale: 'en' | 'ne' = 'en'): string {
  if (m.kind === 'bs') return `${getBsMonthNames(locale)[m.month - 1]} ${m.year}`
  return locale === 'ne'
    ? new Intl.DateTimeFormat('ne-NP', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(m.year, m.month - 1, 1)))
    : `${AD_MONTHS[m.month - 1]} ${m.year}`
}

/** The day of the month in the school's calendar (1-based), for the strip's column heads. */
export function dayNumber(day: string, kind: CalendarKind): number {
  if (kind === 'bs') {
    try {
      return gregorianToBs(day).day
    } catch {
      /* fall through */
    }
  }
  return Number(day.slice(8, 10))
}
