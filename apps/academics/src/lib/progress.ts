/**
 * The classroom Progress page's rules: the term to show, the assessment
 * columns, one marks row per student, the last ten school days and the
 * register. Pure, so the page, the lenses and the tests share one
 * implementation.
 *
 * Columns are keyed by `assignmentId`; two assessments with the same name stay
 * two columns. A blank mark (no points, not Missing, not Excused) is left out
 * of the term grade by the server; Missing counts as zero; Excused is left out.
 * The term percent and letter are the server's (`numericGrade`, `letterGrade`).
 */
import { addIsoDays, schoolDayOf, weekdayName } from '@edforge/date-utils'
import { gregorianToBs, roundPercent } from '@aibrains/shared-types'
import { latestByStudent } from './people-insights'
import { atSchool, type CountingPolicy } from './school/attendance'

export interface ProgressPeriod {
  termId: string
  periodId?: string
  name: string
  startDate: string
  endDate: string
  sequence: number
  isCurrent: boolean
  gradesDueDate?: string
}

/** A period's date as YYYY-MM-DD, or '' when the period has none (a term saved without dates). */
const day = (d: string | undefined | null) => (d ?? '').slice(0, 10)

/** The server does not mark the current term, so a term that holds today is it. */
export function isCurrentTerm(p: ProgressPeriod, today: string): boolean {
  return !!p.isCurrent || (day(p.startDate) !== '' && day(p.startDate) <= today && today <= day(p.endDate))
}

/**
 * The term to show first: the current one, else the one holding today, else
 * the latest started, else the first. A term without dates never holds today
 * and never counts as started.
 */
export function pickTerm(periods: readonly ProgressPeriod[], today: string): string | null {
  if (periods.length === 0) return null
  const sorted = sortPeriods(periods)
  const current = sorted.find((p) => p.isCurrent)
  if (current) return periodId(current)
  const holding = sorted.find((p) => day(p.startDate) !== '' && day(p.startDate) <= today && today <= day(p.endDate))
  if (holding) return periodId(holding)
  const started = sorted.filter((p) => day(p.startDate) !== '' && day(p.startDate) <= today)
  return periodId(started[started.length - 1] ?? sorted[0])
}

export function periodId(p: Pick<ProgressPeriod, 'termId' | 'periodId'>): string {
  return p.termId || p.periodId || ''
}

export function sortPeriods<P extends ProgressPeriod>(periods: readonly P[]): P[] {
  return [...periods].sort((a, b) => a.sequence - b.sequence || day(a.startDate).localeCompare(day(b.startDate)))
}

export interface ProgressAssignment {
  assignmentId: string
  assignmentName: string
  assignmentType?: string
  categoryId?: string
  possiblePoints: number
  earnedPoints?: number
  isMissing?: boolean
  isExcused?: boolean
  dueDate?: string
  gradedAt?: string
}

export interface ProgressGrade {
  studentId: string
  studentName?: string
  numericGrade: number
  letterGrade: string
  isFinal: boolean
  updatedAt: string
  assignments?: readonly ProgressAssignment[]
}

export interface ProgressColumn {
  id: string
  name: string
  possible: number
  categoryId?: string
  assignmentType?: string
  /** The assessment's date when known (due date, else the first time it was graded). */
  date: string
  /** The column is a classwork item: same id. */
  linked: boolean
}

/** Every assessment in the term, one column per id, oldest first. */
export function buildColumns(grades: readonly ProgressGrade[], classworkIds: ReadonlySet<string>): ProgressColumn[] {
  const byId = new Map<string, ProgressColumn>()
  for (const g of grades) {
    for (const a of g.assignments ?? []) {
      if (!a.assignmentId) continue
      const date = schoolDayOf(a.dueDate || a.gradedAt) ?? ''
      const prev = byId.get(a.assignmentId)
      if (!prev) {
        byId.set(a.assignmentId, {
          id: a.assignmentId,
          name: a.assignmentName,
          possible: a.possiblePoints,
          categoryId: a.categoryId,
          assignmentType: a.assignmentType,
          date,
          linked: classworkIds.has(a.assignmentId),
        })
      } else if (date && (!prev.date || date < prev.date)) {
        prev.date = date
      }
    }
  }
  return [...byId.values()].sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') || a.name.localeCompare(b.name))
}

export type MarkCell =
  | { kind: 'mark'; earned: number; possible: number; below: boolean }
  | { kind: 'blank' }
  | { kind: 'missing'; possible: number }
  | { kind: 'excused' }

export interface ProgressRosterEntry {
  studentId: string
  studentName?: string
  studentNumber?: string
}

export interface MarkRow {
  studentId: string
  name: string
  number: string
  cells: Record<string, MarkCell>
  term: { percent: number; letter: string } | null
  belowPass: boolean
  blanks: number
  isFinal: boolean
  /** Has marks here but is no longer on the roster. */
  left: boolean
}

function cellFor(a: ProgressAssignment | undefined, possible: number, passMark: number | null): MarkCell {
  if (!a) return { kind: 'blank' }
  if (a.isExcused) return { kind: 'excused' }
  if (a.isMissing) return { kind: 'missing', possible: a.possiblePoints || possible }
  if (typeof a.earnedPoints !== 'number') return { kind: 'blank' }
  const max = a.possiblePoints || possible
  const below = passMark !== null && max > 0 && roundPercent((a.earnedPoints / max) * 100) < passMark
  return { kind: 'mark', earned: a.earnedPoints, possible: max, below }
}

export function buildMarkRows(input: {
  roster: readonly ProgressRosterEntry[]
  grades: readonly ProgressGrade[]
  columns: readonly ProgressColumn[]
  passMark: number | null
}): MarkRow[] {
  const { roster, grades, columns, passMark } = input
  const latest = latestByStudent(grades)
  const onRoster = new Set(roster.map((s) => s.studentId))
  const build = (studentId: string, name: string, number: string, left: boolean): MarkRow => {
    const g = latest.get(studentId)
    const byId = new Map((g?.assignments ?? []).map((a) => [a.assignmentId, a]))
    const cells: Record<string, MarkCell> = {}
    let blanks = 0
    for (const c of columns) {
      const cell = cellFor(byId.get(c.id), c.possible, passMark)
      if (cell.kind === 'blank') blanks += 1
      cells[c.id] = cell
    }
    const counted = (g?.assignments ?? []).some((a) => typeof a.earnedPoints === 'number' || a.isMissing)
    const term = g && counted ? { percent: roundPercent(g.numericGrade), letter: g.letterGrade } : null
    return {
      studentId,
      name,
      number,
      cells,
      term,
      belowPass: !!term && passMark !== null && term.percent < passMark,
      blanks: left ? 0 : blanks,
      isFinal: g?.isFinal ?? false,
      left,
    }
  }
  const current = roster.map((s) => build(s.studentId, s.studentName?.trim() || s.studentNumber || s.studentId, s.studentNumber ?? '', false))
  const gone = [...latest.values()]
    .filter((g) => !onRoster.has(g.studentId))
    .map((g) => build(g.studentId, g.studentName?.trim() || g.studentId, '', true))
    .sort((a, b) => a.name.localeCompare(b.name))
  return [...current, ...gone]
}

export interface MarksSummary {
  assessments: number
  /** Students on the roster with a term grade. */
  graded: number
  classAverage: number | null
  entered: number
  cells: number
  blanks: number
  blankStudents: number
  belowPass: number
  pass: number
  allFinal: boolean
  /** Finalized term grades in the classroom, students who left included: what unfinalize reopens. */
  finalized: number
}

export function summarizeMarks(rows: readonly MarkRow[], columns: readonly ProgressColumn[]): MarksSummary {
  const current = rows.filter((r) => !r.left)
  const withTerm = current.filter((r) => r.term)
  const cells = current.length * columns.length
  const blanks = current.reduce((n, r) => n + r.blanks, 0)
  const sum = withTerm.reduce((n, r) => n + (r.term?.percent ?? 0), 0)
  return {
    assessments: columns.length,
    graded: withTerm.length,
    classAverage: withTerm.length > 0 ? roundPercent(sum / withTerm.length) : null,
    entered: cells - blanks,
    cells,
    blanks,
    blankStudents: current.filter((r) => r.blanks > 0).length,
    belowPass: withTerm.filter((r) => r.belowPass).length,
    pass: withTerm.filter((r) => !r.belowPass).length,
    allFinal: withTerm.length > 0 && withTerm.every((r) => r.isFinal),
    finalized: rows.filter((r) => r.isFinal).length,
  }
}

/** A typed mark: a number from 0 to the maximum, or empty. */
export function parseMark(value: string, max: number): { ok: true; value: number | null } | { ok: false; reason: 'nan' | 'negative' | 'over' } {
  const v = value.trim()
  if (v === '') return { ok: true, value: null }
  const n = Number(v)
  if (!Number.isFinite(n)) return { ok: false, reason: 'nan' }
  if (n < 0) return { ok: false, reason: 'negative' }
  if (max > 0 && n > max) return { ok: false, reason: 'over' }
  return { ok: true, value: n }
}

// ---------------------------------------------------------------------------
// School days and the register
// ---------------------------------------------------------------------------

function weekday(isoDate: string): number {
  return new Date(`${isoDate.slice(0, 10)}T00:00:00Z`).getUTCDay()
}

/**
 * Days off when the school calendar has no rows: Saturday in a Bikram Sambat
 * school (a Sunday–Friday week), Saturday and Sunday otherwise.
 */
export function fallbackWeekend(calendarSystem: string | undefined): number[] {
  return calendarSystem === 'bikram_sambat' ? [6] : [0, 6]
}

export interface CalendarDay {
  date: string
  isInstructionalDay: boolean
}

/**
 * The last `count` school days up to and including today, oldest first. The
 * school calendar decides when it has rows for the range; otherwise every
 * day but the weekend counts.
 */
export function lastSchoolDays(today: string, calendar: readonly CalendarDay[] | null, count: number, weekend: readonly number[]): string[] {
  const out: string[] = []
  if (calendar && calendar.length > 0) {
    const instructional = calendar
      .filter((d) => d.isInstructionalDay && d.date.slice(0, 10) <= today)
      .map((d) => d.date.slice(0, 10))
      .sort()
    return [...new Set(instructional)].slice(-count)
  }
  for (let d = today, guard = 0; out.length < count && guard < count * 3; d = addIsoDays(d, -1), guard += 1) {
    if (!weekend.includes(weekday(d))) out.unshift(d)
  }
  return out
}

export type RegisterCode = 'P' | 'A' | 'T' | 'E' | 'R' | 'H' | 'none'

const CODE: Record<string, RegisterCode> = {
  present: 'P',
  absent: 'A',
  late: 'T',
  excused: 'E',
  remote: 'R',
  half_day: 'H',
  early_departure: 'H',
}


export interface RegisterDay {
  date: string
  taken: boolean
  /** Students at school that day, percent, by the school's counting policy. */
  rate: number | null
  /** Under the attendance line (the at-risk percent). */
  under: boolean
  isToday: boolean
}

export interface RegisterRecord {
  studentId: string
  status: string
}

/** One summary per day; `undefined` records mean the day hasn't loaded yet. */
export function buildRegisterDays(
  days: readonly string[],
  recordsByDay: Readonly<Record<string, readonly RegisterRecord[] | undefined>>,
  today: string,
  linePct: number,
  policy: CountingPolicy = {},
): RegisterDay[] {
  return days.map((date) => {
    const records = recordsByDay[date] ?? []
    const taken = records.length > 0
    const rate = taken ? atSchool(records, policy).rate : null
    return { date, taken, rate, under: rate !== null && rate < linePct, isToday: date === today }
  })
}

/** Each student's code per day. */
export function registerCodes(
  studentIds: readonly string[],
  days: readonly string[],
  recordsByDay: Readonly<Record<string, readonly RegisterRecord[] | undefined>>,
): Record<string, RegisterCode[]> {
  const out: Record<string, RegisterCode[]> = {}
  const maps = days.map((d) => new Map((recordsByDay[d] ?? []).map((r) => [r.studentId, CODE[r.status] ?? 'P'])))
  for (const id of studentIds) out[id] = maps.map((m) => m.get(id) ?? 'none')
  return out
}

/** The class's school-wide presence over the trend window: the mean of the students' rates. */
export function classRate(rates: readonly number[]): number | null {
  if (rates.length === 0) return null
  return Math.round((rates.reduce((n, r) => n + r, 0) / rates.length) * 10) / 10
}

export type ProgressFocus = 'today' | 'blank' | 'marks' | 'attendance'

/** A day's short label: the day of the month in the school's calendar and the weekday. */
export function dayLabel(day: string, calendar: string, locale: string): { n: string; w: string } {
  const d = new Date(`${day}T00:00:00Z`)
  const w = weekdayName(d.getUTCDay(), locale, 'short')
  if (calendar === 'bikram_sambat') {
    try {
      return { n: String(gregorianToBs(day).day), w }
    } catch {
      /* fall through */
    }
  }
  return { n: String(d.getUTCDate()), w }
}
