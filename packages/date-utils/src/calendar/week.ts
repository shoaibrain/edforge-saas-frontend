/** The seven AD days of the week a day falls in, for the Week view and its title. */
import { addIsoDays } from '../school-date'

/** `day` is YYYY-MM-DD; the week starts on `weekStartsOn` (0 = Sunday, the default). */
export function weekDays(day: string, weekStartsOn = 0): string[] {
  const weekday = new Date(`${day.slice(0, 10)}T00:00:00Z`).getUTCDay()
  const first = addIsoDays(day.slice(0, 10), -((weekday - (weekStartsOn % 7) + 7) % 7))
  return Array.from({ length: 7 }, (_, i) => addIsoDays(first, i))
}
