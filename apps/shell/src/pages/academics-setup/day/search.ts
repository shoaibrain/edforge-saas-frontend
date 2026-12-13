/**
 * URL state of School day (`/academics/setup/day`): the shift form open on a
 * bell id, or on `new` to add one. Kept out of the page so the router can
 * import it without loading the page.
 */

export interface DaySearch {
  shift?: string
  /** With shift=new: the bell whose new timings this is (winter hours). */
  from?: string
}

export const NEW_SHIFT = 'new'

const ID = /^[A-Za-z0-9_:-]{1,80}$/

export function validateDaySearch(search: Record<string, unknown>): DaySearch {
  if (typeof search.shift !== 'string' || !ID.test(search.shift)) return {}
  return search.shift === NEW_SHIFT && typeof search.from === 'string' && ID.test(search.from) ? { shift: search.shift, from: search.from } : { shift: search.shift }
}
