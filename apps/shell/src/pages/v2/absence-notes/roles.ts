import type { V2Role } from '../../../config/nav-v2'

/**
 * Today's absence notes and the text queue (design places/absence-notes). Built
 * for admin, principal, vice-principal, teacher and staff, and switched off:
 * a role is added once every state of its captures has been compared.
 */
export const roles: V2Role[] = []

/** On trial: shown on uat only (bundler/uat-build.ts) until the page passes the design check. */
export const uatOnly = true
