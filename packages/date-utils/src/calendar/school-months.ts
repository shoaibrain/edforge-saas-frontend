/**
 * Months and years the way one school counts them, over ISO days: Bikram Sambat
 * or Gregorian, behind one shape, so a month grid is written once. A cell's
 * `bs` holds the school's own year, month and day, whichever calendar that is.
 */
import { bsToAD, getDaysInBSMonth, isValidBSDate } from '../converter'
import { addIsoDays, bsOf } from '../school-date'
import type { BSDate } from '../types'
import { bsMonthMatrix, type CalendarCell } from './month-matrix'
import { adMonthName, bsMonthName } from './names'
import { bsRange, type IsoRange } from './range'

/** A school's `calendarSystem` setting. */
export type SchoolCalendarSystem = 'gregorian' | 'bikram_sambat'

export interface SchoolMonths {
  system: SchoolCalendarSystem
  /** The school's date for an ISO day; null outside the years the calendar covers. */
  of: (iso: string) => BSDate | null
  /** The ISO day of a school date. */
  iso: (date: BSDate) => string
  isValid: (date: BSDate) => boolean
  /** Days in a month (1–12). */
  days: (year: number, month: number) => number
  /** The days a month covers, or the whole year when `month` is left out. */
  range: (year: number, month?: number) => IsoRange | null
  /** Weeks of seven cells, with the neighbouring months' days filling the ends. */
  matrix: (year: number, month: number, weekStartsOn?: number) => CalendarCell[][]
  monthName: (month: number, language?: string | null) => string
}

const pad = (n: number) => String(n).padStart(2, '0')
const gregorianIso = (year: number, month: number, day: number) => `${year}-${pad(month)}-${pad(day)}`
const weekdayOfIso = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay()
/** Years a Gregorian school can be shown; a Bikram Sambat year (2083) is not one. */
const inGregorianYears = (year: number) => year >= 1970 && year <= 2069

const bikramSambat: SchoolMonths = {
  system: 'bikram_sambat',
  of: (iso) => bsOf(iso),
  iso: (date) => {
    const d = bsToAD(date)
    return gregorianIso(d.getFullYear(), d.getMonth() + 1, d.getDate())
  },
  isValid: isValidBSDate,
  days: getDaysInBSMonth,
  range: bsRange,
  matrix: bsMonthMatrix,
  monthName: bsMonthName,
}

const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate()

function parts(iso: string): BSDate {
  const [year, month, day] = iso.slice(0, 10).split('-').map(Number)
  return { year: year!, month: month!, day: day! }
}

const gregorian: SchoolMonths = {
  system: 'gregorian',
  of: (iso) => {
    const date = parts(iso)
    return gregorian.isValid(date) ? date : null
  },
  iso: ({ year, month, day }) => gregorianIso(year, month, day),
  isValid: ({ year, month, day }) =>
    Number.isInteger(year) && inGregorianYears(year) && month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month),
  days: daysInMonth,
  range: (year, month) =>
    inGregorianYears(year)
      ? { start: gregorianIso(year, month ?? 1, 1), end: gregorianIso(year, month ?? 12, daysInMonth(year, month ?? 12)) }
      : null,
  matrix: (year, month, weekStartsOn = 0) => {
    if (!gregorian.isValid({ year, month, day: 1 })) return []
    const first = gregorianIso(year, month, 1)
    const lead = (weekdayOfIso(first) - (weekStartsOn % 7) + 7) % 7
    const total = Math.ceil((lead + daysInMonth(year, month)) / 7) * 7
    const weeks: CalendarCell[][] = []
    for (let i = 0; i < total; i++) {
      const ad = addIsoDays(first, i - lead)
      const bs = parts(ad)
      if (i % 7 === 0) weeks.push([])
      weeks[weeks.length - 1]!.push({ bs, ad, inMonth: bs.month === month, weekday: weekdayOfIso(ad) })
    }
    return weeks
  },
  monthName: adMonthName,
}

export function schoolMonths(system: SchoolCalendarSystem): SchoolMonths {
  return system === 'gregorian' ? gregorian : bikramSambat
}
