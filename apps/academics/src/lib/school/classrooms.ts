/**
 * The Classrooms tab's rules: which classrooms a filter shows, the grade
 * chips and their counts, the order, the groups, the hero totals and the
 * export. A classroom that teaches two grades counts under both grade chips.
 * Seats are never called students.
 */
import { csvCell } from '@edforge/ui/csv'
import { sortGradeCodes } from '../../schemas/course.form'
import type { ClassroomToday } from './attendance'
import { hasMarks, type ClassroomMarks } from './marks'
import { seatState } from './seats'

type Translate = (key: string, values?: Record<string, unknown>) => string

export interface ClassroomRow {
  id: string
  title: string
  courseId: string | null
  courseName: string
  courseCode: string
  subjectArea?: string
  /** The course's grade levels, in catalog order. */
  grades: string[]
  teacherId: string
  teacherName: string
  coTeacherIds: string[]
  enrolled: number
  max: number
  isActive: boolean
  period: string | null
  room: string | null
  today: ClassroomToday
  /** null until the term's marks have loaded, and for a closed classroom. */
  marks: ClassroomMarks | null
  prePrimary: boolean
  /** The classroom has weekly meeting days; without them it is expected every school day. */
  hasMeetings: boolean
}

export type StatusFilter = 'active' | 'closed' | 'all'
export type SeatFocus = 'full' | 'low'
export type ClassroomSort = 'grade' | 'attention' | 'fullest' | 'emptiest' | 'teacher'
export type ClassroomGroup = 'teacher' | 'grade' | 'course' | 'none'

export interface ClassroomFilter {
  query?: string
  teacherId?: string | null
  courseId?: string | null
  status?: StatusFilter
  grade?: string | null
  focus?: SeatFocus | null
}

function matchesStatus(row: ClassroomRow, status: StatusFilter = 'active'): boolean {
  if (status === 'all') return true
  return status === 'active' ? row.isActive : !row.isActive
}

export function teachesHere(row: Pick<ClassroomRow, 'teacherId' | 'coTeacherIds'>, staffId: string): boolean {
  return row.teacherId === staffId || row.coTeacherIds.includes(staffId)
}

function matchesQuery(row: ClassroomRow, query: string | undefined): boolean {
  const q = query?.trim().toLowerCase()
  if (!q) return true
  return [row.title, row.courseName, row.courseCode, row.teacherName].some((v) => v.toLowerCase().includes(q))
}

/** Rows a filter shows. `ignore` leaves one facet out, so its own counts stay whole. */
export function filterClassrooms(rows: readonly ClassroomRow[], f: ClassroomFilter, ignore?: keyof ClassroomFilter): ClassroomRow[] {
  return rows.filter((r) => {
    if (ignore !== 'status' && !matchesStatus(r, f.status)) return false
    if (ignore !== 'query' && !matchesQuery(r, f.query)) return false
    if (ignore !== 'teacherId' && f.teacherId && !teachesHere(r, f.teacherId)) return false
    if (ignore !== 'courseId' && f.courseId && r.courseId !== f.courseId) return false
    if (ignore !== 'grade' && f.grade && !r.grades.includes(f.grade)) return false
    if (ignore !== 'focus' && f.focus && seatState(r.enrolled, r.max) !== f.focus) return false
    return true
  })
}

export interface GradeChip {
  grade: string
  count: number
}

/** One chip per grade the shown classrooms teach, in catalog order, with how many teach it. */
export function gradeChips(rows: readonly ClassroomRow[]): GradeChip[] {
  const counts = new Map<string, number>()
  for (const r of rows) for (const g of new Set(r.grades)) counts.set(g, (counts.get(g) ?? 0) + 1)
  return sortGradeCodes([...counts.keys()]).map((grade) => ({ grade, count: counts.get(grade) ?? 0 }))
}

function rankOf(rows: readonly ClassroomRow[]): (row: ClassroomRow) => number {
  const order = sortGradeCodes(rows.flatMap((r) => r.grades))
  const index = new Map(order.map((g, i) => [g, i]))
  return (row) => (row.grades.length ? Math.min(...row.grades.map((g) => index.get(g) ?? order.length)) : order.length)
}

/** Higher means look at it first: attendance not taken, a full or nearly empty room, marks to fix. */
export function attentionScore(row: ClassroomRow): number {
  if (!row.isActive) return 0
  let score = 0
  if (row.today.state === 'not_taken') score += 3
  else if (row.today.state === 'in_progress') score += 2
  const seats = seatState(row.enrolled, row.max)
  if (seats === 'full') score += 2
  else if (seats === 'low') score += 1
  const m = row.marks
  if (m && (m.blanks > 0 || m.zeroOnEverything.length > 0 || (m.fromSummary && hasMarks(m) && (m.unmarked ?? 0) > 0))) score += 1
  return score
}

function fill(row: ClassroomRow): number {
  return row.max > 0 ? row.enrolled / row.max : -1
}

export function sortClassrooms(rows: readonly ClassroomRow[], sort: ClassroomSort): ClassroomRow[] {
  const rank = rankOf(rows)
  const byGrade = (a: ClassroomRow, b: ClassroomRow) => rank(a) - rank(b) || a.title.localeCompare(b.title)
  const noLimitLast = (a: ClassroomRow, b: ClassroomRow) => (a.max > 0 ? 0 : 1) - (b.max > 0 ? 0 : 1)
  const compare: Record<ClassroomSort, (a: ClassroomRow, b: ClassroomRow) => number> = {
    grade: byGrade,
    attention: (a, b) => attentionScore(b) - attentionScore(a) || byGrade(a, b),
    fullest: (a, b) => noLimitLast(a, b) || fill(b) - fill(a) || byGrade(a, b),
    emptiest: (a, b) => noLimitLast(a, b) || fill(a) - fill(b) || byGrade(a, b),
    teacher: (a, b) => a.teacherName.localeCompare(b.teacherName) || byGrade(a, b),
  }
  return [...rows].sort(compare[sort])
}

export interface ClassroomGroupOf {
  key: string
  label: string
  /** The teacher's id when grouped by teacher. */
  staffId?: string
  rows: ClassroomRow[]
  enrolled: number
}

/** Groups for the list. By grade, a two-grade classroom sits in both groups. */
export function groupClassrooms(
  rows: readonly ClassroomRow[],
  group: ClassroomGroup,
  noCourse: string,
  gradeName: (grade: string) => string,
): ClassroomGroupOf[] {
  if (group === 'none') return [{ key: 'all', label: '', rows: [...rows], enrolled: rows.reduce((n, r) => n + r.enrolled, 0) }]
  const groups = new Map<string, ClassroomGroupOf>()
  const add = (key: string, label: string, row: ClassroomRow, staffId?: string) => {
    const g = groups.get(key) ?? { key, label, staffId, rows: [], enrolled: 0 }
    g.rows.push(row)
    g.enrolled += row.enrolled
    groups.set(key, g)
  }
  for (const r of rows) {
    if (group === 'teacher') add(`t:${r.teacherId}`, r.teacherName, r, r.teacherId)
    else if (group === 'course') add(`c:${r.courseId ?? ''}`, r.courseName || noCourse, r)
    else if (r.grades.length === 0) add('g:', '—', r)
    else for (const g of r.grades) add(`g:${g}`, gradeName(g), r)
  }
  const list = [...groups.values()]
  if (group === 'grade') {
    const order = sortGradeCodes(list.map((g) => g.key.slice(2)))
    return list.sort((a, b) => order.indexOf(a.key.slice(2)) - order.indexOf(b.key.slice(2)))
  }
  return list.sort((a, b) => a.label.localeCompare(b.label))
}

export interface SeatsSummary {
  enrolled: number
  seats: number
  /** Share of seats filled, among classrooms that have a seat limit. */
  pct: number | null
  full: number
  low: number
}

export function seatsSummary(rows: readonly ClassroomRow[]): SeatsSummary {
  const live = rows.filter((r) => r.isActive)
  const limited = live.filter((r) => r.max > 0)
  const enrolled = limited.reduce((n, r) => n + r.enrolled, 0)
  const seats = limited.reduce((n, r) => n + r.max, 0)
  return {
    enrolled,
    seats,
    pct: seats > 0 ? Math.round((enrolled / seats) * 100) : null,
    full: live.filter((r) => seatState(r.enrolled, r.max) === 'full').length,
    low: live.filter((r) => seatState(r.enrolled, r.max) === 'low').length,
  }
}

export interface TodaySummary {
  expected: number
  taken: number
  inProgress: number
  notTaken: number
  off: number
}

/** One classroom count (S3-02, L-22): a classroom with nobody on its roster has nothing to take and is not counted. */
export function todaySummary(rows: readonly ClassroomRow[]): TodaySummary {
  const live = rows.filter((r) => r.isActive && r.today.total > 0)
  const count = (state: ClassroomToday['state']) => live.filter((r) => r.today.state === state).length
  const off = count('off')
  return { expected: live.length - off, taken: count('taken'), inProgress: count('in_progress'), notTaken: count('not_taken'), off }
}

/** Today's preset on the list (P-4 board): "Not marked" and "Marked today" count only open classrooms due today. */
export type TodayPreset = 'not_marked' | 'marked'

export function matchesTodayPreset(row: ClassroomRow, preset: TodayPreset | null | undefined): boolean {
  if (!preset) return true
  if (!row.isActive || row.today.total <= 0) return false
  return preset === 'marked' ? row.today.state === 'taken' : row.today.state === 'not_taken' || row.today.state === 'in_progress'
}

/** Students marked today and students on the rosters of the classrooms due today, each capped at its roster. */
export function studentsMarkedToday(rows: readonly ClassroomRow[]): { marked: number; enrolled: number } {
  let marked = 0
  let enrolled = 0
  for (const r of rows) {
    if (!r.isActive || r.today.total <= 0 || r.today.state === 'off') continue
    enrolled += r.today.total
    marked += Math.min(r.today.recorded, r.today.total)
  }
  return { marked, enrolled }
}

export interface MarksTotals {
  classrooms: number
  withMarks: number
  loading: boolean
}

export function marksTotals(rows: readonly ClassroomRow[]): MarksTotals {
  const live = rows.filter((r) => r.isActive)
  return {
    classrooms: live.length,
    withMarks: live.filter((r) => !!r.marks && hasMarks(r.marks)).length,
    loading: live.some((r) => r.marks === null),
  }
}

/** "Grade 5", "Grades 9–10", "UKG". */
export function gradesLabel(grades: readonly string[], t: Translate): string {
  if (grades.length === 0) return '—'
  const numeric = grades.every((g) => /^\d+$/.test(g))
  if (grades.length === 1) return numeric ? t('school.grade.one', { grade: grades[0] }) : grades[0]
  if (!numeric) return grades.join(', ')
  const n = grades.map(Number)
  const consecutive = n.every((v, i) => i === 0 || v === n[i - 1] + 1)
  return t('school.grade.many', { grades: consecutive ? `${n[0]}–${n[n.length - 1]}` : n.join(', ') })
}

export type MarksTone = 'plain' | 'warn' | 'dim'

/** A classroom's term marks in a few words: "88% · 10 blank", "42% · not pass/fail", "No marks yet". */
export function marksText(row: Pick<ClassroomRow, 'marks' | 'prePrimary' | 'isActive'>, t: Translate): { text: string; tone: MarksTone } {
  const m = row.marks
  if (!m) return { text: row.isActive ? '…' : '—', tone: 'dim' }
  if (!hasMarks(m)) return { text: t('school.marks.none'), tone: 'dim' }
  const avg = m.classAverage === null ? null : `${Math.round(m.classAverage)}%`
  if (m.blanks > 0) return { text: avg ? t('school.marks.withBlanks', { avg, count: m.blanks }) : t('school.marks.blanksOnly', { count: m.blanks }), tone: 'warn' }
  if (row.prePrimary && avg) return { text: t('school.marks.notJudged', { avg }), tone: 'plain' }
  return { text: avg ?? '—', tone: 'plain' }
}

export interface ClassroomCsvLabels {
  headers: readonly string[]
  gradeName: (grades: readonly string[]) => string
  status: (row: ClassroomRow) => string
  today: (row: ClassroomRow) => string
  marks: (row: ClassroomRow) => string
}

/** The rows shown (or selected) as CSV: one line per classroom, named as on screen. */
export function classroomsToCsv(rows: readonly ClassroomRow[], labels: ClassroomCsvLabels): string {
  const lines = [
    labels.headers.map(csvCell).join(','),
    ...rows.map((r) =>
      [r.title, r.courseName, r.courseCode, labels.gradeName(r.grades), r.teacherName, r.enrolled, r.max > 0 ? r.max : '', labels.status(r), labels.today(r), labels.marks(r)]
        .map(csvCell)
        .join(','),
    ),
  ]
  return lines.join('\r\n') + '\r\n'
}

export function downloadCsv(csv: string, filename: string): void {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
