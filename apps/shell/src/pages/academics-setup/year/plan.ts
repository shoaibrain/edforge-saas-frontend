/**
 * The school year planner's arithmetic (SY-02a, SY-08): the year's months,
 * its figures and each month's school days and closures, all read from the
 * ADR-04 ledger (`GET /academics/attendance/school-calendar`), so the planner's
 * numbers are the ledger's. Terms come from the grading periods; closure names
 * from the year's calendar dates. Nothing is invented: a figure the reads
 * don't give is left out.
 */
import { bsOf, bsRange, getDaysInBSMonth } from '@edforge/date-utils'

export type PlanCalendar = 'bikram_sambat' | 'gregorian'

export interface LedgerDay {
  date: string
  isInstructionalDay: boolean
  reason?: string
  /** The holiday or closure named on the day's calendar date. */
  name?: string
}

export interface Ledger {
  calendarSystem?: PlanCalendar
  schoolWeek?: number[]
  instructionalDays: number
  months: { calendarMonth: string; startDate: string; endDate: string; instructionalDays: number }[]
  days: LedgerDay[]
}

export interface PlanYear {
  id: string
  name?: string
  status?: string
  isCurrent?: boolean
  startDate: string
  endDate: string
}

export interface PlanMonth {
  /** The ledger's month key: "2083-03" (Ashadh 2083) for a BS school. */
  key: string
  year: number
  /** 1–12 in the school's calendar. */
  month: number
  start: string
  end: string
  length: number
}

export interface PlanTerm {
  id: string
  name: string
  start: string
  end: string
  examStart?: string
  examEnd?: string
  /** An exam block on the calendar inside the term, shown when the term has no exam week of its own (#1070); never saved on the term. */
  examOnCalendar?: { start: string; end: string }
  sequence?: number
  termType?: string
}

export type YearStatus = 'settingUp' | 'open' | 'closing' | 'closed'

/** Reasons that close the school, as opposed to the weekly day off or days outside the year. */
const CLOSED_REASONS = new Set(['holiday', 'vacation', 'break', 'non_instructional'])
/** Calendar-date event types that close the school (names only; counts come from the ledger). */
const CLOSED_EVENTS = new Set(['holiday', 'student_holiday', 'break', 'weather_day', 'non_instructional_day', 'teacher_only', 'in_service'])

const day = (iso: string) => iso.slice(0, 10)
const pad = (n: number) => String(n).padStart(2, '0')
const DAY_MS = 86_400_000
const diffDays = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS)

export function isClosed(d: LedgerDay): boolean {
  return !d.isInstructionalDay && !!d.reason && CLOSED_REASONS.has(d.reason)
}

/** The BS year an academic year runs in: the year of its middle day. */
export function bsYearOf(year: Pick<PlanYear, 'startDate' | 'endDate'>): number | null {
  const start = day(year.startDate)
  const end = day(year.endDate)
  if (!start || !end) return null
  const mid = new Date((Date.parse(start) + Date.parse(end)) / 2).toISOString().slice(0, 10)
  return bsOf(mid)?.year ?? null
}

/** The year's months: Baishakh to Chaitra for a BS school, the AD months the year spans otherwise. */
export function planMonths(calendar: PlanCalendar, year: Pick<PlanYear, 'startDate' | 'endDate'>): PlanMonth[] {
  if (calendar === 'bikram_sambat') {
    const y = bsYearOf(year)
    if (!y) return []
    const months: PlanMonth[] = []
    for (let m = 1; m <= 12; m += 1) {
      const range = bsRange(y, m)
      if (!range) return []
      months.push({ key: `${y}-${pad(m)}`, year: y, month: m, start: range.start, end: range.end, length: getDaysInBSMonth(y, m) })
    }
    return months
  }
  const start = day(year.startDate)
  const end = day(year.endDate)
  if (!start || !end || end < start) return []
  const months: PlanMonth[] = []
  let [y, m] = start.split('-').map(Number)
  while (`${y}-${pad(m)}` <= end.slice(0, 7) && months.length < 13) {
    const length = new Date(Date.UTC(y, m, 0)).getUTCDate()
    months.push({ key: `${y}-${pad(m)}`, year: y, month: m, start: `${y}-${pad(m)}-01`, end: `${y}-${pad(m)}-${pad(length)}`, length })
    m += 1
    if (m > 12) {
      m = 1
      y += 1
    }
  }
  return months
}

/** The range the planner asks the ledger for: the BS year, or the academic year's own dates. */
export function ledgerRange(months: readonly PlanMonth[]): { from: string; to: string } | null {
  if (!months.length) return null
  return { from: months[0].start, to: months[months.length - 1].end }
}

export interface YearFigures {
  total: number
  done: number
  left: number
  closed: number
}

/** School days in all, done (up to and including today), left after today, and days closed. */
export function yearFigures(ledger: Ledger, today: string): YearFigures {
  let done = 0
  let left = 0
  let closed = 0
  for (const d of ledger.days) {
    if (d.isInstructionalDay) {
      if (day(d.date) <= today) done += 1
      else left += 1
    } else if (isClosed(d)) closed += 1
  }
  return { total: ledger.instructionalDays, done, left, closed }
}

/** A month's school days, as the ledger counts them. */
export function monthSchoolDays(ledger: Ledger, month: PlanMonth): number {
  const row = ledger.months.find((m) => m.calendarMonth === month.key)
  if (row) return row.instructionalDays
  return ledger.days.filter((d) => d.isInstructionalDay && month.start <= day(d.date) && day(d.date) <= month.end).length
}

/** School days between two dates (inclusive), counted from the ledger's days. */
export function schoolDaysBetween(ledger: Ledger, from: string, to: string): number {
  return ledger.days.filter((d) => d.isInstructionalDay && from <= day(d.date) && day(d.date) <= to).length
}

export interface CalendarDateLike {
  date: string
  calendarEvents?: { eventType: string; description?: string }[]
  /** A bell set on the date itself. */
  bellScheduleId?: string | null
}

/** Each closed day's name, from the year's calendar dates. */
export function closureNames(dates: readonly CalendarDateLike[]): Map<string, string> {
  const names = new Map<string, string>()
  for (const d of dates) {
    const named = d.calendarEvents?.find((e) => CLOSED_EVENTS.has(e.eventType) && e.description?.trim())
    if (named) names.set(day(d.date), named.description!.trim())
  }
  return names
}

export interface MonthClosures {
  /** Closed days in the month. */
  days: number
  /** Every named closure in the month, in date order. */
  groups: { name: string; days: number; first: string; last: string }[]
  /** Those of three days or more (Summer, Dashain). */
  named: { name: string; days: number; first: string; last: string }[]
  /** Closed days not in a named closure. */
  other: number
}

export function monthClosures(ledger: Ledger, month: PlanMonth, names: ReadonlyMap<string, string>): MonthClosures {
  const closed = ledger.days.filter((d) => isClosed(d) && month.start <= day(d.date) && day(d.date) <= month.end)
  const groups = new Map<string, { name: string; days: number; first: string; last: string }>()
  for (const d of closed) {
    const name = names.get(day(d.date))
    if (!name) continue
    const g = groups.get(name)
    if (g) {
      g.days += 1
      g.last = day(d.date)
    } else groups.set(name, { name, days: 1, first: day(d.date), last: day(d.date) })
  }
  const all = [...groups.values()]
  const named = all.filter((g) => g.days >= 3)
  const inNamed = named.reduce((sum, g) => sum + g.days, 0)
  return { days: closed.length, groups: all, named, other: closed.length - inNamed }
}

export interface PeriodLike {
  id: string
  name: string
  sequence?: number
  startDate: string
  endDate: string
  examStartDate?: string
  examEndDate?: string
  termType?: string
}

/** The year's terms in date order (they never overlap), the sequence breaking a tie. */
export function termsOf(periods: readonly PeriodLike[]): PlanTerm[] {
  return [...periods]
    .sort((a, b) => a.startDate.localeCompare(b.startDate) || (a.sequence ?? 0) - (b.sequence ?? 0))
    .map((p) => ({
      id: p.id,
      name: p.name,
      start: day(p.startDate),
      end: day(p.endDate),
      ...(p.examStartDate && p.examEndDate ? { examStart: day(p.examStartDate), examEnd: day(p.examEndDate) } : {}),
      ...(p.sequence !== undefined ? { sequence: p.sequence } : {}),
      ...(p.termType ? { termType: p.termType } : {}),
    }))
}

/** The month (0-based index) a day falls in, or -1 outside the year's months. */
export function monthIndexOf(months: readonly PlanMonth[], iso: string): number {
  return months.findIndex((m) => m.start <= iso && iso <= m.end)
}

/** The day of its month (1-based) a date is. */
export function dayOfMonth(month: PlanMonth, iso: string): number {
  return diffDays(month.start, iso) + 1
}

/** The columns a term spans on the 12-month timeline (0-based, inclusive), clamped to the year. */
export function termColumns(months: readonly PlanMonth[], term: PlanTerm): { from: number; to: number } | null {
  if (!months.length || term.end < months[0].start || term.start > months[months.length - 1].end) return null
  const from = term.start < months[0].start ? 0 : monthIndexOf(months, term.start)
  const to = term.end > months[months.length - 1].end ? months.length - 1 : monthIndexOf(months, term.end)
  return from < 0 || to < 0 ? null : { from, to }
}

/**
 * The lane (0-based) each term's band sits in on the timeline, so two terms
 * that share a month column never cover each other: a short term in the same
 * month as its neighbours gets a lane of its own, and its band opens it.
 * Terms in date order (termsOf); a term outside the year gets lane 0.
 */
export function termLanes(months: readonly PlanMonth[], terms: readonly PlanTerm[]): number[] {
  const lastColumn: number[] = []
  return terms.map((term) => {
    const span = termColumns(months, term)
    if (!span) return 0
    let lane = lastColumn.findIndex((last) => last < span.from)
    if (lane < 0) lane = lastColumn.length
    lastColumn[lane] = span.to
    return lane
  })
}

/** The term a month belongs to: the one sharing the most of its days, or -1. */
export function termOfMonth(month: PlanMonth, terms: readonly PlanTerm[]): number {
  let best = -1
  let most = 0
  terms.forEach((term, i) => {
    const from = term.start > month.start ? term.start : month.start
    const to = term.end < month.end ? term.end : month.end
    const shared = to < from ? 0 : diffDays(from, to) + 1
    if (shared > most) {
      most = shared
      best = i
    }
  })
  return best
}

/** Setting up, open, closing (its last month has begun) or closed. */
export function yearStatus(year: Pick<PlanYear, 'status'>, months: readonly PlanMonth[], today: string): YearStatus {
  if (year.status === 'completed' || year.status === 'archived') return 'closed'
  if (year.status !== 'active') return 'settingUp'
  const last = months[months.length - 1]
  return last && today >= last.start ? 'closing' : 'open'
}

/** The year a planner opens on: the open one, else the current, else the first. */
export function defaultYear<T extends Pick<PlanYear, 'status' | 'isCurrent'>>(years: readonly T[]): T | null {
  return years.find((y) => y.status === 'active') ?? years.find((y) => y.isCurrent) ?? years[0] ?? null
}

/** Where today sits across the timeline, as a fraction of its width; null outside the year. */
export function todayFraction(months: readonly PlanMonth[], today: string): number | null {
  const i = monthIndexOf(months, today)
  if (i < 0) return null
  return (i + (dayOfMonth(months[i], today) - 0.5) / months[i].length) / months.length
}
