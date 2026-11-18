/**
 * The school Attendance tab's rules: stepping between school days (whole
 * calendar days, so UTC+5:45 never skips or sticks), the school's week, the
 * watch list of students missing 10% or more since they joined, attendance
 * by each student's own grade, and grouping today's classrooms.
 */
import { addDays } from '../progress'
import { absenceStanding, type CountingPolicy } from './attendance'
import type { ClassroomRow } from './classrooms'

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const

function weekday(day: string): number {
  return new Date(`${day.slice(0, 10)}T00:00:00Z`).getUTCDay()
}

export function isSchoolDay(day: string, calendar: ReadonlyMap<string, boolean>, weekend: readonly number[]): boolean {
  const known = calendar.get(day)
  return known ?? !weekend.includes(weekday(day))
}

/** The school day before or after `day`, skipping weekends and closed days; never past `today`. */
export function stepSchoolDay(day: string, dir: -1 | 1, today: string, calendar: ReadonlyMap<string, boolean>, weekend: readonly number[]): string | null {
  let d = day
  for (let i = 0; i < 60; i += 1) {
    d = addDays(d, dir)
    if (dir === 1 && d > today) return null
    if (isSchoolDay(d, calendar, weekend)) return d
  }
  return null
}

/** The school's week in order, weekend left out: Sunday to Friday for a Saturday weekend. */
export function schoolWeek(weekend: readonly number[], weekStartsOn: 'sunday' | 'monday' = 'sunday'): string[] {
  const start = weekStartsOn === 'monday' ? 1 : 0
  return Array.from({ length: 7 }, (_, i) => (start + i) % 7)
    .filter((d) => !weekend.includes(d))
    .map((d) => WEEKDAYS[d])
}

export interface WatchStudent {
  studentId: string
  name: string
  classroom: string
  grade: string
  rate: number
  missed: number
  days: number
}

export interface StudentTrend {
  rate: number
  totalDays: number
  absentDays: number
}

/** Students missing the policy's share of school days or more since they joined, worst first. */
export function watchList(
  students: readonly { studentId: string; name: string; classroom: string; grade: string }[],
  trends: ReadonlyMap<string, StudentTrend>,
  policy?: CountingPolicy,
): { chronic: WatchStudent[]; tooNew: number; judged: number } {
  const chronic: WatchStudent[] = []
  let tooNew = 0
  let judged = 0
  const seen = new Set<string>()
  for (const s of students) {
    if (seen.has(s.studentId)) continue
    seen.add(s.studentId)
    const tr = trends.get(s.studentId)
    if (!tr) continue
    const rate = Math.min(100, tr.rate)
    const standing = absenceStanding(rate, tr.totalDays, policy)
    if (standing === 'too_new') tooNew += 1
    else judged += 1
    if (standing === 'chronic') chronic.push({ ...s, rate: Math.round(rate * 10) / 10, missed: tr.absentDays, days: tr.totalDays })
  }
  return { chronic: chronic.sort((a, b) => a.rate - b.rate), tooNew, judged }
}

/** Average share of school days at school, by each student's own grade. */
export function ratesByGrade(students: readonly { studentId: string; grade: string }[], trends: ReadonlyMap<string, StudentTrend>, order: (g: string[]) => string[]): { grade: string; rate: number; count: number }[] {
  const by = new Map<string, number[]>()
  const seen = new Set<string>()
  for (const s of students) {
    const tr = trends.get(s.studentId)
    if (!tr || seen.has(s.studentId) || !s.grade) continue
    seen.add(s.studentId)
    by.set(s.grade, [...(by.get(s.grade) ?? []), Math.min(100, tr.rate)])
  }
  return order([...by.keys()]).map((grade) => {
    const xs = by.get(grade) ?? []
    return { grade, rate: Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10, count: xs.length }
  })
}

export type TileGroup = 'status' | 'grade' | 'teacher'

const STATUS_ORDER = ['not_taken', 'in_progress', 'taken', 'off'] as const

/** Today's open classrooms grouped by status (not taken first), grade or teacher. */
export function groupTiles(rows: readonly ClassroomRow[], by: TileGroup, gradeOrder: (g: string[]) => string[]): { key: string; rows: ClassroomRow[] }[] {
  const open = rows.filter((r) => r.isActive)
  if (by === 'status') return STATUS_ORDER.map((key) => ({ key, rows: open.filter((r) => r.today.state === key) })).filter((g) => g.rows.length > 0)
  if (by === 'teacher') {
    const names = [...new Set(open.map((r) => r.teacherName))].sort((a, b) => a.localeCompare(b))
    return names.map((key) => ({ key, rows: open.filter((r) => r.teacherName === key) }))
  }
  return gradeOrder([...new Set(open.flatMap((r) => r.grades))]).map((key) => ({ key, rows: open.filter((r) => r.grades.includes(key)) }))
}
