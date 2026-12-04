/**
 * The PABSON four-term template: Baishakh–Ashadh, Shrawan–Ashwin,
 * Kartik–Poush and Magh–Chaitra. Each term starts on the 1st of its first BS
 * month and ends the day before the next term starts, so the dates match the
 * names. Month boundaries come from the shared-types BS converter; the first
 * term starts no earlier than the year and the last ends with it.
 */
import { bsToGregorian, gregorianToBs } from '@aibrains/shared-types'
import { addIsoDays } from '@edforge/date-utils'

export const PABSON_TERMS = [
  { key: 'first', descriptor: 'first_quarter', firstMonth: 1 },
  { key: 'second', descriptor: 'second_quarter', firstMonth: 4 },
  { key: 'third', descriptor: 'third_quarter', firstMonth: 7 },
  { key: 'fourth', descriptor: 'fourth_quarter', firstMonth: 10 },
] as const

export type PabsonTermKey = (typeof PABSON_TERMS)[number]['key']

export interface PabsonTermDates {
  key: PabsonTermKey
  descriptor: (typeof PABSON_TERMS)[number]['descriptor']
  beginDate: string
  endDate: string
}

const dayNumber = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d) / 86_400_000
}

/** null when the year's dates are missing, reversed or outside the converter's range. */
export function pabsonTermDates(yearStart: string, yearEnd: string): PabsonTermDates[] | null {
  const start = yearStart?.slice(0, 10)
  const end = yearEnd?.slice(0, 10)
  if (!start || !end || start > end) return null
  try {
    // The BS year most of the school year falls in, so a year that opens in late Chaitra still maps to the next Baishakh.
    const mid = addIsoDays(start, Math.floor((dayNumber(end) - dayNumber(start)) / 2))
    const bsYear = gregorianToBs(mid).year
    const starts = PABSON_TERMS.map((term) => bsToGregorian(bsYear, term.firstMonth, 1))
    return PABSON_TERMS.map((term, i) => {
      const beginDate = i === 0 || starts[i] < start ? start : starts[i]
      const nextStart = starts[i + 1]
      const endDate = !nextStart || addIsoDays(nextStart, -1) > end ? end : addIsoDays(nextStart, -1)
      return { key: term.key, descriptor: term.descriptor, beginDate, endDate }
    }).filter((term) => term.beginDate <= term.endDate)
  } catch {
    return null
  }
}
