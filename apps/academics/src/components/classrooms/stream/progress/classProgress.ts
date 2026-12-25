/**
 * What the class's Progress view reads from the register and the scores: how
 * full each school day was, which weekday runs low, who is slipping and how
 * each subject's last two tests went.
 */

import { atSchool, type CountingPolicy } from '../../../../lib/school/attendance'
import type { ProgressGrade } from '../../../../lib/progress'

export interface DayMarks {
  date: string
  items: readonly { studentId: string; status: string }[]
}

export interface DayRate {
  date: string
  /** Students at school that day, percent. */
  rate: number
}

export interface Test {
  id: string
  name: string
  date: string
  possible: number
  scores: ReadonlyMap<string, number>
}

export interface SubjectTests {
  subject: string
  /** Oldest first. */
  tests: Test[]
}

export type LookReason =
  | { kind: 'away'; days: number; weekday?: { weekday: number; days: number } }
  | { kind: 'falling'; subject: string; scores: number[]; percent: boolean }
  | { kind: 'late'; times: number }

export interface LookItem {
  studentId: string
  name: string
  reason: LookReason
}

const AWAY = new Set(['absent', 'excused'])
const LATE = new Set(['late', 'tardy'])
const AWAY_DAYS = 3
const LATE_TIMES = 3
/** Points a subject score falls over its last three tests before the student is named. */
const FALL_POINTS = 15
const TEST_TYPE = /quiz|test|exam|midterm|final/i

export const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay()

export function dayRates(days: readonly DayMarks[], policy: CountingPolicy): DayRate[] {
  return days.flatMap((d) => {
    const { rate } = atSchool(d.items, policy)
    return rate === null ? [] : [{ date: d.date, rate }]
  })
}

export const mean = (values: readonly number[]) => (values.length === 0 ? null : values.reduce((n, v) => n + v, 0) / values.length)

/** Each weekday that has a marked day, Sunday first. */
export function weekdayRates(rates: readonly DayRate[]): { weekday: number; rate: number }[] {
  return [0, 1, 2, 3, 4, 5, 6].flatMap((weekday) => {
    const rate = mean(rates.filter((r) => weekdayOf(r.date) === weekday).map((r) => r.rate))
    return rate === null ? [] : [{ weekday, rate: Math.round(rate) }]
  })
}

/** One subject's tests from its gradebook. */
export function subjectTests(subject: string, grades: readonly ProgressGrade[]): SubjectTests {
  const tests = new Map<string, Test & { scores: Map<string, number> }>()
  for (const g of grades) {
    for (const a of g.assignments ?? []) {
      if (!TEST_TYPE.test(a.assignmentType ?? '') || a.earnedPoints === undefined || a.isExcused || a.possiblePoints <= 0) continue
      const date = (a.dueDate || a.gradedAt || '').slice(0, 10)
      const test = tests.get(a.assignmentId) ?? { id: a.assignmentId, name: a.assignmentName, date, possible: a.possiblePoints, scores: new Map<string, number>() }
      if (date && date < test.date) test.date = date
      test.scores.set(g.studentId, a.earnedPoints)
      tests.set(a.assignmentId, test)
    }
  }
  return { subject, tests: [...tests.values()].sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name)) }
}

export function classAverage(test: Test): number {
  return Math.round((mean([...test.scores.values()]) ?? 0) / test.possible * 100)
}

function away(studentId: string, days: readonly DayMarks[], policy: CountingPolicy, linePct: number): LookReason | null {
  const marked = days.flatMap((d) => d.items.filter((i) => i.studentId === studentId).map((i) => ({ date: d.date, status: i.status.toLowerCase() })))
  const gone = [...new Set(marked.filter((m) => AWAY.has(m.status)).map((m) => m.date))]
  if (gone.length < AWAY_DAYS) return null
  const presence = mean(marked.map((m) => atSchool([{ studentId, status: m.status }], policy).rate ?? 0)) ?? 100
  if (presence >= linePct) return null
  const byWeekday = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, days: gone.filter((d) => weekdayOf(d) === weekday).length }))
  const top = byWeekday.reduce((a, b) => (b.days > a.days ? b : a))
  return { kind: 'away', days: gone.length, weekday: top.days >= AWAY_DAYS && top.days * 2 >= gone.length ? top : undefined }
}

function falling(studentId: string, subjects: readonly SubjectTests[]): LookReason | null {
  for (const { subject, tests } of subjects) {
    const mine = tests.filter((t) => t.scores.has(studentId)).slice(-3)
    if (mine.length < 3) continue
    const pct = mine.map((t) => (t.scores.get(studentId)! / t.possible) * 100)
    if (!(pct[0]! > pct[1]! && pct[1]! > pct[2]! && pct[0]! - pct[2]! >= FALL_POINTS)) continue
    const percent = mine.some((t) => t.possible !== mine[0]!.possible)
    return { kind: 'falling', subject, percent, scores: mine.map((t, i) => (percent ? Math.round(pct[i]!) : t.scores.get(studentId)!)) }
  }
  return null
}

function late(studentId: string, days: readonly DayMarks[], since: string): LookReason | null {
  const times = days.filter((d) => d.date >= since && d.items.some((i) => i.studentId === studentId && LATE.has(i.status.toLowerCase()))).length
  return times >= LATE_TIMES ? { kind: 'late', times } : null
}

/** The students to look at, one reason each: days away first, then a falling subject, then late arrivals. */
export function needsALook(input: {
  students: readonly { studentId: string; studentName?: string }[]
  days: readonly DayMarks[]
  subjects: readonly SubjectTests[]
  policy: CountingPolicy
  linePct: number
  /** Late arrivals count from this day. */
  lateSince: string
}): LookItem[] {
  const order = { away: 0, falling: 1, late: 2 }
  return input.students
    .flatMap((s) => {
      const reason = away(s.studentId, input.days, input.policy, input.linePct) ?? falling(s.studentId, input.subjects) ?? late(s.studentId, input.days, input.lateSince)
      return reason ? [{ studentId: s.studentId, name: s.studentName ?? '', reason }] : []
    })
    .sort((a, b) => order[a.reason.kind] - order[b.reason.kind] || a.name.localeCompare(b.name))
}

/** The range as windows the server takes, at most `span` days each. */
export function windows(from: string, to: string, span: number): { from: string; to: string }[] {
  const out: { from: string; to: string }[] = []
  const day = (iso: string, add: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + add * 86_400_000).toISOString().slice(0, 10)
  for (let at = from; at <= to; at = day(at, span)) {
    const end = day(at, span - 1)
    out.push({ from: at, to: end < to ? end : to })
  }
  return out
}
