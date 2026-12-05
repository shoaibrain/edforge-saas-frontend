/**
 * The school's months: the months of its own calendar (Bikram Sambat or
 * Gregorian) that an academic year spans, each with its AD start and end.
 * The monthly attendance report and the year switcher read these, so a BS
 * school sees Baishakh to Chaitra and a Gregorian school sees its own months.
 */
import { addIsoDays, bsOf, bsRange, getDaysInBSMonth } from '@edforge/date-utils'

export interface SchoolMonth {
  /** `YYYY-MM` in the school's calendar. */
  key: string
  year: number
  /** 1–12 in the school's calendar. */
  month: number
  /** First and last AD day, `YYYY-MM-DD`. */
  start: string
  end: string
  days: number
}

export type MonthState = 'done' | 'current' | 'future'

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

function bsMonth(year: number, month: number): SchoolMonth | null {
  const range = bsRange(year, month)
  return range ? { key: `${year}-${pad(month)}`, year, month, start: range.start, end: range.end, days: getDaysInBSMonth(year, month) } : null
}

function adMonth(year: number, month: number): SchoolMonth {
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return { key: `${year}-${pad(month)}`, year, month, start: `${year}-${pad(month)}-01`, end: `${year}-${pad(month)}-${pad(days)}`, days }
}

/** The school-calendar month holding an AD day. */
export function monthOf(day: string, calendarSystem: string): SchoolMonth {
  const iso = day.slice(0, 10)
  if (calendarSystem === 'bikram_sambat') {
    const bs = bsOf(iso)
    // Outside the converter's range (BS 2000–2090): read it as a Gregorian month.
    const month = bs && bsMonth(bs.year, bs.month)
    if (month) return month
  }
  return adMonth(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)))
}

/** Every school-calendar month that the academic year touches, in order. */
export function monthsOfYear(start: string, end: string, calendarSystem: string): SchoolMonth[] {
  const out: SchoolMonth[] = []
  let m = monthOf(start, calendarSystem)
  const last = end.slice(0, 10)
  for (let guard = 0; m.start <= last && guard < 24; guard += 1) {
    out.push(m)
    m = monthOf(addIsoDays(m.end, 1), calendarSystem)
  }
  return out
}

export function monthState(m: SchoolMonth, today: string): MonthState {
  if (today > m.end) return 'done'
  if (today < m.start) return 'future'
  return 'current'
}

/** "Oct 17 – Nov 15" (or "Oct 1 – 31"), read in UTC so no zone shifts the day. */
export function adSpanLabel(start: string, end: string, locale = 'en-US'): string {
  const s = new Date(`${start}T00:00:00Z`)
  const e = new Date(`${end}T00:00:00Z`)
  const month = (d: Date) => d.toLocaleDateString(locale, { month: 'short', timeZone: 'UTC' })
  const day = (d: Date) => d.toLocaleDateString(locale, { day: 'numeric', timeZone: 'UTC' })
  return month(s) === month(e) ? `${month(s)} ${day(s)} – ${day(e)}` : `${month(s)} ${day(s)} – ${month(e)} ${day(e)}`
}
