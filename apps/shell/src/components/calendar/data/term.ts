import { addIsoDays } from '@edforge/date-utils'
import type { SchoolYear } from './school-year'

export interface SchoolTerm {
  id: string
  name: string
  start: string
  end: string
  /** The term's weeks with a school day in them, up to this one: a break is no week of the term. */
  week: number
}

const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay()

/** The term a day is in; none between terms. */
export function termAt({ terms, days }: Pick<SchoolYear, 'terms' | 'days'>, date: string, weekStart: number): SchoolTerm | null {
  const term = terms?.find((each) => each.startDate <= date && date <= each.endDate)
  if (!term) return null
  const weekOf = (day: string) => addIsoDays(day, -((weekday(day) - weekStart + 7) % 7))
  const last = addIsoDays(weekOf(date), 6)
  const weeks = new Set(days.filter((day) => day.isInstructionalDay && day.date >= term.startDate && day.date <= term.endDate && day.date <= last).map((day) => weekOf(day.date)))
  return { id: term.termId, name: term.name, start: term.startDate, end: term.endDate, week: weeks.size }
}
