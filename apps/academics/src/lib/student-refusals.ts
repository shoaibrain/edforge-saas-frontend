import { isUnansweredWrite, readApiError } from '@edforge/api-client/errors'
import { i18n } from '@edforge/i18n'
import { isVersionConflict } from '@edforge/ui'
import { mergeKinds } from './school/merge'

type T = (key: string, options?: Record<string, unknown>) => string

export interface StudentRefusal {
  code?: string
  text: string
  /** The record changed or the write was already made: reload it, since choices made from it are stale. */
  reload: boolean
}

/**
 * A refused student write (give login, re-enroll, admission, merge, guardian
 * link repair, shared guardians, test record) in plain words, by its code. Unknown codes keep
 * the server's message.
 */
export function studentRefusal(err: unknown, t: T): StudentRefusal {
  const { code, message, payload } = readApiError(err)
  const meta = (payload.meta ?? {}) as { rows?: number; max?: number; conflicts?: Record<string, number> }
  const say = (key: string, values?: Record<string, unknown>, reload = false): StudentRefusal => ({ code, text: t(`school.students.refusal.${key}`, values), reload })
  if (isVersionConflict(err)) return say('changed', undefined, true)
  switch (code) {
    case 'STUDENT_LOGIN_EXISTS':
      return say('loginExists', undefined, true)
    case 'STUDENT_EMAIL_REQUIRED':
      return say('emailRequired')
    case 'STUDENT_ACCOUNT_CONFLICT':
      return say('accountConflict')
    case 'STUDENT_OTHER_SCHOOL':
      return say('otherSchool')
    case 'SCHOOL_MISMATCH':
      return say('schoolMismatch')
    case 'STUDENT_NOT_FOUND':
      return say('notFound', undefined, true)
    case 'STUDENT_ALREADY_MERGED':
      return say('alreadyMerged', undefined, true)
    case 'STUDENT_NOT_LEFT':
      return say('notLeft', undefined, true)
    case 'REENROLL_SAME_YEAR':
      return say('sameYear', undefined, true)
    case 'STUDENT_CHANGED':
      return say('changed', undefined, true)
    case 'ADMISSION_SCHOOL_ONLY':
      return say('admissionSchoolOnly')
    case 'ADMISSION_ALREADY_MADE':
      return say('admissionMade', undefined, true)
    case 'ADMISSION_POSSIBLE_DUPLICATE':
      return say('possibleDuplicate')
    case 'FAMILY_NOT_FOUND':
    case 'FAMILY_CHANGED':
      return say('familyChanged', undefined, true)
    case 'STUDENT_IN_OTHER_FAMILY':
      return say('otherFamily')
    case 'FAMILY_GROUPS_DISABLED':
      return say('familiesOff')
    case 'MERGE_SAME_STUDENT':
      return say('mergeSame')
    case 'MERGE_SCHOOL_ONLY':
      return say('mergeSchoolOnly')
    case 'MERGE_NOT_A_MATCH':
      return say('mergeNotMatch')
    case 'MERGE_CONFLICT':
      return say('mergeConflict', {
        what: mergeKinds(meta.conflicts ?? {}).map(({ kind, count }) => t(`school.students.merge.kind.${kind}`, { count })).join(', '),
      })
    case 'MERGE_TOO_LARGE':
      return say('mergeTooLarge', { rows: meta.rows ?? '', max: meta.max ?? '' })
    case 'MERGE_CHANGED':
      return say('mergeChanged', undefined, true)
    case 'STUDENT_MERGE_DISABLED':
      return say('mergeDisabled')
    case 'TEST_RECORDS_DISABLED':
      return say('testRecordsOff')
    case 'TEST_RECORD_SCHOOL_ONLY':
      return say('testRecordSchoolOnly')
    case 'GUARDIAN_NOT_FOUND':
      return say('guardianNotFound', undefined, true)
    case 'REPAIR_LINK_FORBIDDEN':
      return say('repairForbidden')
    case 'UNKNOWN_USER':
      return say('unknownUser', undefined, true)
    case 'SHARED_CONTACTS_DISABLED':
      return say('sharedOff')
    case 'SHARED_CONTACT_SCHOOL_ONLY':
      return say('sharedSchoolOnly')
    case 'CONTACT_MEMBERS_SPLIT':
      return say('contactSplit')
    case 'CONTACT_TOO_MANY_MEMBERS':
      return say('contactTooMany')
    case 'CONTACT_MEMBER_REPEATED':
      return say('contactRepeated')
    // #1626/#1628: one person twice on the same student, and a family with no primary or payer contact.
    case 'CONTACT_REPEATED_ON_STUDENT':
      return say('contactOnStudent')
    case 'FAMILY_CONTACT_REQUIRED':
      return say('familyContact')
    default:
      return { code, text: isUnansweredWrite(err) ? i18n.t('common:unanswered') : message, reload: false }
  }
}
