import { addIsoDays, formatSchoolDate, formatSchoolTime, schoolDayOf } from '@edforge/date-utils'

export interface When {
  timeZone?: string | null
  language: string
  /** The school's day, YYYY-MM-DD. */
  today: string
  yesterdayWord: string
}

const weekdayName = (day: string, language: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString(language.startsWith('ne') ? 'ne-NP' : 'en-US', { weekday: 'long', timeZone: 'UTC' })

const dayOf = (iso: string, timeZone?: string | null) => schoolDayOf(iso, timeZone) ?? iso.slice(0, 10)

/** A list row's time: the clock for today, "Yesterday", the weekday within the week, else the month and day. */
export function listTime(iso: string, w: When): string {
  const day = dayOf(iso, w.timeZone)
  if (day === w.today) return formatSchoolTime(iso, { timeZone: w.timeZone, language: w.language })
  if (day === addIsoDays(w.today, -1)) return w.yesterdayWord
  if (day < w.today && day > addIsoDays(w.today, -7)) return weekdayName(day, w.language)
  return formatSchoolDate(day, 'monthDay', { language: w.language, timeZone: w.timeZone })
}

/** Today's line reads "Wednesday, Feb 10"; an older day already leads with its weekday. */
export const dayDate = (day: string, when: When) => {
  const style = { language: when.language, timeZone: when.timeZone }
  const monthDay = formatSchoolDate(day, 'monthDay', style)
  return day === when.today ? `${formatSchoolDate(day, 'weekday', style).split(',')[0]}, ${monthDay}` : monthDay
}
