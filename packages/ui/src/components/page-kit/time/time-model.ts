/** The Time layout's views (rulebook 5.9, DR-072): five periods, and Schedule as the list beside them. */
export type TimePeriod = 'day' | 'week' | 'month' | 'term' | 'year'
export type TimeView = TimePeriod | 'schedule'

export const TIME_PERIODS: readonly TimePeriod[] = ['day', 'week', 'month', 'term', 'year']

/** CL-6: D, W, M and Y switch views. Term has no letter (ruling R-7). */
export const VIEW_KEYS: Readonly<Partial<Record<TimePeriod, string>>> = { day: 'D', week: 'W', month: 'M', year: 'Y' }

/** What previous and next move by. Schedule moves by the week it loads. */
export function stepUnit(view: TimeView): TimePeriod {
  return view === 'schedule' ? 'week' : view
}

export interface TimeNavLabels {
  previous: (unit: string) => string
  next: (unit: string) => string
  today: string
  unit: (view: TimeView) => string
}

export const TIME_NAV_LABELS: TimeNavLabels = {
  previous: (u) => `Previous ${u}`,
  next: (u) => `Next ${u}`,
  today: 'Today',
  unit: (v) => stepUnit(v),
}


/** `.cal-ib`: a 36px round icon button on the page. */
export const TIME_ICON_BUTTON =
  'grid h-9 w-9 cursor-pointer place-items-center rounded-full border-0 bg-transparent p-0 text-text-primary hover:bg-[color-mix(in_srgb,rgb(var(--text-primary))_6%,transparent)]'
