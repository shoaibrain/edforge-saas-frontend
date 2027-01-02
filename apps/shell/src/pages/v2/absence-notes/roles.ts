import type { V2Role } from '../../../config/nav-v2'

/**
 * Today's absence notes and the text queue (design places/absence-notes), for
 * the roles the drawings draw.
 */
export const roles: V2Role[] = ['admin', 'principal', 'vice-principal', 'teacher', 'staff']

/** On trial: shown on uat only (bundler/uat-build.ts) until the page passes the design check. */
export const uatOnly = true
