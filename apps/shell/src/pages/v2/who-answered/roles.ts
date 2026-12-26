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
  'final-notices-board': ['admin', 'principal', 'vice-principal', 'staff'],
  // The answers view waits for the list of forms, which is not drawn yet.
  'pending-forms-responses': [],
  // Off until design 2.0.13, which draws the list, is published and every capture is judged.
  'pending-forms-list': [],
}
