/**
 * The monthly attendance report: each student's present, absent and excused
 * days for one month, grouped by grade with student-day totals (a student
 * counts once a day however many classrooms they attend), and the school
 * days the calendar has in that month.
 */
import { addIsoDays } from '@edforge/date-utils'
import { isSchoolDay } from './attendance-day'

export interface ReportRow {
  studentId: string
  studentName?: string
  gradeLevel?: string
  presentDays: number
  absentDays: number
  excusedDays: number
  totalSchoolDays: number
  /** edforge#1769: the school days the student was expected on; absent on older servers. */
  schoolDays?: number
  coveragePct?: number | null
}

export interface Totals {
  students: number
  days: number
  present: number
  absent: number
  excused: number
  /** Present days over school days, one decimal; null with no school days. */
  rate: number | null
}

export interface GradeGroup extends Totals {
  grade: string
  rows: ReportRow[]
}

function totals(rows: readonly ReportRow[]): Totals {
  const days = rows.reduce((n, r) => n + r.totalSchoolDays, 0)
  const present = rows.reduce((n, r) => n + r.presentDays, 0)
  return {
    students: rows.length,
    days,
    present,
    absent: rows.reduce((n, r) => n + r.absentDays, 0),
    excused: rows.reduce((n, r) => n + r.excusedDays, 0),
    rate: days > 0 ? Math.round((present / days) * 1000) / 10 : null,
  }
}

export function rowRate(r: ReportRow): number | null {
  return r.totalSchoolDays > 0 ? Math.round((r.presentDays / r.totalSchoolDays) * 1000) / 10 : null
}

export type ReportSort = 'grade' | 'rate' | 'absences'

export function sortRows(rows: readonly ReportRow[], sort: ReportSort): ReportRow[] {
  const name = (r: ReportRow) => r.studentName ?? r.studentId
  const cmp: Record<ReportSort, (a: ReportRow, b: ReportRow) => number> = {
    grade: (a, b) => name(a).localeCompare(name(b)),
    rate: (a, b) => (rowRate(a) ?? 101) - (rowRate(b) ?? 101) || name(a).localeCompare(name(b)),
    absences: (a, b) => b.absentDays - a.absentDays || name(a).localeCompare(name(b)),
  }
  return [...rows].sort(cmp[sort])
}

/** Grades in catalog order with their totals; grade totals always count every student in the grade. */
export function groupByGrade(rows: readonly ReportRow[], order: (grades: string[]) => string[], sort: ReportSort): { grades: GradeGroup[]; all: Totals } {
  const by = new Map<string, ReportRow[]>()
  for (const r of rows) by.set(r.gradeLevel ?? '', [...(by.get(r.gradeLevel ?? '') ?? []), r])
  const grades = order([...by.keys()].filter(Boolean))
  if (by.has('')) grades.push('')
  return {
    grades: grades.map((grade) => ({ grade, ...totals(by.get(grade) ?? []), rows: sortRows(by.get(grade) ?? [], sort) })),
    all: totals(rows),
  }
}

/** The month's days with whether each is a school day, for the month check. */
export function monthDays(start: string, end: string, calendar: ReadonlyMap<string, boolean>, weekend: readonly number[]): { day: string; school: boolean }[] {
  const out: { day: string; school: boolean }[] = []
  for (let d = start; d <= end; d = addIsoDays(d, 1)) out.push({ day: d, school: isSchoolDay(d, calendar, weekend) })
  return out
}
