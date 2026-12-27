import { formatSchoolDate } from '@edforge/date-utils'

/** The day under a page's title, in the school's calendar: "Wednesday, February 10, 2027", or the Bikram Sambat date with the Gregorian one beside it where the school shows both. */
export function longDay(day: string, language = 'en'): string {
  return formatSchoolDate(day, 'weekday', { language, secondary: true })
}
