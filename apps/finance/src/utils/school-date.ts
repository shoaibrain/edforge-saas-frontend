/** A calendar day as a Date at that day's local midnight, for calendar math that uses local getters. */
export function localDateOf(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** A paid date after the school's today is refused: money cannot have arrived tomorrow. */
export function isFuturePaidDate(paidDate: string, schoolToday: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(paidDate) && paidDate > schoolToday
}
