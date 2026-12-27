/**
 * The school's day and the school's calendar.
 *
 * "Today" is the date in the workspace time zone, not the viewer's: a
 * Kathmandu school read from a laptop in Chicago is a day ahead in the US
 * evening, and every "today" query and header must name the school's day.
 *
 * A date-only value ("2013-05-10") is a calendar day and is never passed
 * through `Date` in the viewer's time zone, which shows the previous day west
 * of UTC. A timestamp becomes the day it falls on in the school's time zone.
 *
 * Defaults (calendar, time zone, date format) come from the workspace
 * settings the shell broadcasts; every option can be passed explicitly.
 */

import {
  getBsMonthDays,
  getBsMonthNames,
  getBsYearDays,
  MAX_BS_YEAR,
  MIN_BS_YEAR,
} from '@aibrains/shared-types'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { adMonthName, DAY_NAMES_EN, DAY_NAMES_NE } from './calendar/names'
import { nepaliClock } from './calendar/period-day'

export type SchoolDateStyle = 'long' | 'medium' | 'monthDay' | 'monthDayLong' | 'weekday' | 'numeric'

export interface SchoolDateOptions {
  /** 'bikram_sambat' or 'gregorian'. Defaults to the workspace calendar. */
  calendar?: string | null
  /** The zone a timestamp is read in. Defaults to the workspace time zone. */
  timeZone?: string | null
  /** The UI language: 'ne' prints Nepali month names and digits. */
  language?: string | null
  /** The order of a numeric Gregorian date. Defaults to the workspace format. */
  dateFormat?: string | null
  /** Add the Gregorian date after a Bikram Sambat one, where the school shows both. */
  secondary?: boolean
  /** Whether the school shows both. Defaults to the workspace setting; a settings preview passes its own. */
  dualDisplay?: boolean
}

export interface SchoolDateParts {
  primary: string
  secondary: string | null
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
const UTC_MIDNIGHT = /^(\d{4}-\d{2}-\d{2})T00:00:00(\.0+)?Z$/
const EMPTY = '—'
const NE_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९']

export function isIsoDay(value: unknown): value is string {
  return typeof value === 'string' && ISO_DAY.test(value)
}

/** The calendar day (YYYY-MM-DD) in a time zone; the device's day when the zone is missing or unknown. */
export function isoDateInTimeZone(timeZone: string | null | undefined, now: Date = new Date()): string {
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now)
      const part = (type: string) => parts.find((p) => p.type === type)?.value
      const year = part('year')
      const month = part('month')
      const day = part('day')
      if (year && month && day) return `${year}-${month}-${day}`
    } catch {
      // An unknown zone name falls through to the device's day.
    }
  }
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

function workspace() {
  return getSchoolContext().resolvedSettings
}

/** Nothing when the settings couldn't be read: their UTC stand-in would name the wrong day, so the device's clock is used. */
function workspaceZone() {
  const settings = workspace()
  return settings?.unread ? undefined : settings?.timezone
}

/** The school's date (YYYY-MM-DD). The time zone defaults to the workspace's. */
export function schoolToday(timeZone?: string | null, now: Date = new Date()): string {
  return isoDateInTimeZone(timeZone ?? workspaceZone(), now)
}

export type PartOfDay = 'morning' | 'afternoon' | 'evening'

/**
 * The part of the school's day a greeting names, on the school's clock (the workspace zone by
 * default), so Home and every module greet alike (#752 CAL-3): morning 05:00–11:59, afternoon
 * 12:00–16:59, evening otherwise (late night is still "Good evening").
 */
export function schoolPartOfDay(timeZone?: string | null, now: Date = new Date()): PartOfDay {
  let hour = now.getHours()
  const zone = timeZone ?? workspaceZone()
  if (zone) {
    try {
      hour = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: zone }).format(now)) % 24
    } catch {
      // An unknown zone name keeps the device's hour.
    }
  }
  if (hour >= 5 && hour < 12) return 'morning'
  if (hour >= 12 && hour < 17) return 'afternoon'
  return 'evening'
}

/** A calendar day moved by whole days, without any time-zone arithmetic. */
export function addIsoDays(day: string, days: number): string {
  const [y, m, d] = day.slice(0, 10).split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/**
 * The school's calendar day of a value: a date-only string as is, a timestamp
 * in the school's zone. A UTC-midnight timestamp is a date-only value sent as
 * an instant, so it keeps its date.
 */
export function schoolDayOf(value: string | Date | null | undefined, timeZone?: string | null): string | null {
  if (value == null || value === '') return null
  if (isIsoDay(value)) return value
  const midnight = typeof value === 'string' ? UTC_MIDNIGHT.exec(value) : null
  if (midnight) return midnight[1]
  const at = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(at.getTime())) return null
  return isoDateInTimeZone(timeZone ?? workspaceZone(), at)
}

function nepali(language: string | null | undefined): boolean {
  return typeof language === 'string' && /^ne(\b|[-_])/i.test(language)
}

function digits(text: string, ne: boolean): string {
  return ne ? text.replace(/\d/g, (d) => NE_DIGITS[Number(d)]) : text
}

/** A number or text in the UI language's digits: Devanagari in Nepali, as dates and money show them; unchanged otherwise. */
export function localDigits(value: string | number, language?: string | null): string {
  return digits(String(value), nepali(language))
}

function utcMidnight(day: string): Date {
  return new Date(`${day}T00:00:00Z`)
}

function adText(day: string, style: SchoolDateStyle, ne: boolean, dateFormat: string | null | undefined): string {
  if (style === 'numeric') {
    const [y, m, d] = day.split('-')
    const text =
      dateFormat === 'DD/MM/YYYY' ? `${d}/${m}/${y}`
        : dateFormat === 'MM/DD/YYYY' ? `${m}/${d}/${y}`
          : dateFormat === 'YYYY/MM/DD' ? `${y}/${m}/${d}`
            : day
    return digits(text, ne)
  }
  const text = ne ? neText(day, style) : enText(day, style)
  return style === 'weekday' ? `${weekdayName(day, ne)}, ${text}` : text
}

function enText(day: string, style: SchoolDateStyle): string {
  const options: Intl.DateTimeFormatOptions =
    style === 'monthDay' ? { month: 'short', day: 'numeric' }
      : style === 'monthDayLong' ? { month: 'long', day: 'numeric' }
      : style === 'medium' ? { year: 'numeric', month: 'short', day: 'numeric' }
        : { year: 'numeric', month: 'long', day: 'numeric' }
  return new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(utcMidnight(day))
}

function neText(day: string, style: SchoolDateStyle): string {
  const [y, m, d] = day.split('-').map(Number)
  const monthDay = `${adMonthName(m, 'ne')} ${d}`
  return digits(style === 'monthDay' ? monthDay : `${y} ${monthDay}`, true)
}

function weekdayName(day: string, ne: boolean): string {
  return (ne ? DAY_NAMES_NE : DAY_NAMES_EN)[utcMidnight(day).getUTCDay()]
}

const BS_AD_EPOCH_UTC_MS = Date.UTC(1943, 3, 14) // BS 2000-01-01 = AD 1943-04-14
const MS_PER_DAY = 86_400_000

/**
 * The Bikram Sambat date of a calendar day (YYYY-MM-DD), counted in UTC so it
 * is the same in every viewer's time zone. Null outside BS 2000–2090 or for an
 * unreadable day.
 */
export function bsOf(day: string): { year: number; month: number; day: number } | null {
  try {
    const [y, m, d] = day.split('-').map(Number)
    if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null
    let totalDays = Math.floor((Date.UTC(y, m - 1, d) - BS_AD_EPOCH_UTC_MS) / MS_PER_DAY)
    if (totalDays < 0) return null

    let bsYear = MIN_BS_YEAR
    while (bsYear <= MAX_BS_YEAR) {
      const yearDays = getBsYearDays(bsYear)
      if (totalDays < yearDays) break
      totalDays -= yearDays
      bsYear += 1
    }
    if (bsYear > MAX_BS_YEAR) return null

    let bsMonth = 1
    for (let month = 1; month <= 12; month += 1) {
      const monthDays = getBsMonthDays(bsYear, month)
      if (totalDays < monthDays) {
        bsMonth = month
        break
      }
      totalDays -= monthDays
    }

    return { year: bsYear, month: bsMonth, day: totalDays + 1 }
  } catch {
    return null
  }
}

function bsText(bs: { year: number; month: number; day: number }, day: string, style: SchoolDateStyle, ne: boolean): string {
  if (style === 'numeric') {
    return digits(`${bs.year}/${String(bs.month).padStart(2, '0')}/${String(bs.day).padStart(2, '0')}`, ne)
  }
  const month = getBsMonthNames(ne ? 'ne' : 'en')[bs.month - 1]
  const text = digits(style === 'monthDay' || style === 'monthDayLong' ? `${bs.day} ${month}` : `${bs.day} ${month} ${bs.year}`, ne)
  return style === 'weekday' ? `${weekdayName(day, ne)}, ${text}` : text
}

/** The Gregorian date shown after a Bikram Sambat one: "Nov 24" beside a day, "Nov 24, 2026" beside a full date. */
function secondaryStyle(style: SchoolDateStyle): SchoolDateStyle {
  if (style === 'numeric') return 'numeric'
  return style === 'monthDay' || style === 'monthDayLong' || style === 'weekday' ? 'monthDay' : 'medium'
}

/**
 * A date in the school's calendar. `primary` is in the workspace calendar;
 * `secondary` is the Gregorian date when a Bikram Sambat date asks for it.
 * Null for an empty or unreadable value.
 */
export function schoolDateParts(
  value: string | Date | null | undefined,
  style: SchoolDateStyle = 'medium',
  options: SchoolDateOptions = {},
): SchoolDateParts | null {
  const settings = workspace()
  const day = schoolDayOf(value, options.timeZone ?? workspaceZone())
  if (!day) return null
  const calendar = options.calendar ?? settings?.calendarSystem ?? 'gregorian'
  const dateFormat = options.dateFormat ?? settings?.dateFormat
  const ne = nepali(options.language)
  if (calendar !== 'bikram_sambat') return { primary: adText(day, style, ne, dateFormat), secondary: null }
  const bs = bsOf(day)
  // Outside the converter's range (BS 2000–2090) the Gregorian date names its calendar.
  if (!bs) return { primary: `${adText(day, style, ne, dateFormat)} AD`, secondary: null }
  return {
    primary: bsText(bs, day, style, ne),
    secondary: options.secondary && (options.dualDisplay ?? settings?.enableDualDateDisplay ?? true) ? adText(day, secondaryStyle(style), ne, dateFormat) : null,
  }
}

/** "Tuesday, 8 Mangsir 2083 · Nov 24" on Bikram Sambat with `secondary`, "Tuesday, November 24, 2026" otherwise. */
export function formatSchoolDate(
  value: string | Date | null | undefined,
  style: SchoolDateStyle = 'medium',
  options: SchoolDateOptions = {},
): string {
  const parts = schoolDateParts(value, style, options)
  if (!parts) return EMPTY
  return parts.secondary ? `${parts.primary} · ${parts.secondary}` : parts.primary
}

/** The time of a timestamp in the school's zone, in the UI language: "8:55 AM", "बिहान ८:५५". Empty for an unreadable value. */
export function formatSchoolTime(
  value: string | Date | null | undefined,
  options: Pick<SchoolDateOptions, 'timeZone' | 'language'> = {},
): string {
  if (value == null || value === '') return ''
  const at = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(at.getTime())) return ''
  const timeZone = options.timeZone ?? workspaceZone() ?? undefined
  if (nepali(options.language)) return nepaliClock(minuteOfDayIn(at, timeZone))
  try {
    return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone }).format(at)
  } catch {
    return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(at)
  }
}

function minuteOfDayIn(at: Date, timeZone: string | undefined): number {
  const read = (zone: string | undefined) => {
    const parts = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', hourCycle: 'h23', timeZone: zone }).formatToParts(at)
    const part = (type: string) => Number(parts.find((p) => p.type === type)?.value)
    return (part('hour') % 24) * 60 + part('minute')
  }
  try {
    return read(timeZone)
  } catch {
    return read(undefined)
  }
}

/** Both ends of a range in the school's calendar; null when either end is empty or unreadable. */
export function schoolDateRangeParts(
  from: string | Date | null | undefined,
  to: string | Date | null | undefined,
  style: SchoolDateStyle = 'medium',
  options: SchoolDateOptions = {},
): SchoolDateParts | null {
  const start = schoolDateParts(from, style, options)
  const end = schoolDateParts(to, style, options)
  if (!start || !end) return null
  return {
    primary: `${start.primary} – ${end.primary}`,
    secondary: start.secondary && end.secondary ? `${start.secondary} – ${end.secondary}` : null,
  }
}

/** "1 Baishakh 2083 – 30 Chaitra 2083", with the Gregorian range after it when `secondary` asks. */
export function formatSchoolDateRange(
  from: string | Date | null | undefined,
  to: string | Date | null | undefined,
  style: SchoolDateStyle = 'medium',
  options: SchoolDateOptions = {},
): string {
  const parts = schoolDateRangeParts(from, to, style, options)
  if (!parts) return EMPTY
  return parts.secondary ? `${parts.primary} · ${parts.secondary}` : parts.primary
}
