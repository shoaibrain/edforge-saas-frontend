/**
 * URL state of Periods and bells (`/academics/setup/periods`, PD-01): the set
 * shown on desktop. Kept out of the page so the router can import it without
 * loading the page.
 */

export interface PeriodsSearch {
  /** The chosen set's key (`set:Upper`, `bell:<id>`); absent = the first set. */
  set?: string
}

export function validatePeriodsSearch(search: Record<string, unknown>): PeriodsSearch {
  return typeof search.set === 'string' && /^(set:.*|bell:.+)$/.test(search.set) ? { set: search.set } : {}
}
