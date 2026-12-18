/**
 * One student's term, from the reads the record makes: the student's marked
 * days (GET /academics/attendance/student/:id), the school-calendar ledger
 * for the term (GET /academics/attendance/school-calendar) and the school's
 * months. Pure, so the strip, the facts and the month calendar agree.
 */
import type { TermStripDay } from '@edforge/ui'
import { addIsoDays, adMonthShort, bsMonthName } from '@edforge/date-utils'
import type { SchoolMonth } from './calendar'

export interface TermMark {
  date: string
  status: string
  notes?: string
  sectionId?: string
}

export interface TermLedgerDay {
  isInstructionalDay: boolean
  reason?: string
}

export type DayMark = 'present' | 'absent' | 'late'

export interface MarkedDay {
  date: string
  mark: DayMark
  note: string | null
}

const ATTENDED = new Set(['present', 'remote'])
const LATE = new Set(['late', 'tardy', 'half_day', 'early_departure'])
const AWAY = new Set(['absent', 'excused'])

function markOf(status: string): DayMark | null {
  if (ATTENDED.has(status)) return 'present'
  if (LATE.has(status)) return 'late'
  if (AWAY.has(status)) return 'absent'
  return null
}

/** One mark per day, the day's school mark over a period mark, inside [from, to]. */
export function markedDays(records: readonly TermMark[] | undefined, from: string, to: string): Map<string, MarkedDay> {
  const days = new Map<string, MarkedDay & { school: boolean }>()
  for (const r of records ?? []) {
    const date = r.date.slice(0, 10)
    if (date < from || date > to) continue
    const mark = markOf(r.status)
    if (!mark) continue
    const school = !r.sectionId
    const had = days.get(date)
    if (!had || (school && !had.school)) days.set(date, { date, mark, note: r.notes?.trim() || null, school })
  }
  return new Map([...days].map(([d, { school: _school, ...v }]) => [d, v]))
}

export interface TermCounts {
  /** Days with a mark. */
  marked: number
  absent: number
  late: number
  /** At school (present or late) ÷ marked, 0–100; null with no marks. */
  rate: number | null
}

export function termCounts(days: ReadonlyMap<string, MarkedDay>): TermCounts {
  let absent = 0
  let late = 0
  for (const d of days.values()) {
    if (d.mark === 'absent') absent += 1
    if (d.mark === 'late') late += 1
  }
  const marked = days.size
  return { marked, absent, late, rate: marked ? Math.round((100 * (marked - absent)) / marked) : null }
}

export interface DayContext {
  from: string
  to: string
  today: string
  days: ReadonlyMap<string, MarkedDay>
  /** The school-calendar ledger for the term; null when it can't be read. */
  ledger: ReadonlyMap<string, TermLedgerDay> | null
}

export function dayKind(date: string, c: DayContext): TermStripDay {
  if (date < c.from || date > c.to) return 'outside'
  const ledger = c.ledger?.get(date)
  if (ledger && !ledger.isInstructionalDay) return ledger.reason === 'weekend' ? 'off' : 'holiday'
  if (date === c.today) return 'today'
  if (date > c.today) return 'future'
  return c.days.get(date)?.mark ?? 'unmarked'
}

export interface StripMonth {
  month: SchoolMonth
  days: TermStripDay[]
}

/** Every day of every month the term touches, in order. */
export function stripMonths(months: readonly SchoolMonth[], c: DayContext): StripMonth[] {
  return months.map((month) => ({ month, days: Array.from({ length: month.days }, (_, i) => dayKind(addIsoDays(month.start, i), c)) }))
}

/** The absences, newest first. */
export function absences(days: ReadonlyMap<string, MarkedDay>): MarkedDay[] {
  return [...days.values()].filter((d) => d.mark === 'absent').sort((a, b) => b.date.localeCompare(a.date))
}

/** The month keys the absences fall in (the school's calendar), with their counts, in calendar order. */
export function absencesByMonth(list: readonly MarkedDay[], months: readonly SchoolMonth[]): { month: SchoolMonth; count: number }[] {
  return months
    .map((month) => ({ month, count: list.filter((d) => d.date >= month.start && d.date <= month.end).length }))
    .filter((m) => m.count > 0)
}

export function monthLabel(m: SchoolMonth, calendar: string, lang: string): string {
  return calendar === 'bikram_sambat' ? bsMonthName(m.month, lang) : adMonthShort(m.month, lang)
}
