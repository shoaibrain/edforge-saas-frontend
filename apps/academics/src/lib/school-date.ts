import { formatSchoolDate } from '@aibrains/shared-types'

/**
 * "May 16, 2026" for a calendar day. Read in UTC: the shared formatter parses
 * the day as UTC midnight and prints local time, which shows the previous day
 * west of UTC.
 */
export function adDate(day: string): string {
  const d = new Date(`${day.slice(0, 10)}T00:00:00Z`)
  return Number.isNaN(d.getTime()) ? day : d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
}

/** A calendar day in the school's calendar: "2 Jestha 2083" (BS) or the AD date. */
export function longDate(day: string, calendar: string): string {
  return calendar === 'bikram_sambat' ? formatSchoolDate(day.slice(0, 10), calendar, 'long') : adDate(day)
}
