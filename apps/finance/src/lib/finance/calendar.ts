/**
 * School-calendar months: the axis Invoices and Payments are read on.
 *
 * A school on the Bikram Sambat calendar reads its year in BS months
 * (Baishakh…Chaitra); any other school reads Gregorian months. The choice
 * comes from WorkspaceSettings (`calendarSystem`), never from the country or
 * the archetype. BS conversion is the shared converter; there is no second one.
 */
import { getBsMonthNames } from '@aibrains/shared-types'
import { adMonthName, adMonthShort, bsMonthName, bsOf, formatSchoolDate, localDigits, schoolDayOf } from '@edforge/date-utils'

export type CalendarKind = 'bs' | 'ad'

export interface CalendarMonth {
  year: number
  /** 1–12 in the school's calendar. */
  month: number
}

const AD_MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export function calendarKind(calendarSystem: string | null | undefined): CalendarKind {
  return calendarSystem === 'bikram_sambat' ? 'bs' : 'ad'
}

/** A date as written; a stored moment as the day it was in the school's time zone, never cut at UTC. */
function dayOf(value: string): string {
  return schoolDayOf(value) ?? value
}

/** The calendar month a date, or a stored moment in the school's zone, falls in. */
export function monthOf(isoDate: string, kind: CalendarKind): CalendarMonth {
  const day = dayOf(isoDate)
  if (kind === 'bs') {
    const bs = bsOf(day)
    if (bs) return { year: bs.year, month: bs.month }
  }
  return { year: Number(day.slice(0, 4)), month: Number(day.slice(5, 7)) }
}

/** A sortable key, "2083-08". */
export function monthKey(m: CalendarMonth): string {
  return `${m.year}-${String(m.month).padStart(2, '0')}`
}

export function parseMonthKey(key: string): CalendarMonth | null {
  const match = /^(\d{4})-(\d{2})$/.exec(key)
  if (!match) return null
  const month = Number(match[2])
  return month >= 1 && month <= 12 ? { year: Number(match[1]), month } : null
}

export function monthName(m: CalendarMonth, kind: CalendarKind, locale: 'en' | 'ne' = 'en'): string {
  if (kind === 'bs') return getBsMonthNames(locale)[m.month - 1] ?? String(m.month)
  if (locale === 'ne') return adMonthName(m.month, 'ne')
  return AD_MONTHS_EN[m.month - 1] ?? String(m.month)
}

/** A month's short label for a month strip ("Bai", "Jes"), from the one names table (CK-02, L-19). */
export function monthShort(m: CalendarMonth, kind: CalendarKind, locale: 'en' | 'ne' = 'en'): string {
  return kind === 'bs' ? bsMonthName(m.month, locale, 'short') : adMonthShort(m.month, locale)
}

export function nextMonth(m: CalendarMonth): CalendarMonth {
  return m.month === 12 ? { year: m.year + 1, month: 1 } : { year: m.year, month: m.month + 1 }
}

/** The twelve months of a school year, starting at the month its first day falls in. */
export function yearMonths(yearStartIso: string, kind: CalendarKind): CalendarMonth[] {
  const months: CalendarMonth[] = []
  let m = monthOf(yearStartIso, kind)
  for (let i = 0; i < 12; i++) {
    months.push(m)
    m = nextMonth(m)
  }
  return months
}

export function sameMonth(a: CalendarMonth, b: CalendarMonth): boolean {
  return a.year === b.year && a.month === b.month
}

/** A day as the school reads it: "10 Mangsir 2083" on BS, "November 24, 2026" otherwise; Nepali digits in Nepali. */
export function dayLabel(isoDate: string, kind: CalendarKind, locale: 'en' | 'ne' = 'en'): string {
  const day = dayOf(isoDate)
  const bs = kind === 'bs' ? bsOf(day) : null
  if (bs) return localDigits(`${bs.day} ${monthName({ year: bs.year, month: bs.month }, 'bs', locale)} ${bs.year}`, locale)
  const at = new Date(`${day}T00:00:00Z`)
  if (Number.isNaN(at.getTime())) return '—'
  if (locale === 'ne') return formatSchoolDate(day, 'long', { calendar: 'gregorian', language: locale })
  return new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(at)
}

/** The Gregorian day in short, for the line under a BS date: "Nov 24". */
export function adShort(isoDate: string, locale: 'en' | 'ne' = 'en'): string {
  const day = dayOf(isoDate)
  const at = new Date(`${day}T00:00:00Z`)
  if (Number.isNaN(at.getTime())) return ''
  if (locale === 'ne') return formatSchoolDate(day, 'monthDay', { calendar: 'gregorian', language: locale })
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(at)
}
