/**
 * What the signed-in person may do to one exam (plan §6.3): the server's
 * pairs (`exams`, `exam-scores`, `result-cards`) combined with the exam's
 * status, so no control that would 403 or 409 is ever offered.
 */
import type { ExamStatus } from '@aibrains/shared-types'
import { acceptsExamCourseMutations } from '../../schemas/exam-state-machine'

export interface ExamPermissions {
  view: boolean
  create: boolean
  edit: boolean
  transition: boolean
  delete: boolean
  enterMarks: boolean
  viewCards: boolean
  editCards: boolean
  publishCards: boolean
}

export interface ExamAbilities {
  create: boolean
  edit: boolean
  transition: boolean
  /** Delete is offered at all (the rule is checked separately: Draft, or Scheduled with no marks). */
  delete: boolean
  enterMarks: (courseId: string) => boolean
  viewCards: boolean
  editCards: boolean
  publish: boolean
  /** Read-only roles: the list shows no checkboxes and the quick look opens the exam. */
  readOnly: boolean
}

export function examAbilities({
  can,
  status,
  mine,
}: {
  can: ExamPermissions
  status?: ExamStatus
  /**
   * Course ids the person teaches in this exam's grades, or null when they may
   * enter marks for every paper. Cosmetic until B1 scopes `exam-scores:enter`.
   */
  mine?: ReadonlySet<string> | null
}): ExamAbilities {
  const editable = status ? acceptsExamCourseMutations(status) : true
  return {
    create: can.create,
    edit: can.edit && editable,
    transition: can.transition,
    delete: can.delete && (status === undefined || status === 'draft' || status === 'scheduled'),
    enterMarks: (courseId) => can.enterMarks && status === 'in_progress' && (!mine || mine.has(courseId)),
    viewCards: can.viewCards,
    editCards: can.editCards,
    publish: can.publishCards && can.transition,
    readOnly: !can.create && !can.edit && !can.transition && !can.delete,
  }
}

/** Delete rule (§5.2, R11): a Draft, or a Scheduled exam with zero marks (known only after the full score read). */
export function deleteAllowed(status: ExamStatus, marks: number | null): boolean {
  if (status === 'draft') return true
  return status === 'scheduled' && marks === 0
}
