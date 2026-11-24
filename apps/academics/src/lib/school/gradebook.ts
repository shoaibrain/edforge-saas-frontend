/**
 * The school Gradebook's rules: a classroom's term exam, its letters and
 * assessments for the quick panel, and the totals the hero and status chips
 * show. Letters follow the school's default grading policy (rounding first);
 * blanks are left out of averages.
 */
import { buildColumns, buildMarkRows, type ProgressGrade, type ProgressRosterEntry } from '../progress'
import type { ClassroomRow } from './classrooms'
import type { MarkingStatus } from './marks'
import { letterBands, letterFor, type PolicyLike } from './policy'

export type ExamState = 'none' | 'draft' | 'scheduled' | 'in_progress' | 'closed' | 'published'

export interface TermExam {
  examId?: string
  examName?: string
  status: string
  startDate?: string
  gradeLevels?: readonly string[]
}

const ORDER: ExamState[] = ['draft', 'scheduled', 'in_progress', 'closed', 'published']

/**
 * The term exam a classroom sits: exams of the term whose grade levels include
 * one of the classroom's grades (an exam without grade levels covers every
 * grade). With several, the one furthest behind is what is still to do.
 */
export function termExamFor(grades: readonly string[], exams: readonly TermExam[]): { state: ExamState; exam: TermExam | null } {
  const covering = exams.filter((e) => !e.gradeLevels || e.gradeLevels.length === 0 || e.gradeLevels.some((g) => grades.includes(g)))
  if (covering.length === 0) return { state: 'none', exam: null }
  const ranked = covering
    .filter((e) => ORDER.includes(e.status as ExamState))
    .sort((a, b) => ORDER.indexOf(a.status as ExamState) - ORDER.indexOf(b.status as ExamState) || (a.startDate ?? '').localeCompare(b.startDate ?? ''))
  const exam = ranked[0] ?? null
  return { state: exam ? (exam.status as ExamState) : 'none', exam }
}

/** The school's term exams in one word, from all of the term's exams. */
export function termExamsState(exams: readonly TermExam[]): ExamState {
  return termExamFor([], exams.map((e) => ({ ...e, gradeLevels: undefined }))).state
}

export interface AssessmentLine {
  id: string
  name: string
  categoryName: string | null
  entered: number
  total: number
  blanks: number
}

export interface ClassroomDetail {
  letters: { letter: string; count: number; passing: boolean }[]
  assessments: AssessmentLine[]
  /** Names of students with 0 on every one of two or more assessments. */
  zeroNames: string[]
  /** Weighted categories with no assessment yet, by name. */
  missingCategories: string[]
}

export function classroomDetail(input: {
  roster: readonly ProgressRosterEntry[]
  grades: readonly ProgressGrade[]
  policy: (PolicyLike & { categoryWeights?: readonly { categoryId: string; categoryName: string; weight?: number | null }[] }) | null
  zeroOnEverything: readonly string[]
  missingCategoryIds: readonly string[]
}): ClassroomDetail {
  const { roster, grades, policy } = input
  const columns = buildColumns(grades, new Set())
  const rows = buildMarkRows({ roster, grades, columns, passMark: null }).filter((r) => !r.left)
  const names = new Map((policy?.categoryWeights ?? []).map((c) => [c.categoryId, c.categoryName]))

  const counts = new Map<string, number>()
  for (const r of rows) {
    if (!r.term) continue
    const band = letterFor(r.term.percent, policy)
    if (band) counts.set(band.letter, (counts.get(band.letter) ?? 0) + 1)
  }
  const letters = letterBands(policy)
    .filter((b) => counts.has(b.letter))
    .map((b) => ({ letter: b.letter, count: counts.get(b.letter) ?? 0, passing: b.passing }))

  const assessments = columns.map((c) => {
    const entered = rows.filter((r) => {
      const cell = r.cells[c.id]
      return cell && cell.kind !== 'blank'
    }).length
    return { id: c.id, name: c.name, categoryName: c.categoryId ? names.get(c.categoryId) ?? null : null, entered, total: rows.length, blanks: rows.length - entered }
  })

  const byId = new Map(rows.map((r) => [r.studentId, r.name]))
  return {
    letters,
    assessments,
    zeroNames: input.zeroOnEverything.map((id) => byId.get(id) ?? id),
    missingCategories: input.missingCategoryIds.map((id) => names.get(id) ?? id),
  }
}

export function statusCounts(rows: readonly ClassroomRow[]): Record<MarkingStatus | 'all', number> {
  const open = rows.filter((r) => r.isActive && r.marks)
  const count = (s: MarkingStatus) => open.filter((r) => r.marks?.status === s).length
  return { all: open.length, not_started: count('not_started'), marking: count('marking'), ready: count('ready'), finalized: count('finalized') }
}

export interface ToCheck {
  blanks: number
  blankClassrooms: number
  zero: number
  zeroClassrooms: number
}

export function toCheck(rows: readonly ClassroomRow[]): ToCheck {
  const open = rows.filter((r) => r.isActive && r.marks)
  return {
    blanks: open.reduce((n, r) => n + (r.marks?.blanks ?? 0), 0),
    blankClassrooms: open.filter((r) => (r.marks?.blanks ?? 0) > 0).length,
    zero: open.reduce((n, r) => n + (r.marks?.zeroOnEverything.length ?? 0), 0),
    zeroClassrooms: open.filter((r) => (r.marks?.zeroOnEverything.length ?? 0) > 0).length,
  }
}
