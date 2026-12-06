/**
 * The school Attendance tab's rules: stepping between school days (whole
 * calendar days, so UTC+5:45 never skips or sticks), the school's week,
 * attendance by each student's own grade, and grouping today's classrooms.
 */
import { addIsoDays } from '@edforge/date-utils'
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
    d = addIsoDays(d, dir)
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

/**
 * By grade from the attendance overview's breakdowns (ACAD-7.B07): the share
 * of school days at school, each student's own grade, in one read. A grade
 * with nothing recorded has no rate and is left out, never shown as 0.
 */
export function gradeRates(
  byGrade: ReadonlyArray<{ gradeLevel: string; students: number; rate: number | null }> | undefined,
  order: (g: string[]) => string[],
): { grade: string; rate: number; count: number }[] {
  const known = new Map((byGrade ?? []).filter((g) => g.gradeLevel && g.rate !== null).map((g) => [g.gradeLevel, g]))
  return order([...known.keys()]).map((grade) => {
    const g = known.get(grade)!
    return { grade, rate: Math.round(Math.min(100, g.rate as number) * 10) / 10, count: g.students }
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
