/** Labels and props both planner layouts share. */
import { academicYearLabel, adMonthShort, bsMonthName, localDigits, schoolWeek, weekdayName } from '@edforge/date-utils'
import type { PlanHoliday } from './holidays'
import type { Ledger, PlanCalendar, PlanMonth, PlanTerm, PlanYear } from './plan'
import type { YearSearch } from './search'

export interface PlannerWeek {
  days: number[]
  text: string
  /** Why the week can't change now ("Locked while 2083 is open"), or null. */
  locked: string | null
  canChange: boolean
}

/** What a person who can change the calendar (`calendar:edit`) can open from the planner; null for everyone else. */
export interface PlannerWrite {
  /** Opens a term's editor (`?select=term:<id>`), or `new` to add one. */
  editTerm: (id: string) => void
  /** Opens a holiday's editor (`?select=holiday:<id>`), or `new` to add one. */
  editHoliday: (id: string) => void
  /** Opens the public holidays for the year's BS year; null for a Gregorian school. */
  addPublicHolidays: (() => void) | null
  /** Opens "Open <year>?" for a year still being set up; null otherwise. */
  openYear: (() => void) | null
  /** "1 Baishakh 2084" while the year hasn't started: Open is turned off until then. */
  opensFrom: string | null
  /** Makes an open year that isn't the current one current; null otherwise. */
  makeCurrent: (() => void) | null
  /** "2084 isn't set up yet": starts the year after the shown one while no later year exists; null otherwise. */
  startNext: { name: string; starts: string | null; start: () => void } | null
}

export interface PlannerProps {
  schoolId: string
  years: PlanYear[]
  year: PlanYear
  title: string
  months: PlanMonth[]
  terms: PlanTerm[]
  holidays: PlanHoliday[]
  /** Whether the holidays were read; an unread list is never shown as "No holidays yet". */
  holidaysRead: boolean
  ledger: Ledger | undefined
  ledgerFailed: boolean
  names: ReadonlyMap<string, string>
  today: string
  calendar: PlanCalendar
  language: string
  search: YearSearch
  setSearch: (next: Partial<YearSearch>) => void
  week: PlannerWeek
  onChangeWeek: () => void
  write: PlannerWrite | null
  /** "2084 is being set up · Show 2084": the later year still in planning, which hides Start next year; null otherwise. */
  nextPlanning: { name: string; show: () => void } | null
  /**
   * Opens Close the year (promote students, close enrollments) on the current
   * year, for a role that can promote (`grades:edit`) or close enrollments
   * (`enrollment:edit`); null otherwise.
   */
  closeYear: (() => void) | null
}

export function monthName(month: PlanMonth, calendar: PlanCalendar, language: string, form: 'long' | 'short' = 'long'): string {
  if (calendar === 'bikram_sambat') return bsMonthName(month.month, language, form)
  if (form === 'short') return adMonthShort(month.month, language)
  return new Intl.DateTimeFormat(language === 'ne' ? 'ne-NP' : 'en-US', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(month.year, month.month - 1, 1)))
}

/** The AD month a BS month starts in, as a short name ("Apr"); nothing for a Gregorian school. */
export function adMonthOf(month: PlanMonth, calendar: PlanCalendar, language: string): string {
  if (calendar !== 'bikram_sambat') return localDigits(String(month.year), language)
  return adMonthShort(Number(month.start.slice(5, 7)), language)
}

export function yearName(year: Pick<PlanYear, 'name' | 'startDate' | 'endDate'>, calendar: PlanCalendar, language: string): string {
  return localDigits(academicYearLabel(year, calendar) || year.name || '', language)
}

/** "Sun to Fri, Saturday off"; "Sun, Tue, Thu, Friday and Saturday off" when the days aren't a run. */
export function weekText(days: readonly number[], language: string, t: (key: string, options?: Record<string, unknown>) => string): string {
  const week = schoolWeek(days)
  const open = week.filter((d) => !d.off).map((d) => d.weekday)
  if (open.length === 0) return ''
  const run = open.every((d, i) => i === 0 || d === open[i - 1] + 1)
  const short = (d: number) => weekdayName(d, language, 'short')
  const range = run && open.length > 2 ? t('year.week.range', { from: short(open[0]), to: short(open[open.length - 1]) }) : open.map(short).join(', ')
  const off = week.filter((d) => d.off).map((d) => weekdayName(d.weekday, language))
  if (!off.length) return range
  const list = new Intl.ListFormat(language === 'ne' ? 'ne' : 'en', { type: 'conjunction' }).format(off)
  return `${range}, ${t('year.week.off', { days: list })}`
}
