/** A calendar day as a Date at that day's local midnight, for calendar math that uses local getters. */
export function localDateOf(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/**
 * A calendar day as the instant of its UTC midnight. An ISO due date parses
 * to UTC midnight too, so the whole days between them are calendar days,
 * whatever the browser's time zone.
 */
export function utcDayStart(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`)
}

/** A paid date after the school's today is refused: money cannot have arrived tomorrow. */
export function isFuturePaidDate(paidDate: string, schoolToday: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(paidDate) && paidDate > schoolToday
}
