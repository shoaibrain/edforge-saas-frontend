import type { V2Role } from '../../../config/nav-v2'

/**
 * Who answered (design places/who-answered): the notice board is for admin,
 * principal, vice-principal and staff. Built and switched off: a role is added
 * once every state of its captures has been compared with the drawing.
 */
export const roles: V2Role[] = []

/** On trial: shown on uat only (bundler/uat-build.ts) until the page passes the design check. */
export const uatOnly = true

export const units = {
  'final-notices-board': [],
  // Off until every capture is mapped and passes the design check.
  'pending-forms-responses': [],
  'pending-forms-list': [],
}
