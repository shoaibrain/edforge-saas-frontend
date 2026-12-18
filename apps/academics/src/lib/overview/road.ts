/**
 * The Academics overview's road to the exam (AC-15): the next scheduled exam,
 * the school days from today, and the blockers the exam list can show. Pure,
 * so each rule is unit-tested.
 *
 * Only what the API answers is drawn: papers with no setter (EX-6) and
 * unprinted admit cards (EX-8) have no read yet, and an exam has no marks
 * deadline or marking window, so a marks blocker stands on today.
 */
import { addIsoDays } from '@edforge/date-utils'

export interface RoadExam {
  examId: string
  examName: string
  status: string
  startDate?: string | null
  endDate?: string | null
  gradeLevels?: readonly string[]
  papersTotal?: number
  papersMarked?: number
  marksLeft?: number
}

export interface CalendarDayLike {
  date: string
  isInstructionalDay: boolean
  reason?: string
  name?: string
}

export interface RoadDay {
  date: string
  /** 0 = Sunday. */
  weekday: number
  /** The school is closed: a weekend, a holiday. */
  off: boolean
  /** The closure's name, when the calendar gives one. */
  name?: string
}

export interface RoadBand {
  kind: 'exam' | 'closed'
  /** Index of the first and last day it covers, inclusive. */
  from: number
  to: number
  label: string
}

export type Blocker =
  | { kind: 'marks'; id: string; date: string; exam: RoadExam; left: number; marked: number; total: number }
  | { kind: 'noPapers'; id: string; date: string; exam: RoadExam }

export const ROAD_DAYS = 16
export const ROAD_DAYS_PHONE = 12

const day = (iso?: string | null) => (iso ? iso.slice(0, 10) : '')

/** Whole days from `from` to `to` ("2026-12-16" → "2026-12-20" is 4). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${day(to)}T00:00:00Z`) - Date.parse(`${day(from)}T00:00:00Z`)) / 86_400_000)
}

/** The soonest scheduled exam that starts today or later; a draft is not on the road. */
export function nextExam(exams: readonly RoadExam[], today: string): RoadExam | null {
  const ahead = exams.filter((e) => e.status === 'scheduled' && day(e.startDate) >= today)
  ahead.sort((a, b) => day(a.startDate).localeCompare(day(b.startDate)) || a.examName.localeCompare(b.examName))
  return ahead[0] ?? null
}

/**
 * What stands in the way, soonest first: an exam in marking with papers
 * still to mark (today, as no deadline is stored), and the next exam when it
 * has no papers (its first day).
 */
export function blockersOf(exams: readonly RoadExam[], next: RoadExam | null, today: string): Blocker[] {
  const out: Blocker[] = []
  for (const e of exams) {
    if (e.status !== 'in_progress' || !e.papersTotal) continue
    const marked = e.papersMarked ?? (e.marksLeft !== undefined ? e.papersTotal - e.marksLeft : undefined)
    if (marked === undefined) continue
    const left = e.papersTotal - marked
    if (left > 0) out.push({ kind: 'marks', id: `marks:${e.examId}`, date: today, exam: e, left, marked, total: e.papersTotal })
  }
  if (next && next.papersTotal === 0) out.push({ kind: 'noPapers', id: `papers:${next.examId}`, date: day(next.startDate), exam: next })
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

/** `count` days from today; a day the calendar names closed is off. Without the calendar no day is called off. */
export function roadDays(today: string, count: number, calendar: ReadonlyMap<string, CalendarDayLike> | undefined): RoadDay[] {
  return Array.from({ length: count }, (_, i) => {
    const date = addIsoDays(today, i)
    const entry = calendar?.get(date)
    const off = entry ? !entry.isInstructionalDay : false
    return { date, weekday: new Date(`${date}T00:00:00Z`).getUTCDay(), off, ...(off && entry?.name && entry.reason !== 'weekend' && { name: entry.name }) }
  })
}

/** The exam's span across the days, then each named closure (consecutive days of one name are one band). */
export function roadBands(days: readonly RoadDay[], exam: RoadExam | null): RoadBand[] {
  const bands: RoadBand[] = []
  if (exam && days.length) {
    const start = day(exam.startDate)
    const end = day(exam.endDate) || start
    const from = days.findIndex((d) => d.date >= start)
    const last = days.length - 1 - [...days].reverse().findIndex((d) => d.date <= end)
    if (from >= 0 && last >= from && last < days.length) bands.push({ kind: 'exam', from, to: last, label: exam.examName })
  }
  days.forEach((d, i) => {
    if (!d.name) return
    if (bands.some((b) => i >= b.from && i <= b.to)) return
    const prev = bands[bands.length - 1]
    if (prev && prev.kind === 'closed' && prev.to === i - 1 && prev.label === d.name) prev.to = i
    else bands.push({ kind: 'closed', from: i, to: i, label: d.name })
  })
  return bands
}
