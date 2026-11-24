import { readApiError } from '@edforge/api-client/errors'

type T = (key: string, options?: Record<string, unknown>) => string

/** The copy for a grading-policy refusal, by its code (handoff 02 §2.7). */
export function policyErrorMessage(err: unknown, t: T): string {
  const { code, message, payload } = readApiError(err)
  switch (code) {
    case 'POLICY_DEFAULT_REQUIRED':
      return t('school.policies.errors.defaultRequired')
    case 'POLICY_DEFAULT_INACTIVE':
      return t('school.policies.errors.defaultInactive')
    case 'POLICY_DEFAULT_CONFLICT':
      return t('school.policies.errors.defaultConflict')
    case 'INVALID_GRADING_POLICY_FIELDS': {
      const meta = payload.meta as { fields?: unknown } | undefined
      // The server names each field as { field, message }.
      const fields = Array.isArray(meta?.fields)
        ? meta.fields.map((f) => (typeof f === 'string' ? f : (f as { field?: string })?.field)).filter(Boolean).join(', ')
        : ''
      return fields ? t('school.policies.errors.invalidFields', { fields }) : message
    }
    default:
      return message
  }
}

export function isPolicyDefaultConflict(err: unknown): boolean {
  return readApiError(err).code === 'POLICY_DEFAULT_CONFLICT'
}
