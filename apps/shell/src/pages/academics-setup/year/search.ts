/**
 * URL state of the school year planner (`/academics/setup/year`, plan §3.2 and
 * amendment 3) and the links into it by step. Kept out of the page so the
 * router can import it without loading the planner.
 */

const YEAR_PANELS = ['terms', 'holidays'] as const
export type YearPanel = (typeof YEAR_PANELS)[number]

export interface YearSearch {
  /** The academic year shown (its id); absent = the open year. */
  year?: string
  panel?: YearPanel
  /** What is selected: `term:<id>`, `holiday:<id>`, `event:<id>` (`new` adds one) or `month:<n>` (1–12). */
  select?: string
  /** The phone's year at a glance (PhoneYearGlance), or the form that starts a school's first year (SET-B3). */
  view?: 'glance' | 'start'
  /** The term sheet on the drawn settings page: a term's id, or `new`. */
  term?: string
  /** The planner itself, opened from the drawn settings page. */
  manage?: true
}

const SELECT = /^(term:.+|holiday:.+|event:.+|month:(?:[1-9]|1[0-2]))$/

export function validateYearSearch(search: Record<string, unknown>): YearSearch {
  const out: YearSearch = {}
  if (typeof search.year === 'string' && search.year.trim()) out.year = search.year
  if (typeof search.panel === 'string' && (YEAR_PANELS as readonly string[]).includes(search.panel)) out.panel = search.panel as YearPanel
  if (typeof search.select === 'string' && SELECT.test(search.select)) out.select = search.select
  if (search.view === 'glance' || search.view === 'start') out.view = search.view
  if (typeof search.term === 'string' && search.term.trim()) out.term = search.term
  if (search.manage) out.manage = true
  return out
}

/**
 * The planner's search for a year-setup step (`dates`, `terms`, `holidays`),
 * or null when it isn't the year's: `day` belongs to the School day page (SET-B5).
 * The old Settings year URL's `?step=` maps the same way in the legacy table
 * (router/legacy-redirects.ts).
 */
export function legacyYearTarget(step: string | undefined): YearSearch | null {
  if (step === 'day') return null
  if (step === 'terms' || step === 'holidays') return { panel: step }
  return {}
}

/** A link into the school's year setup, in Academics (S2-12, W1-E1). */
export interface YearSetupLink {
  to: '/academics/setup/year' | '/academics/setup/day'
  search: YearSearch
}

/**
 * Where an old-planner step (`dates`, `terms`, `holidays`, `day`) is set up now:
 * the School year planner with its panel, or the School day page. Settings links here; it no longer has a school-year page of its own.
 */
export function yearSetupLink(step?: string): YearSetupLink {
  const target = legacyYearTarget(step)
  return target ? { to: '/academics/setup/year', search: target } : { to: '/academics/setup/day', search: {} }
}

/** The same link as an href, for rows and anchors. */
export function yearSetupHref(step?: string): string {
  const { to, search } = yearSetupLink(step)
  return search.panel ? `${to}?panel=${search.panel}` : to
}
