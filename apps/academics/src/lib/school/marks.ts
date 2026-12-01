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
  /** Weighted categories with no assessment yet. */
  missingCategories: string[]
  status: MarkingStatus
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
    missingCategories,
    status,
  }
}
