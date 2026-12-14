import { readApiError } from '@edforge/api-client/errors'
import { isVersionConflict } from '@edforge/ui'

type Translate = (key: string, options?: Record<string, unknown>) => string

/**
 * Server error `code` → copy under `settings.serverErrors.*`. Server text is
 * never shown: some of it is English only, names raw roles or regulator
 * acronyms. Only codes seen in the shell are listed; any other code falls
 * back by HTTP status.
 */
export const SERVER_ERROR_KEYS: Readonly<Record<string, ServerErrorKey>> = {
  LAST_TENANT_ADMIN: 'lastAdmin',
  SELF_DEACTIVATION_FORBIDDEN: 'self',
  SELF_MUTATION: 'self',
  EMAIL_IN_USE: 'emailInUse',
  DELEGATION_DENIED: 'delegation',
  ROLE_READ_FORBIDDEN: 'refused',
  PEOPLE_AUDIT_FORBIDDEN: 'refused',
  ACCOUNT_DISABLED: 'accountDisabled',
  ACCOUNT_ALREADY_ACTIVE: 'accountActive',
  VALIDATION_ERROR: 'invalid',
  BAD_REQUEST: 'invalid',
  NOT_FOUND: 'notFound',
  // #1628 R4B-4/8: writes on an archived school, and deleting one past set-up.
  SCHOOL_ARCHIVED: 'archived',
  SCHOOL_PURGE_REQUIRES_SETUP: 'purgeSetup',
  CONFIG_FIELD_ADMIN_ONLY: 'refused',
  CONFIG_EDIT_FORBIDDEN: 'refused',
  SHORT_NAME_DUPLICATE: 'shortNameTaken',
  LEA_HAS_ACTIVE_SCHOOLS: 'leaHasSchools',
}

export type ServerErrorKey =
  | 'lastAdmin'
  | 'self'
  | 'emailInUse'
  | 'delegation'
  | 'refused'
  | 'accountDisabled'
  | 'accountActive'
  | 'invalid'
  | 'notFound'
  | 'archived'
  | 'purgeSetup'
  | 'shortNameTaken'
  | 'leaHasSchools'
  | 'conflict'
  | 'unreachable'
  | 'failed'

/** The copy key for a failed Settings write or read. */
export function serverErrorKey(err: unknown): ServerErrorKey {
  const { code, status } = readApiError(err)
  if (code && Object.hasOwn(SERVER_ERROR_KEYS, code)) return SERVER_ERROR_KEYS[code]
  if (isVersionConflict(err)) return 'conflict'
  if (status === 403) return 'refused'
  if (status === 401) return 'failed'
  if (status === 404) return 'notFound'
  if (status === undefined || status >= 500 || status === 408 || status === 429) return 'unreachable'
  if (status >= 400) return 'invalid'
  return 'failed'
}

/** What to tell the person, in their language. */
export function serverErrorMessage(err: unknown, t: Translate): string {
  return t(`serverErrors.${serverErrorKey(err)}`)
}
