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
  /** What is selected on the timeline: `term:<id>` or `month:<n>` (1–12). */
  select?: string
}

const SELECT = /^(term:.+|month:(?:[1-9]|1[0-2]))$/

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
