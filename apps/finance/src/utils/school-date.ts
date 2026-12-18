
/** A paid date after the school's today is refused: money cannot have arrived tomorrow. */
export function isFuturePaidDate(paidDate: string, schoolToday: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(paidDate) && paidDate > schoolToday
}
