import { formatSchoolDate } from '@edforge/date-utils'

/** "May 16, 2026" for a calendar day, whatever the viewer's time zone. */
export function adDate(day: string): string {
  return formatSchoolDate(day, 'long', { calendar: 'gregorian' })
}

/** A calendar day in the school's calendar: "2 Jestha 2083" (BS) or the AD date. */
export function longDate(day: string, calendar: string): string {
  return formatSchoolDate(day, 'long', { calendar })
}
