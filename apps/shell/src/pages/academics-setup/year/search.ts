/**
 * URL state of the school year planner (`/academics/setup/year`, plan §3.2 and
 * amendment 3) and the old Settings URLs that land on it (§3.5). Kept out of
 * the page so the router can import it without loading the planner.
 */

export const YEAR_PANELS = ['terms', 'holidays'] as const
export type YearPanel = (typeof YEAR_PANELS)[number]

export interface YearSearch {
  /** The academic year shown (its id); absent = the open year. */
  year?: string
  panel?: YearPanel
  /** What is selected: `term:<id>`, `holiday:<id>` (`new` adds one) or `month:<n>` (1–12). */
  select?: string
}

const SELECT = /^(term:.+|holiday:.+|month:(?:[1-9]|1[0-2]))$/

export function validateYearSearch(search: Record<string, unknown>): YearSearch {
  const out: YearSearch = {}
  if (typeof search.year === 'string' && search.year.trim()) out.year = search.year
  if (typeof search.panel === 'string' && (YEAR_PANELS as readonly string[]).includes(search.panel)) out.panel = search.panel as YearPanel
  if (typeof search.select === 'string' && SELECT.test(search.select)) out.select = search.select
  return out
}

/**
 * Where an old `/settings/school/year?step=…` link lands while `calendarHomes`
 * is on, or null when it isn't the year's: `day` belongs to Periods and bells
 * (PD-01).
 */
export function legacyYearTarget(step: string | undefined): YearSearch | null {
  if (step === 'day') return null
  if (step === 'terms' || step === 'holidays') return { panel: step }
  return {}
}

/** A link into the school's year setup, in Academics (S2-12, W1-E1). */
export interface YearSetupLink {
  to: '/academics/setup/year' | '/academics/setup/periods'
  search: YearSearch
}

/**
 * Where an old-planner step (`dates`, `terms`, `holidays`, `day`) is set up now:
 * the School year planner with its panel, or Periods and bells for the school
 * day. Settings links here; it no longer has a school-year page of its own.
 */
export function yearSetupLink(step?: string): YearSetupLink {
  const target = legacyYearTarget(step)
  return target ? { to: '/academics/setup/year', search: target } : { to: '/academics/setup/periods', search: {} }
}

/** The same link as an href, for rows and anchors. */
export function yearSetupHref(step?: string): string {
  const { to, search } = yearSetupLink(step)
  return search.panel ? `${to}?panel=${search.panel}` : to
}

// "Open in the old planner" (School year, Periods and bells) lets a person reach
// the old planner for the rest of this page load, while the new pages can't
// write yet (plan §0.6).
let legacyPlannerAllowed = false

export function allowLegacyPlanner(): void {
  legacyPlannerAllowed = true
}

export function isLegacyPlannerAllowed(): boolean {
  return legacyPlannerAllowed
}
