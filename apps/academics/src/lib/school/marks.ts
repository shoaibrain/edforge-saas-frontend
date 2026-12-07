/**
 * One classroom's classwork marks for a term, as the school-wide tabs show
 * them: how far marking has got, the classwork average, who is below the pass
 * mark, who has zero on every assessment, and whether the term is ready to
 * finalize. Builds on the classroom Progress rules, so both pages agree.
 *
 * Pre-primary classrooms are never judged pass or fail. "Ready to finalize"
 * needs every weighted category to have an assessment, every student marked
 * or excused, and the finalize window to be open.
 */
import { addIsoDays } from '@edforge/date-utils'
import { buildColumns, buildMarkRows, summarizeMarks, type ProgressGrade, type ProgressRosterEntry } from '../progress'

export type MarkingStatus = 'not_started' | 'marking' | 'ready' | 'finalized'

export interface ClassroomMarks {
  assessments: number
  entered: number
  cells: number
  blanks: number
  classAverage: number | null
  /** Students with a term mark. */
  graded: number
  /** null for a pre-primary classroom, which is not judged. */
  belowPass: number | null
  /** Students with 0 on every one of two or more assessments: usually an entry slip. */
  zeroOnEverything: string[]
  /**
   * How many students have zero on everything. Equals `zeroOnEverything.length`
   * from the classroom's own grades; the sections summary sends only the count.
   */
  zeroCount: number
  /** Weighted categories with no assessment yet. */
  missingCategories: string[]
  status: MarkingStatus
  /**
   * NET-1: built from a sections summary that carries no assessment counts
   * (an older backend): `assessments`, `entered`, `cells`, `blanks`,
   * `zeroCount` and `missingCategories` are unknown (0 / empty). Read
   * "has marks" with `hasMarks`, and "students still without a mark" from
   * `unmarked`. A summary with the counts gives full marks without this flag.
   */
  fromSummary?: true
  /** With `fromSummary`: students on the roster without a term mark. */
  unmarked?: number
}

/** The classroom has any marks this term. */
export function hasMarks(m: ClassroomMarks): boolean {
  return m.fromSummary ? m.graded > 0 : m.assessments > 0
}

/** The term's figures `GET /academics/sections/summary` gives for one classroom (NET-1). */
export interface SummaryGradebook {
  gradedStudentCount: number
  finalizedCount: number
  passingCount: number
  averagePercentage: number | null
  assessmentCount?: number
  totalCells?: number
  enteredCells?: number
  blankCount?: number
  zeroOnEverythingCount?: number
  /** Every mark entered and not every student finalized. */
  ready?: boolean
}

/**
 * One classroom's marks from the sections summary: the same average, graded
 * count and below-pass count the classroom's own grades give. With the fill
 * counts (assessments, cells, blanks, zero on everything, ready) it is the
 * whole row the gradebook shows; "ready" also needs the finalize window open.
 * Which students have zero on everything, and which weighted categories have
 * no assessment, need the classroom's own grades. Pre-primary classrooms are
 * never judged pass or fail.
 */
export function summaryMarks(g: SummaryGradebook, input: { studentCount: number; prePrimary: boolean; windowOpen?: boolean }): ClassroomMarks {
  const graded = g.gradedStudentCount
  const classAverage = g.averagePercentage === null ? null : Math.round(g.averagePercentage * 10) / 10
  const belowPass = input.prePrimary ? null : Math.max(0, graded - g.passingCount)
  const allFinal = graded > 0 && g.finalizedCount >= graded
  const { assessmentCount, totalCells, enteredCells, blankCount, zeroOnEverythingCount } = g
  if (assessmentCount !== undefined && totalCells !== undefined && enteredCells !== undefined && blankCount !== undefined && zeroOnEverythingCount !== undefined) {
    const status: MarkingStatus =
      assessmentCount === 0 ? 'not_started' : g.ready ? (input.windowOpen ?? true ? 'ready' : 'marking') : allFinal ? 'finalized' : 'marking'
    return {
      assessments: assessmentCount,
      entered: enteredCells,
      cells: totalCells,
      blanks: blankCount,
      classAverage,
      graded,
      belowPass,
      zeroOnEverything: [],
      zeroCount: zeroOnEverythingCount,
      missingCategories: [],
      status,
    }
  }
  return {
    assessments: 0,
    entered: 0,
    cells: 0,
    blanks: 0,
    classAverage,
    graded,
    belowPass,
    zeroOnEverything: [],
    zeroCount: 0,
    missingCategories: [],
    status: graded === 0 ? 'not_started' : allFinal ? 'finalized' : 'marking',
    fromSummary: true,
    unmarked: Math.max(0, input.studentCount - graded),
  }
}

/** Finalizing opens three weeks before grades are due, or two before the term ends. */
export function finalizeWindowOpen(term: { gradesDueDate?: string; endDate?: string } | null, today: string): boolean {
  if (!term) return true
  if (term.gradesDueDate) return today >= addIsoDays(term.gradesDueDate.slice(0, 10), -21)
  if (term.endDate) return today >= addIsoDays(term.endDate.slice(0, 10), -14)
  return true
}

export function classroomMarks(input: {
  roster: readonly ProgressRosterEntry[]
  grades: readonly ProgressGrade[]
  passMark: number | null
  prePrimary: boolean
  /** Category ids that carry weight in the term grade. */
  weightedCategoryIds: readonly string[]
  windowOpen: boolean
}): ClassroomMarks {
  const { roster, grades, passMark, prePrimary, weightedCategoryIds, windowOpen } = input
  const columns = buildColumns(grades, new Set())
  const rows = buildMarkRows({ roster, grades, columns, passMark: prePrimary ? null : passMark })
  const summary = summarizeMarks(rows, columns)
  const current = rows.filter((r) => !r.left)

  const zeroOnEverything =
    columns.length >= 2
      ? current
          .filter((r) => columns.every((c) => {
            const cell = r.cells[c.id]
            return cell?.kind === 'mark' && cell.earned === 0
          }))
          .map((r) => r.studentId)
      : []

  const usedCategories = new Set(columns.map((c) => c.categoryId).filter(Boolean))
  const missingCategories = weightedCategoryIds.filter((id) => !usedCategories.has(id))

  let status: MarkingStatus
  if (summary.assessments === 0) status = 'not_started'
  else if (summary.allFinal) status = 'finalized'
  else if (summary.blanks === 0 && missingCategories.length === 0 && windowOpen) status = 'ready'
  else status = 'marking'

  return {
    assessments: summary.assessments,
    entered: summary.entered,
    cells: summary.cells,
    blanks: summary.blanks,
    classAverage: summary.classAverage,
    graded: summary.graded,
    belowPass: prePrimary ? null : summary.belowPass,
    zeroOnEverything,
    zeroCount: zeroOnEverything.length,
    missingCategories,
    status,
  }
}
