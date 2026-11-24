import { readApiError } from '@edforge/api-client/errors'
import { courseIssueText } from './course-rule-messages'
import type { CourseRuleIssue } from '../types/wave1'

type T = (key: string, options?: Record<string, unknown>) => string

export interface RosterRefusal {
  /** The student is already in the classroom: count it as done. */
  alreadyIn: boolean
  /** The student's enrollment changed under us: refetch before trying again. */
  reload: boolean
  message: string
}

export interface RosterRefusalContext {
  seats?: number
  /** The classroom a refusal's `meta.sectionId` names, e.g. "UKG Section B". */
  classroomName?: (sectionId: string) => string | undefined
}

/**
 * A roster refusal in plain words, by its code: a single or batch enroll, or a
 * move. A batch result carries code and message but no meta.
 */
export function rosterRefusalOf(
  refusal: { code?: string; message?: string; meta?: Record<string, unknown> },
  t: T,
  ctx: RosterRefusalContext = {},
): RosterRefusal {
  const { code, message = '' } = refusal
  const meta = (refusal.meta ?? {}) as { maxEnrollment?: number; capacity?: number; sectionId?: string }
  const other = meta.sectionId ? ctx.classroomName?.(meta.sectionId) : undefined
  const say = (text: string, reload = false): RosterRefusal => ({ alreadyIn: false, reload, message: text })
  switch (code) {
    case 'SECTION_STUDENT_ALREADY_ENROLLED':
      return { alreadyIn: true, reload: false, message }
    case 'STUDENT_NOT_ENROLLED_FOR_YEAR':
      return say(t('classrooms.roster.notEnrolledForYear'))
    case 'STUDENT_NOT_ACTIVE':
      return say(t('classrooms.roster.notActive'))
    case 'ENROLLMENT_CHANGED':
    case 'SECTION_ENROLLMENT_CHANGED':
      return say(t('classrooms.roster.enrollmentChanged'), true)
    case 'SECTION_AT_CAPACITY':
      return say(t('classrooms.roster.atCapacity', { seats: meta.maxEnrollment ?? meta.capacity ?? ctx.seats ?? '' }))
    case 'SECTION_STUDENT_GRADE_NOT_IN_COURSE':
      return say(courseIssueText({ code, severity: 'error', message, meta } as CourseRuleIssue, t))
    case 'SECTION_COURSE_ALREADY_TAKEN':
      return say(other ? t('classrooms.roster.courseTakenIn', { classroom: other }) : t('classrooms.roster.courseTaken'))
    case 'SECTION_STUDENT_CLASH':
      return say(other ? t('classrooms.roster.clashWith', { classroom: other }) : t('classrooms.roster.clash'))
    case 'SECTION_CLOSED':
      return say(t('classrooms.roster.closed'))
    case 'SECTION_INACTIVE':
      return say(t('classrooms.roster.inactive'))
    case 'SECTION_OUT_OF_SCOPE':
      return say(t('classrooms.roster.outOfScope'))
    case 'SECTION_STUDENT_NOT_ENROLLED':
      return say(t('classrooms.roster.notInClassroom'), true)
    case 'SECTION_MOVE_DIFFERENT_COURSE':
      return say(t('classrooms.roster.moveDifferentCourse'))
    default:
      return say(message)
  }
}

/** What a failed roster write means, read from the error envelope. */
export function rosterRefusal(err: unknown, t: T, seats?: number, ctx: Omit<RosterRefusalContext, 'seats'> = {}): RosterRefusal {
  const { code, message, payload } = readApiError(err)
  return rosterRefusalOf({ code, message, meta: payload.meta as Record<string, unknown> | undefined }, t, { ...ctx, seats })
}

/** Why the class list PDF couldn't be made, in plain words. */
export function rosterPdfError(err: unknown, t: T): string {
  switch (readApiError(err).code) {
    case 'SECTION_NOT_FOUND':
      return t('classrooms.people.roster.notFound')
    case 'SECTION_OUT_OF_SCOPE':
      return t('classrooms.people.roster.outOfScope')
    default:
      return t('classrooms.people.roster.failed')
  }
}
