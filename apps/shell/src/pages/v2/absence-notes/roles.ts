import type { V2Role } from '../../../config/nav-v2'

/**
 * Today's absence notes and the text queue (design places/absence-notes). The
 * office sends; principals and teachers read; the other staff roles are told
 * the office sends them, so they are listed and see the no-access card.
 */
export const roles: V2Role[] = ['admin', 'principal', 'vice-principal', 'teacher', 'staff', 'accountant', 'nurse', 'counselor']

/** On trial: shown on uat only (bundler/uat-build.ts) until the page passes the design check. */
export const uatOnly = true
