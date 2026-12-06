/**
 * CAL-10 — a Bikram Sambat date typed as YYYY/MM/DD (`/`, `-`, `.` or a
 * space between the parts), in Latin or Nepali digits. Checked against the
 * real BS month lengths (2083/08/30 is refused: Mangsir 2083 has 29 days).
 * Returns the Gregorian ISO day the picker emits, or why it can't be read.
 */
import { bsToGregorian, getBsMonthDays, getBsSupportedRange, gregorianToBs, isBsYearSupported } from '@edforge/date-utils'

export type BsTypedDateError =
  | { code: 'format' }
  | { code: 'year'; min: number; max: number }
  | { code: 'month' }
  | { code: 'day'; year: number; month: number; days: number }
  | { code: 'after'; limit: string }
  | { code: 'before'; limit: string }

export type BsTypedDate = { ok: true; iso: string; year: number; month: number; day: number } | { ok: false; error: BsTypedDateError }

/** Devanagari digits (०–९) read as 0–9. */
export function latinDigits(text: string): string {
  return text.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))
}

const SHAPE = /^(\d{4})\s*[/\-.\s]\s*(\d{1,2})\s*[/\-.\s]\s*(\d{1,2})$/

export function parseBsTypedDate(text: string, limits: { minDate?: string; maxDate?: string } = {}): BsTypedDate {
  const match = SHAPE.exec(latinDigits(text).trim())
  if (!match) return { ok: false, error: { code: 'format' } }
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  if (!isBsYearSupported(year)) {
    const { min, max } = getBsSupportedRange()
    return { ok: false, error: { code: 'year', min, max } }
  }
  if (month < 1 || month > 12) return { ok: false, error: { code: 'month' } }
  const days = getBsMonthDays(year, month)
  if (day < 1 || day > days) return { ok: false, error: { code: 'day', year, month, days } }
  const iso = bsToGregorian(year, month, day)
  if (limits.maxDate && iso > limits.maxDate) return { ok: false, error: { code: 'after', limit: limits.maxDate } }
  if (limits.minDate && iso < limits.minDate) return { ok: false, error: { code: 'before', limit: limits.minDate } }
  return { ok: true, iso, year, month, day }
}

/** YYYY/MM/DD for a BS date, as the typed field shows it. */
export function bsTypedText(bs: { year: number; month: number; day: number }): string {
  return `${bs.year}/${String(bs.month).padStart(2, '0')}/${String(bs.day).padStart(2, '0')}`
}

/**
 * The BS year `years` before `today` (a Gregorian ISO day), for a picker's
 * `defaultYear`: e.g. 10 for a student's date of birth, 30 for staff.
 * Undefined when today can't be read.
 */
export function bsYearsBefore(today: string | undefined, years: number): number | undefined {
  if (!today) return undefined
  try {
    return gregorianToBs(today).year - years
  } catch {
    return undefined
  }
}
