import { bsMonthName } from './calendar/names'
import { addIsoDays, bsOf, localDigits } from './school-date'

export interface BilledPeriod {
  billingPeriod?: string | null
  /** The days the period covers, "YYYY-MM-DD..YYYY-MM-DD", where the server knows them. */
  billingPeriodRange?: string
}

/**
 * A bill's period in the reader's words. The stored label is the server's English
 * key ("Mangsir 2083"); where the days it covers say it is that Bikram Sambat
 * month, the month is named in the reader's language. Anything else (a term, a
 * year, a Gregorian school, no days sent) keeps the label.
 */
export function billingPeriodName(bill: BilledPeriod, language?: string | null): string | undefined {
  const label = bill.billingPeriod ?? undefined
  const [start, end] = (bill.billingPeriodRange ?? '').split('..')
  if (!label || !start || !end) return label
  const first = bsOf(start)
  const last = bsOf(end)
  const wholeMonth = first?.day === 1 && last?.year === first.year && last.month === first.month && bsOf(addIsoDays(end, 1))?.day === 1
  if (!wholeMonth || label.trim().toLowerCase() !== `${bsMonthName(first.month, 'en')} ${first.year}`.toLowerCase()) return label
  return `${bsMonthName(first.month, language)} ${localDigits(first.year, language)}`
}
