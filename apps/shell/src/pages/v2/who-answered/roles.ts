import type { V2Role } from '../../../config/nav-v2'

/**
 * Who answered (design places/who-answered): leaders, the office and teachers
 * see who answered a form; the notice board is for leaders and the office.
 */
/** Switched off until every capture is mapped and passes the design check; the switch-on is its own small PR (ruling of 24 Dec). Was: admin, principal, vice-principal, teacher, staff */
export const roles: V2Role[] = []

/** On trial: shown on uat only (bundler/uat-build.ts) until the page passes the design check. */
export const uatOnly = true
