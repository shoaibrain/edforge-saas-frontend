/**
 * Statement periods, in the school's own calendar.
 *
 * "This month" for a Bikram Sambat school is Kartik 1 to today, not the 1st of
 * November. Every date is an ISO string built from calendar parts or from
 * `bsToGregorian`; a `Date` turned back into ISO with `toISOString()` lands a
 * day early in Nepal (UTC+05:45).
 */

import { bsToGregorian, getBsMonthDays, gregorianToBs } from '@aibrains/shared-types'

export type PeriodKey = 'thisMonth' | 'lastMonth' | 'academicYear' | 'all' | 'custom'

export interface StatementPeriod {
  key: PeriodKey
  from: string
  to: string
  /** The calendar month or academic year the period is, for its sub-label. */
  name?: { kind: 'bsMonth'; month: number; year: number } | { kind: 'adMonth'; month: number; year: number } | { kind: 'year'; name: string }
}

/** Before any EdForge ledger entry; a fixed floor, so "All" never depends on a time zone. */
export const ALL_FROM = '2000-01-01'

export function localIsoDate(d: Date = new Date()): string {
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${month}-${day}`
}

function isoOf(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function daysInAdMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

function monthStart(today: string, calendarSystem: string): { from: string; name: StatementPeriod['name'] } {
  if (calendarSystem === 'bikram_sambat') {
    try {
      const bs = gregorianToBs(today)
      return { from: bsToGregorian(bs.year, bs.month, 1), name: { kind: 'bsMonth', month: bs.month, year: bs.year } }
    } catch {
      // Outside the converter's range: fall back to the Gregorian month.
    }
  }
  const [y, m] = today.split('-').map(Number)
  return { from: isoOf(y, m, 1), name: { kind: 'adMonth', month: m, year: y } }
}

function previousMonth(today: string, calendarSystem: string): Pick<StatementPeriod, 'from' | 'to' | 'name'> {
  if (calendarSystem === 'bikram_sambat') {
    try {
      const bs = gregorianToBs(today)
      const year = bs.month === 1 ? bs.year - 1 : bs.year
      const month = bs.month === 1 ? 12 : bs.month - 1
      return {
        from: bsToGregorian(year, month, 1),
        to: bsToGregorian(year, month, getBsMonthDays(year, month)),
        name: { kind: 'bsMonth', month, year },
      }
    } catch {
      // Outside the converter's range: fall back to the Gregorian month.
    }
  }
  const [y, m] = today.split('-').map(Number)
  const year = m === 1 ? y - 1 : y
  const month = m === 1 ? 12 : m - 1
  return {
    from: isoOf(year, month, 1),
    to: isoOf(year, month, daysInAdMonth(year, month)),
    name: { kind: 'adMonth', month, year },
  }
}

export function statementPeriods(options: {
  today: string
  calendarSystem: string
  academicYear?: { name: string; startDate: string; endDate: string } | null
}): StatementPeriod[] {
  const { today, calendarSystem, academicYear } = options
  const thisMonth = monthStart(today, calendarSystem)
  const periods: StatementPeriod[] = [
    { key: 'thisMonth', from: thisMonth.from, to: today, name: thisMonth.name },
    { key: 'lastMonth', ...previousMonth(today, calendarSystem) },
  ]
  const yearStart = academicYear?.startDate?.slice(0, 10)
  if (academicYear && yearStart && yearStart <= today) {
    const yearEnd = academicYear.endDate?.slice(0, 10)
    periods.push({
      key: 'academicYear',
      from: yearStart,
      to: yearEnd && yearEnd < today ? yearEnd : today,
      name: { kind: 'year', name: academicYear.name },
    })
  }
  periods.push({ key: 'all', from: ALL_FROM, to: today })
  return periods
}
