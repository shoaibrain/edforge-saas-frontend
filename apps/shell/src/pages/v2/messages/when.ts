import { addIsoDays, formatSchoolDate, formatSchoolTime, schoolDayOf } from '@edforge/date-utils'

export interface When {
  timeZone?: string | null
  language: string
  /** The school's day, YYYY-MM-DD. */
  today: string
  yesterdayWord: string
}

const dayOf = (iso: string, timeZone?: string | null) => schoolDayOf(iso, timeZone) ?? iso.slice(0, 10)

/** A list row's time: the clock for today, "Yesterday", else the month and day. */
export function listTime(iso: string, w: When): string {
  const day = dayOf(iso, w.timeZone)
  if (day === w.today) return formatSchoolTime(iso, { timeZone: w.timeZone, language: w.language })
  if (day === addIsoDays(w.today, -1)) return w.yesterdayWord
  return formatSchoolDate(day, 'monthDay', { language: w.language, timeZone: w.timeZone })
}
