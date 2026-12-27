/**
 * Statement periods, in the school's own calendar.
 *
 * "This month" for a Bikram Sambat school is Kartik 1 to today, not the 1st of
 * November. Every date is an ISO string built from calendar parts or from
 * `bsRange`; a `Date` turned back into ISO with `toISOString()` lands a
 * day early in Nepal (UTC+05:45).
 */

import { academicYearLabel, bsOf, bsRange } from '@edforge/date-utils'

export type PeriodKey = 'last3Months' | 'thisMonth' | 'lastMonth' | 'academicYear' | 'all' | 'custom'

export interface StatementPeriod {
  key: PeriodKey
  from: string
  to: string
  /** The calendar month or academic year the period is, for its sub-label. */
  name?: { kind: 'bsMonth'; month: number; year: number } | { kind: 'adMonth'; month: number; year: number } | { kind: 'year'; name: string }
}

/** Before any EdForge ledger entry; a fixed floor, so "All" never depends on a time zone. */
export const ALL_FROM = '2000-01-01'

function isoOf(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function daysInAdMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

function monthStart(today: string, calendarSystem: string): { from: string; name: StatementPeriod['name'] } {
  if (calendarSystem === 'bikram_sambat') {
    const bs = bsOf(today)
    const range = bs && bsRange(bs.year, bs.month)
    // Outside the converter's range: the Gregorian month below.
    if (bs && range) return { from: range.start, name: { kind: 'bsMonth', month: bs.month, year: bs.year } }
  }
  const [y, m] = today.split('-').map(Number)
  return { from: isoOf(y, m, 1), name: { kind: 'adMonth', month: m, year: y } }
}

function previousMonth(today: string, calendarSystem: string): Pick<StatementPeriod, 'from' | 'to' | 'name'> {
  if (calendarSystem === 'bikram_sambat') {
    const bs = bsOf(today)
    const year = bs && (bs.month === 1 ? bs.year - 1 : bs.year)
    const month = bs && (bs.month === 1 ? 12 : bs.month - 1)
    const range = year && month ? bsRange(year, month) : null
    // Outside the converter's range: the Gregorian month below.
    if (range && year && month) return { from: range.start, to: range.end, name: { kind: 'bsMonth', month, year } }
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
  // The statement opens on the last three months: the three whole months before this one, and this one so far.
  let threeBack = thisMonth.from
  for (let i = 0; i < 3; i++) threeBack = previousMonth(threeBack, calendarSystem).from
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
      name: { kind: 'year', name: academicYearLabel(academicYear, calendarSystem) },
    })
  }
  periods.push({ key: 'last3Months', from: threeBack, to: today }, { key: 'all', from: ALL_FROM, to: today })
  return periods
}
