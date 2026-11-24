/**
 * Closing and reopening a classroom: the reason codes the server takes, and
 * each refusal in plain words, read from the error envelope. The close and
 * reopen hooks refresh every classroom read afterwards, so a refusal that
 * means "out of date" only has to say so.
 */
import { readApiError } from '@edforge/api-client/errors'
import type { SectionCloseReason } from '../types/wave1'

type Translate = (key: string, values?: Record<string, unknown>) => string

/** The close page's reasons, as the server's codes. */
export const CLOSE_REASONS = {
  endOfYear: 'end_of_year',
  merged: 'merged',
  mistake: 'created_by_mistake',
} as const satisfies Record<string, SectionCloseReason>

export type CloseReasonChoice = keyof typeof CLOSE_REASONS

/** The i18n key under `classrooms.close.reasons` for a stored reason. */
export function closeReasonKey(reason: SectionCloseReason): string {
  return (Object.keys(CLOSE_REASONS) as CloseReasonChoice[]).find((k) => CLOSE_REASONS[k] === reason) ?? 'other'
}

/** Why a close was refused. `classroomName` names a classroom by id from `meta.sectionId`. */
export function closeRefusal(err: unknown, t: Translate, classroomName: (sectionId: string) => string | undefined): string {
  const { code, message, payload } = readApiError(err)
  const meta = (payload.meta ?? {}) as { sectionId?: string; seats?: number; count?: number }
  const say = (key: string, values?: Record<string, unknown>) => t(`classrooms.close.refusal.${key}`, values)
  switch (code) {
    case 'SECTION_END_DATE_INVALID':
      return say('endDate')
    case 'SECTION_AT_CAPACITY': {
      const classroom = meta.sectionId ? classroomName(meta.sectionId) : undefined
      return classroom ? say('atCapacityIn', { classroom, count: meta.seats ?? 0 }) : say('atCapacity', { count: meta.seats ?? 0 })
    }
    case 'SECTION_MOVE_DIFFERENT_COURSE':
    case 'SECTION_MOVE_SAME_SECTION':
      return say('differentCourse')
    case 'SECTION_STUDENT_NOT_ENROLLED':
    case 'SECTION_CLOSE_STUDENT_LISTED_TWICE':
      return say('rosterChanged')
    case 'SECTION_CLOSE_STUDENTS_REMAIN':
      return say('joined', { count: meta.count ?? 0 })
    case 'SECTION_ENROLLMENT_CHANGED':
      return say('unfinished')
    case 'SECTION_STATE_CHANGED':
      return say('stateChanged')
    case 'SECTION_NOT_FOUND':
      return t('classrooms.closed.refusal.notFound')
    case 'SECTION_OUT_OF_SCOPE':
      return t('classrooms.roster.outOfScope')
    default:
      return message
  }
}

/** Why a reopen was refused. */
export function reopenRefusal(err: unknown, t: Translate): string {
  const { code, message } = readApiError(err)
  const say = (key: string) => t(`classrooms.closed.refusal.${key}`)
  switch (code) {
    case 'SECTION_NOT_CLOSED':
      return say('notClosed')
    case 'SECTION_STATE_CHANGED':
      return say('stateChanged')
    case 'SECTION_NOT_FOUND':
      return say('notFound')
    case 'SECTION_OUT_OF_SCOPE':
      return t('classrooms.roster.outOfScope')
    default:
      return message
  }
}
