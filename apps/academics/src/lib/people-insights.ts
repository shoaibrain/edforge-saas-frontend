/**
 * The classroom People tab's rules: one row per student, merged from the
 * roster, the attendance trends, today's section attendance and the
 * gradebook, plus the counts behind the "Needs a look" ribbon. Pure, so the
 * page, the list and the tests share one implementation.
 *
 * Attendance trends are school-wide daily presence (the student-trends
 * endpoint), not this classroom's periods. Marks are the server's term grade
 * (`numericGrade`, `letterGrade`) from the school's grading policy.
 */
import { isGradeInList } from './course-rules'

export interface PeopleRosterEntry {
  studentId: string
  studentName?: string
  studentNumber?: string
  currentGradeLevel?: string
  enrolledAt: string
}

export interface PeopleTrend {
  rate: number
  series: number[]
  trend: 'improving' | 'declining' | 'stable'
  totalDays: number
  absentDays: number
}

export interface PeopleTodayRecord {
  studentId: string
  status: string
}

export interface PeopleGradeRecord {
  studentId: string
  numericGrade: number | null
  letterGrade: string | null
  isPassing?: boolean | null
  updatedAt: string
  assignments?: ReadonlyArray<{
    assignmentId: string
    assignmentName: string
    possiblePoints: number
    earnedPoints?: number
    gradedAt: string
  }>
}

/** One graded item behind a student's mark here. */
export interface MarkItem {
  id: string
  name: string
  earned: number
  possible: number
  gradedAt: string
}

export type TodayStatus = 'present' | 'absent' | 'late' | 'excused' | 'partial' | 'none'

export interface PeopleThresholds {
  /** At-risk attendance line from the attendance policy (percent). */
  atRiskPct: number
  /** The grading policy's pass mark (percent), when known. */
  passMark: number | null
  /** Fewer recorded days than this and the rate is too thin to flag. */
  minDays: number
}

export const DEFAULT_THRESHOLDS: PeopleThresholds = { atRiskPct: 90, passMark: null, minDays: 5 }

export interface PeopleRow {
  studentId: string
  name: string
  number: string
  grade: string
  enrolledAt: string
  /** null when the course's grades are unknown. */
  inCourseGrades: boolean | null
  attendance: PeopleTrend | null
  lowAttendance: boolean
  today: TodayStatus
  mark: { percent: number; letter: string } | null
  /** Graded items in the latest grade record, newest first. */
  markItems: MarkItem[]
  belowPass: boolean
  /** How many of the action flags apply: low attendance, below pass, absent today. */
  needs: number
}

const TODAY_STATUS: Record<string, TodayStatus> = {
  present: 'present',
  remote: 'present',
  absent: 'absent',
  late: 'late',
  excused: 'excused',
  half_day: 'partial',
  early_departure: 'partial',
}

/** Trend series may arrive as fractions or percentages; the page draws percentages. */
export function asPercentSeries(series: readonly number[]): number[] {
  const fractions = series.length > 0 && series.every((v) => v >= 0 && v <= 1)
  return series.map((v) => Math.round((fractions ? v * 100 : v) * 10) / 10)
}

/** Each student's most recent grade record; the gradebook holds one per student and term. */
export function latestByStudent<G extends { studentId: string; updatedAt: string }>(grades: readonly G[]): Map<string, G> {
  const latest = new Map<string, G>()
  for (const g of grades) {
    const prev = latest.get(g.studentId)
    if (!prev || g.updatedAt > prev.updatedAt) latest.set(g.studentId, g)
  }
  return latest
}

export function buildPeopleRows(input: {
  roster: readonly PeopleRosterEntry[]
  trends: Readonly<Record<string, PeopleTrend>>
  /** Today's records for this classroom; empty when attendance isn't taken yet. */
  today: readonly PeopleTodayRecord[]
  grades: readonly PeopleGradeRecord[]
  courseGrades: readonly string[]
  thresholds: PeopleThresholds
  /** An unjudged (pre-primary) classroom: marks without a letter. */
  unjudged?: boolean
}): PeopleRow[] {
  const { roster, trends, today, grades, courseGrades, thresholds, unjudged = false } = input
  const todayByStudent = new Map(today.map((r) => [r.studentId, TODAY_STATUS[r.status] ?? 'present']))
  const latestGrade = latestByStudent(grades)
  return roster.map((s) => {
    const trend = trends[s.studentId]
    const validTrend = trend && trend.totalDays > 0 && trend.rate != null && (trend as { markedRate?: number | null }).markedRate !== null
    const attendance = validTrend ? { ...trend, series: asPercentSeries(trend.series) } : null
    const lowAttendance = !!attendance && attendance.totalDays >= thresholds.minDays && attendance.rate < thresholds.atRiskPct
    const g = latestGrade.get(s.studentId)
    const mark = g && g.numericGrade != null ? { percent: Math.round(g.numericGrade), letter: unjudged ? '' : (g.letterGrade ?? '') } : null
    const belowPass = !!mark && thresholds.passMark !== null && mark.percent < thresholds.passMark
    const todayStatus = todayByStudent.get(s.studentId) ?? 'none'
    const grade = s.currentGradeLevel ?? ''
    return {
      studentId: s.studentId,
      name: s.studentName?.trim() || s.studentNumber || s.studentId,
      number: s.studentNumber ?? '',
      grade,
      enrolledAt: s.enrolledAt,
      inCourseGrades: courseGrades.length === 0 || !grade ? null : isGradeInList(grade, courseGrades),
      attendance,
      lowAttendance,
      today: todayStatus,
      mark,
      markItems: (g?.assignments ?? [])
        .filter((a) => typeof a.earnedPoints === 'number')
        .map((a) => ({ id: a.assignmentId, name: a.assignmentName, earned: a.earnedPoints as number, possible: a.possiblePoints, gradedAt: a.gradedAt }))
        .sort((a, b) => b.gradedAt.localeCompare(a.gradedAt)),
      belowPass,
      needs: (lowAttendance ? 1 : 0) + (belowPass ? 1 : 0) + (todayStatus === 'absent' ? 1 : 0),
    }
  })
}

export interface PeopleSummary {
  total: number
  todayTaken: boolean
  present: number
  missingToday: number
  lowAttendance: number
  belowPass: number
  outsideGrades: number
}

export function summarizePeople(rows: readonly PeopleRow[], todayTaken: boolean): PeopleSummary {
  return {
    total: rows.length,
    todayTaken,
    present: rows.filter((r) => r.today === 'present').length,
    missingToday: rows.filter((r) => r.today === 'absent' || r.today === 'late' || r.today === 'partial').length,
    lowAttendance: rows.filter((r) => r.lowAttendance).length,
    belowPass: rows.filter((r) => r.belowPass).length,
    outsideGrades: rows.filter((r) => r.inCourseGrades === false).length,
  }
}

export type PeopleFocus = 'today' | 'attendance' | 'marks' | 'grade'
export type PeopleSort = 'needs' | 'name' | 'attendance' | 'marks' | 'newest'

export function filterPeople(
  rows: readonly PeopleRow[],
  opts: { focus?: PeopleFocus | null; grade?: string | null; search?: string },
): PeopleRow[] {
  const q = opts.search?.trim().toLowerCase() ?? ''
  return rows.filter((r) => {
    if (opts.grade && r.grade !== opts.grade) return false
    if (q && !r.name.toLowerCase().includes(q) && !r.number.toLowerCase().includes(q)) return false
    switch (opts.focus) {
      case 'today':
        return r.today === 'absent' || r.today === 'late' || r.today === 'partial'
      case 'attendance':
        return r.lowAttendance
      case 'marks':
        return r.belowPass
      case 'grade':
        return r.inCourseGrades === false
      default:
        return true
    }
  })
}

export function sortPeople(rows: readonly PeopleRow[], sort: PeopleSort): PeopleRow[] {
  const byName = (a: PeopleRow, b: PeopleRow) => a.name.localeCompare(b.name)
  const list = [...rows]
  switch (sort) {
    case 'name':
      return list.sort(byName)
    case 'attendance':
      return list.sort((a, b) => (a.attendance?.rate ?? 101) - (b.attendance?.rate ?? 101) || byName(a, b))
    case 'marks':
      return list.sort((a, b) => (a.mark?.percent ?? 101) - (b.mark?.percent ?? 101) || byName(a, b))
    case 'newest':
      return list.sort((a, b) => b.enrolledAt.localeCompare(a.enrolledAt) || byName(a, b))
    default:
      return list.sort((a, b) => b.needs - a.needs || byName(a, b))
  }
}

const GRADE_ORDER = ['PG', 'NUR', 'LKG', 'UKG', 'ECD', 'PPC', 'PK', 'K']

/** Sort key for a grade: pre-primary first, then numeric, then anything else. */
export function gradeRank(grade: string): number {
  const i = GRADE_ORDER.indexOf(grade.toUpperCase())
  if (i >= 0) return i
  const n = Number(grade)
  return Number.isFinite(n) ? 100 + n : 1000
}

/** Grades present in the roster with counts, pre-primary first, then numeric. */
export function gradeCounts(rows: ReadonlyArray<Pick<PeopleRow, 'grade'>>): Array<{ grade: string; count: number }> {
  const counts = new Map<string, number>()
  for (const r of rows) if (r.grade) counts.set(r.grade, (counts.get(r.grade) ?? 0) + 1)
  return [...counts.entries()]
    .map(([grade, count]) => ({ grade, count }))
    .sort((a, b) => gradeRank(a.grade) - gradeRank(b.grade) || a.grade.localeCompare(b.grade))
}

/** Points for a small sparkline in a `viewBox="0 0 w h"`, rates 0–100 on a floor of `floor`. */
export function sparkPoints(series: readonly number[], w = 56, h = 18, floor = 50): string {
  if (series.length === 0) return ''
  const step = series.length > 1 ? (w - 4) / (series.length - 1) : 0
  return series
    .map((v, i) => {
      const y = h - 2 - (Math.max(floor, Math.min(100, v)) - floor) / (100 - floor) * (h - 4)
      return `${(2 + i * step).toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
}

/**
 * A classroom's name as people say it: "Grade 6 English A", or the course and
 * identifier together. The student-sections read prefixes "Section " onto the
 * identifier when no display name was set, so that prefix is dropped.
 */
export function classroomName(courseName: string | undefined, name: string | undefined): string {
  const id = (name ?? '').trim().replace(/^Section\s+/i, '')
  const course = courseName?.trim()
  if (course && id.toLowerCase().includes(course.toLowerCase())) return id
  return [course, id].filter(Boolean).join(' ')
}

/** The guardian to call first: the primary one, else the first listed. */
export function primaryGuardian<G extends { isPrimary?: boolean }>(guardians: readonly G[] | undefined): G | null {
  if (!guardians || guardians.length === 0) return null
  return guardians.find((g) => g.isPrimary) ?? guardians[0]
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name
}
