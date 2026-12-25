import type { V2Role } from '../../../config/nav-v2'

/**
 * Today's absence notes and the text queue (design places/absence-notes). The
 * office sends; principals, vice principals and teachers read. Only the roles
 * the drawing's captures judge are listed.
 */
export const roles: V2Role[] = ['admin', 'principal', 'vice-principal', 'teacher', 'staff']

/** On trial: shown on uat only (bundler/uat-build.ts) until the page passes the design check. */
export const uatOnly = true
