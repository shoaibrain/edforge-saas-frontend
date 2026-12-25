import type { V2Role } from '../../../config/nav-v2'

/**
 * Today's absence notes and the text queue (design places/absence-notes). The
 * office sends; principals and teachers read; the other staff roles are told
 * the office sends them, so they are listed and see the no-access card.
 */
/** Switched off until every capture is mapped and passes the design check; the switch-on is its own small PR (ruling of 24 Dec). Was: admin, principal, vice-principal, teacher, staff, accountant, nurse, counselor */
export const roles: V2Role[] = []

/** On trial: shown on uat only (bundler/uat-build.ts) until the page passes the design check. */
export const uatOnly = true
