/**
 * The shell reads one page of schools (`GET /schools`, 50 a page) and keeps no
 * cursor, so a full page means "at least this many". Totals built on it say
 * "every school" instead of a number that may be short (no partial totals).
 */
export const SCHOOL_PAGE_SIZE = 50

/** The number of schools when it is known to be complete; null otherwise. */
export function countedSchools(available: readonly unknown[], loadFailed: boolean): number | null {
  if (loadFailed || available.length >= SCHOOL_PAGE_SIZE) return null
  return available.length
}
