import type { V2Role } from '../../../config/nav-v2'

/** Who answered (design places/who-answered): the family forms list and one form's answers. */
export const roles: V2Role[] = ['admin', 'principal', 'vice-principal', 'staff', 'teacher']

/** On trial: shown on uat only (bundler/uat-build.ts). */
export const uatOnly = true

export const units = {
  'pending-forms-responses': roles,
  'pending-forms-list': roles,
}
