/** The drawn settings pages' way of saying a school day: the weekday and month day, and a run of days. */
import { bsOf, formatSchoolDate, weekdayName } from '@edforge/date-utils'
import type { PlanCalendar } from './plan'

interface Said {
  calendar: PlanCalendar
  language: string
}

/** "Monday, March 1". */
export function weekdayDay(iso: string, { calendar, language }: Said): string {
  const weekday = new Date(`${iso}T00:00:00Z`).getUTCDay()
  return `${weekdayName(weekday, language, 'long')}, ${formatSchoolDate(iso, 'monthDayLong', { calendar, language })}`
}

/** "August 24". */
export function monthDayText(iso: string, { calendar, language }: Said): string {
  return formatSchoolDate(iso, 'monthDayLong', { calendar, language })
}

/** Whether two days fall in one month of the school's calendar. */
export function sameMonth(from: string, to: string, calendar: PlanCalendar): boolean {
  if (calendar !== 'bikram_sambat') return from.slice(0, 7) === to.slice(0, 7)
  const [a, b] = [bsOf(from), bsOf(to)]
  return !!a && !!b && a.year === b.year && a.month === b.month
}
