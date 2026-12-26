import { localDigits } from '@edforge/date-utils'

/** "9:45 AM" from a wall time "09:45", or from an instant read in the school's zone. */
export function clockText(value: string, language: string, timeZone?: string): string {
  const wall = /^\d{2}:\d{2}/.test(value)
  const text = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: wall ? 'UTC' : timeZone })
    .format(new Date(wall ? `1970-01-01T${value.slice(0, 5)}:00Z` : value))
  return localDigits(text, language)
}
