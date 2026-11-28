/**
 * Months of the school's calendar: Bikram Sambat months for a BS school,
 * Gregorian months otherwise. Days are ISO (Gregorian) calendar days and are
 * never passed through `Date` in the viewer's time zone.
 */

import {
  BS_MONTH_NAMES_EN,
  BS_MONTH_NAMES_NE,
  addIsoDays,
  bsToGregorian,
  getBsMonthDays,
  gregorianToBs,
  isIsoDay,
  localDigits,
} from '@edforge/date-utils'
import type { CalendarMonth, CalendarSystem, TermColor } from './types'

const TERM_COLORS: readonly TermColor[] = ['teal', 'blue', 'violet', 'orange']
/** A school year is twelve or thirteen months; this only stops a runaway range. */
const MAX_MONTHS = 240

const pad = (n: number) => String(n).padStart(2, '0')

function gregorianMonth(day: string): CalendarMonth {
  const [y, m] = day.split('-').map(Number)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return { key: `${y}-${pad(m)}`, firstDay: `${y}-${pad(m)}-01`, lastDay: `${y}-${pad(m)}-${pad(last)}` }
}

function bsMonth(day: string): CalendarMonth {
  const bs = gregorianToBs(day)
  return {
    key: `${bs.year}-${pad(bs.month)}`,
    firstDay: bsToGregorian(bs.year, bs.month, 1),
    lastDay: bsToGregorian(bs.year, bs.month, getBsMonthDays(bs.year, bs.month)),
  }
}

/** The school-calendar month a day falls in. Outside the BS table's range a BS school falls back to the Gregorian month. */
export function monthOf(day: string, calendar: CalendarSystem): CalendarMonth {
  if (!isIsoDay(day)) throw new RangeError(`monthOf: not an ISO day: ${String(day)}`)
  if (calendar === 'bikram_sambat') {
    try {
      return bsMonth(day)
    } catch {
      // Outside BS 2000–2090: the Gregorian month below.
    }
  }
  return gregorianMonth(day)
}

/** Every school-calendar month that holds a day of [start, end], in order. Empty when end is before start. */
export function monthsBetween(start: string, end: string, calendar: CalendarSystem): CalendarMonth[] {
  if (!isIsoDay(start) || !isIsoDay(end) || end < start) return []
  const months: CalendarMonth[] = []
  let month = monthOf(start, calendar)
  while (month.firstDay <= end && months.length < MAX_MONTHS) {
    months.push(month)
    month = monthOf(addIsoDays(month.lastDay, 1), calendar)
  }
  return months
}

/** The crayon of the term at `index`: teal, blue, violet, orange, repeating. */
export function termColor(index: number): TermColor {
  const i = Math.abs(Math.trunc(index)) % TERM_COLORS.length
  return TERM_COLORS[i]
}

/** Every day of a month, in order. */
export function daysOf(month: CalendarMonth): string[] {
  const days: string[] = []
  for (let day = month.firstDay; day <= month.lastDay && days.length < 40; day = addIsoDays(day, 1)) days.push(day)
  return days
}

/** 0 = Sunday … 6 = Saturday, read from the calendar day itself. */
export function weekdayIndex(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay()
}

function nepali(language: string): boolean {
  return /^ne(\b|[-_])/i.test(language)
}

function isBsKey(month: CalendarMonth, calendar: CalendarSystem): boolean {
  // A BS month's key is a BS year (2000–2090), never the Gregorian year of its first day.
  return calendar === 'bikram_sambat' && month.key.slice(0, 4) !== month.firstDay.slice(0, 4)
}

/** The month's name and year in the reader's language: "Mangsir 2083", "मंसिर २०८३", "November 2026". */
export function monthTitle(month: CalendarMonth, calendar: CalendarSystem, language: string): { name: string; year: string } {
  const [y, m] = month.key.split('-').map(Number)
  if (isBsKey(month, calendar)) {
    const names = nepali(language) ? BS_MONTH_NAMES_NE : BS_MONTH_NAMES_EN
    return { name: names[m - 1] ?? localDigits(m, language), year: localDigits(y, language) }
  }
  const name = new Intl.DateTimeFormat(nepali(language) ? 'ne-NP' : 'en-US', { month: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y, m - 1, 1)),
  )
  return { name, year: localDigits(y, language) }
}
