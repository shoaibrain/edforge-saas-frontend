/** Labels and props both year page layouts share. */
import type { CalendarDayInput } from '@edforge/ui'
import { academicYearLabel, adMonthShort, bsMonthName, formatSchoolDate, formatSchoolDateRange, localDigits, schoolWeek, weekdayName } from '@edforge/date-utils'
import { spanDays, type PlanDay, type PlanEvent, type PlanHoliday } from './holidays'
import { monthIndexOf, type Ledger, type PlanCalendar, type PlanMonth, type PlanTerm, type PlanYear } from './plan'
import type { YearSearch } from './search'

export interface PlannerWeek {
  days: number[]
  text: string
  /** While a year is open the week is locked: the open year's name, and the next year's when it is known. */
  lock: { year: string; next: string | null } | null
  canChange: boolean
  /** "From 1 March: Monday to Thursday", while a saved change hasn't started. */
  coming?: string | null
}

/** What a person who can change the calendar (`calendar:edit`) can open from the planner; null for everyone else. */
export interface PlannerWrite {
  /** Opens a term's editor (`?select=term:<id>`), or `new` to add one. */
  editTerm: (id: string) => void
  /** Opens a holiday's editor (`?select=holiday:<id>`), or `new` to add one. */
  editHoliday: (id: string) => void
  editEvent: (id: string) => void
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
  /** School events, monthly tests and short days: they keep the day a school day. */
  events: PlanEvent[]
  /** Whether the holidays were read; an unread list is never shown as "No holidays yet". */
  holidaysRead: boolean
  ledger: Ledger | undefined
  ledgerFailed: boolean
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
  /** Opens Edit year (name, and dates while the year is being set up); null for people who can't change it. */
  editYear: (() => void) | null
  /** Each day's classification for the mini months, by AD day. */
  days: Readonly<Record<string, CalendarDayInput>>
  /** The BS year the shown year runs in; null for a Gregorian school. */
  bsYear: number | null
  /** Whether a year is the school's current one (the setup step bar's School year step). */
  hasCurrentYear: boolean
}

export function monthName(month: PlanMonth, calendar: PlanCalendar, language: string, form: 'long' | 'short' = 'long'): string {
  if (calendar === 'bikram_sambat') return bsMonthName(month.month, language, form)
  if (form === 'short') return adMonthShort(month.month, language)
  return new Intl.DateTimeFormat(language === 'ne' ? 'ne-NP' : 'en-US', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(month.year, month.month - 1, 1)))
}

export function yearName(year: Pick<PlanYear, 'name' | 'startDate' | 'endDate'>, calendar: PlanCalendar, language: string): string {
  return localDigits(academicYearLabel(year, calendar) || year.name || '', language)
}

/** The days a school meets, said in full: "Monday to Thursday", "Sunday, Tuesday and Thursday". */
export function openDaysText(days: readonly number[], language: string, t: (key: string, options?: Record<string, unknown>) => string): string {
  const open = schoolWeek(days).filter((d) => !d.off).map((d) => d.weekday)
  const run = open.length > 2 && open.every((d, i) => i === 0 || d === open[i - 1] + 1)
  if (run) return t('year.week.range', { from: weekdayName(open[0], language), to: weekdayName(open[open.length - 1], language) })
  return new Intl.ListFormat(language === 'ne' ? 'ne' : 'en', { type: 'conjunction' }).format(open.map((d) => weekdayName(d, language)))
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

type T = (key: string, o?: Record<string, unknown>) => string

const DAY_MS = 86_400_000
const diff = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS)

export type TermState = 'done' | 'now' | 'next'

/** Done, now, or the next one to come; null for a later term. */
export function termStateOf(term: PlanTerm, terms: readonly PlanTerm[], today: string): TermState | null {
  if (term.end < today) return 'done'
  if (term.start <= today) return 'now'
  return terms.find((x) => x.start > today)?.id === term.id ? 'next' : null
}

/** How much of the term has gone, 0 to 1, counted in days. */
export function termProgress(term: PlanTerm, today: string): number {
  if (today < term.start) return 0
  if (today > term.end) return 1
  return (diff(term.start, today) + 1) / (diff(term.start, term.end) + 1)
}

const TONES = [
  { dot: 'bg-[rgb(var(--chart-seq-2))]', chip: 'bg-[rgb(var(--chart-seq-2))] text-[rgb(var(--area-academics-ink))]' },
  { dot: 'bg-[rgb(var(--chart-seq-3))]', chip: 'bg-[rgb(var(--chart-seq-3))] text-[rgb(var(--area-academics-ink))]' },
  { dot: 'bg-[rgb(var(--chart-seq-4))]', chip: 'bg-[rgb(var(--chart-seq-4))] text-[rgb(var(--text-inverted))]' },
  { dot: 'bg-[rgb(var(--chart-seq-5))]', chip: 'bg-[rgb(var(--chart-seq-5))] text-[rgb(var(--text-inverted))]' },
]

/** A term's colour, as the month ribbon gives terms: lighter first, darker later. */
export function termTone(index: number, count: number) {
  const slots = count <= 1 ? [1] : count === 2 ? [0, 2] : count === 3 ? [0, 1, 2] : [0, 1, 2, 3]
  return TONES[slots[Math.min(index, slots.length - 1)] ?? 0]
}

/** "Baishakh – Shrawan · exams 20–27 Shrawan"; the exam part is `null` when the term has no exam week. */
export function termLine(term: PlanTerm, months: readonly PlanMonth[], calendar: PlannerProps['calendar'], language: string, t: T): { months: string; exams: string | null } {
  const from = months[monthIndexOf(months, term.start)]
  const to = months[monthIndexOf(months, term.end)]
  const span =
    from && to
      ? from.key === to.key
        ? monthName(from, calendar, language)
        : t('year.terms.monthRange', { from: monthName(from, calendar, language), to: monthName(to, calendar, language) })
      : formatSchoolDateRange(term.start, term.end, 'monthDay', { calendar, language })
  const week = term.examStart && term.examEnd ? { start: term.examStart, end: term.examEnd } : term.examOnCalendar
  const exams = week ? t('year.terms.exams', { range: formatSchoolDateRange(week.start, week.end, 'monthDay', { calendar, language }) }) : null
  return { months: span, exams }
}

/** "15 Ashwin to 2 Kartik · 15 days". */
export function holidayLine(holiday: PlanDay, calendar: PlannerProps['calendar'], language: string, t: T): string {
  const end = holiday.endDate && holiday.endDate.slice(0, 10) !== holiday.date.slice(0, 10) ? holiday.endDate : null
  const dates = end ? formatSchoolDateRange(holiday.date, end, 'monthDay', { calendar, language }) : formatSchoolDate(holiday.date, 'monthDay', { calendar, language })
  const days = spanDays(holiday.date, end ?? undefined)
  return `${dates} · ${t('year.terms.days', { count: days, n: localDigits(String(days), language) })}`
}

/** The next holiday that hasn't ended, and how many days until it starts (0 while it runs). */
export function nextHoliday(holidays: readonly PlanHoliday[], today: string): { holiday: PlanHoliday; inDays: number } | null {
  const holiday = holidays.find((h) => (h.endDate ?? h.date).slice(0, 10) >= today)
  if (!holiday) return null
  return { holiday, inDays: Math.max(0, diff(today, holiday.date.slice(0, 10))) }
}
