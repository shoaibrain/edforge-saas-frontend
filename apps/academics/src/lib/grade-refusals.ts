import { readApiError } from '@edforge/api-client/errors'

type T = (key: string, options?: Record<string, unknown>) => string

export interface GradeRefusal {
  code?: string
  text: string
  /** The gradebook changed under us (the assessment is gone): refresh it. */
  reload: boolean
}

/**
 * A refused gradebook write (marks, finalize or unfinalize a term, edit or delete an
 * assessment) in plain words, by its code. `nameOf` turns student ids in `meta` into
 * names. TERM_FINALIZED and COURSE_ARCHIVED only refuse while their lock is on, and
 * GRADE_OTHER_SECTION and SECTION_STUDENT_NOT_ENROLLED only reach staff writing as
 * the classroom's staff; all are worded here whatever the flag. Unknown codes keep
 * the server's message.
 */
export function gradeRefusal(err: unknown, t: T, nameOf: (studentId: string) => string = (id) => id): GradeRefusal {
  const { code, message, payload } = readApiError(err)
  const meta = (payload.meta ?? {}) as { studentIds?: unknown; studentId?: unknown }
  const names = Array.isArray(meta.studentIds) ? (meta.studentIds as string[]).map(nameOf).join(', ') : ''
  const say = (key: string, values?: Record<string, unknown>, reload = false): GradeRefusal => ({ code, text: t(`classrooms.progress.refusal.${key}`, values), reload })
  switch (code) {
    case 'TERM_FINALIZED':
      return say('termFinalized')
    case 'GRADE_FINALIZED':
      return names ? say('gradeFinalizedNames', { names }) : say('gradeFinalized')
    case 'COURSE_ARCHIVED':
      return say('courseArchived')
    case 'SECTION_CLOSED':
      return say('sectionClosed')
    case 'GRADE_OTHER_SECTION':
      return typeof meta.studentId === 'string' ? say('otherSectionName', { name: nameOf(meta.studentId) }) : say('otherSection')
    case 'SECTION_STUDENT_NOT_ENROLLED':
      return names ? say('notEnrolledNames', { names }) : say('notEnrolled')
    case 'ASSESSMENT_NOT_FOUND':
      return say('assessmentGone', undefined, true)
    case 'ASSESSMENT_POINTS_BELOW_MARK':
      return names ? say('pointsBelowMarkNames', { names }) : say('pointsBelowMark')
    case 'ASSESSMENT_REF_REQUIRED':
      return say('refRequired', undefined, true)
    default:
      return { code, text: message, reload: false }
  }
}

/** A refused clear of a saved attendance mark. `gone` means it was already cleared. */
export function clearMarkRefusal(err: unknown, t: T): { gone: boolean; text: string } {
  const { code, status, message } = readApiError(err)
  if (code === 'SECTION_ATTENDANCE_NOT_FOUND') return { gone: true, text: '' }
  if (code === 'SECTION_CLOSED') return { gone: false, text: t('classrooms.progress.refusal.sectionClosed') }
  if (code === 'ATTENDANCE_SECTION_NOT_MEETING') return { gone: false, text: t('classrooms.progress.refusal.sectionNotMeeting') }
  if (status === 409) return { gone: false, text: t('classrooms.progress.refusal.markChanged') }
  return { gone: false, text: message }
}
