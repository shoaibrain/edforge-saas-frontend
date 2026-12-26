import { formatSchoolDate, weekdayName } from '@edforge/date-utils'

export const weekday = (day: string, language: string) => weekdayName(new Date(`${day}T00:00:00Z`).getUTCDay(), language)
/** "Wednesday, Feb 10": the drawn day, in the school's calendar. */
export const dayWords = (day: string, language: string) => `${weekday(day, language)}, ${formatSchoolDate(day, 'monthDay')}`
