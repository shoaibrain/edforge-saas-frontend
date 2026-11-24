import { readApiError } from '@edforge/api-client/errors'
import { courseRefusalText } from './course-rule-messages'

type T = (key: string, options?: Record<string, unknown>) => string

export interface RosterRefusal {
  /** The student is already in the classroom: count it as done. */
  alreadyIn: boolean
  /** The student's enrollment changed under us: refetch before trying again. */
  reload: boolean
  message: string
}

/** What a failed roster add means, by its code (handoff 02 §2.3). */
export function rosterRefusal(err: unknown, t: T, seats?: number): RosterRefusal {
  const { code, message, payload } = readApiError(err)
  const meta = (payload.meta ?? {}) as { maxEnrollment?: number; capacity?: number }
  switch (code) {
    case 'SECTION_STUDENT_ALREADY_ENROLLED':
      return { alreadyIn: true, reload: false, message }
    case 'STUDENT_NOT_ENROLLED_FOR_YEAR':
      return { alreadyIn: false, reload: false, message: t('classrooms.roster.notEnrolledForYear') }
    case 'ENROLLMENT_CHANGED':
      return { alreadyIn: false, reload: true, message: t('classrooms.roster.enrollmentChanged') }
    case 'SECTION_AT_CAPACITY':
      return { alreadyIn: false, reload: false, message: t('classrooms.roster.atCapacity', { seats: meta.maxEnrollment ?? meta.capacity ?? seats ?? '' }) }
    case 'SECTION_STUDENT_GRADE_NOT_IN_COURSE':
      return { alreadyIn: false, reload: false, message: courseRefusalText(err, t) ?? message }
    default:
      return { alreadyIn: false, reload: false, message }
  }
}
