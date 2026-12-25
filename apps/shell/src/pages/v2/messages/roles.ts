import type { V2Role } from '../../../config/nav-v2'

/**
 * A role is added to a unit, with its captures, once its screen matches the approved one. The page is also
 * built for admin, principal, vice-principal, staff, accountant, nurse, counselor, warden.
 */
export const roles: V2Role[] = ['teacher', 'parent', 'accountant', 'nurse', 'counselor', 'student']
export const units = { 'pending-messages-segments': ['teacher', 'parent', 'accountant', 'nurse', 'counselor', 'student'] }
