/** "Wednesday, February 10, 2027" from "2027-02-10". */
export function longDay(day: string, language = 'en'): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString(language.startsWith('ne') ? 'ne-NP' : 'en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}
