/**
 * URL state of School day (`/academics/setup/day`): the shift form open on a
 * bell id, or on `new` to add one. Kept out of the page so the router can
 * import it without loading the page.
 */

export interface DaySearch {
  shift?: string
}

export const NEW_SHIFT = 'new'

export function validateDaySearch(search: Record<string, unknown>): DaySearch {
  return typeof search.shift === 'string' && /^[A-Za-z0-9_:-]{1,80}$/.test(search.shift) ? { shift: search.shift } : {}
}
