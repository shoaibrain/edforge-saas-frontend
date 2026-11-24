import { readApiError } from '@edforge/api-client/errors'

type T = (key: string, options?: Record<string, unknown>) => string

const KEY_OF_CODE: Record<string, string> = {
  STANDARDS_DISABLED: 'disabled',
  COURSE_STANDARDS_COPIED: 'copied',
  LEARNING_STANDARD_UNKNOWN: 'unknown',
  CONTENT_STANDARD_EXISTS: 'frameworkExists',
  CONTENT_STANDARD_NOT_FOUND: 'frameworkMissing',
  LEARNING_STANDARD_IMPORT_INVALID: 'importInvalid',
  LEARNING_STANDARD_IMPORT_CONFLICT: 'importConflict',
  COURSE_CHANGED: 'courseChanged',
  ACADEMIC_AGGREGATES_STAFF_ONLY: 'staffOnly',
}

/**
 * A refused standards read or write in plain words, by its code: the
 * framework writes, the import, the course standards move, and the standards
 * fields of a course save. Null for any other error.
 */
export function standardsRefusalText(err: unknown, t: T): string | null {
  const key = KEY_OF_CODE[readApiError(err).code ?? '']
  return key ? t(`school.curriculum.standards.refusal.${key}`) : null
}
