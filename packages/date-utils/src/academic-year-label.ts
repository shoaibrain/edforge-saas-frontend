/**
 * A short name for an academic year in captions and year pickers.
 *
 * A name the school chose ("Session 2083/84") is kept. A generated slug such
 * as "2083-academic-year" is replaced by the year itself, read from the
 * year's first and last day in the school calendar: "2083" for a Bikram
 * Sambat year, "2026–27" for a Gregorian year that spans two years. Without
 * dates the slug's own digits are used.
 *
 * Self-contained on purpose: the file is copied unchanged into other tracks.
 */
import { gregorianToBs } from '@aibrains/shared-types'

export interface AcademicYearForLabel {
  name?: string | null
  startDate?: string | null
  endDate?: string | null
}

const SLUG = /^(\d{4})(?:\s*[-–/]\s*(\d{2}|\d{4}))?[\s_-]*academic[\s_-]*year$/i
const ISO_DAY = /^\d{4}-\d{2}-\d{2}/
// Each end is read a fortnight inside the year, so a year stored a day off the
// calendar's own new year, or with the day after it as its end, keeps its number.
const INSIDE_DAYS = 15

export function isAcademicYearSlug(name: string | null | undefined): boolean {
  return SLUG.test((name ?? '').trim())
}

function shiftDay(day: string, days: number): string {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

function yearOf(value: string | null | undefined, calendar: string | null | undefined, shift = 0): number | null {
  if (!value || !ISO_DAY.test(value)) return null
  const day = shiftDay(value.slice(0, 10), shift)
  if (calendar !== 'bikram_sambat') return Number(day.slice(0, 4))
  try {
    return gregorianToBs(day).year
  } catch {
    return null
  }
}

function span(start: number, end: number): string {
  if (end <= start) return String(start)
  const sameCentury = Math.floor(start / 100) === Math.floor(end / 100)
  return `${start}–${sameCentury ? String(end % 100).padStart(2, '0') : end}`
}

/**
 * `calendar` is the workspace calendar system ('bikram_sambat' or
 * 'gregorian'); anything else reads as Gregorian.
 */
export function academicYearLabel(year: AcademicYearForLabel | null | undefined, calendar?: string | null): string {
  const name = year?.name?.trim() ?? ''
  const slug = SLUG.exec(name)
  if (name && !slug) return name
  const start = yearOf(year?.startDate, calendar, INSIDE_DAYS)
  const end = yearOf(year?.endDate, calendar, -INSIDE_DAYS)
  if (start != null) return span(start, end ?? start)
  if (!slug) return ''
  const first = Number(slug[1])
  if (!slug[2]) return slug[1]
  return slug[2].length === 2 ? `${slug[1]}–${slug[2]}` : span(first, Number(slug[2]))
}
