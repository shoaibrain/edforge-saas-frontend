import type { V2Role } from '../../../config/nav-v2'

/**
 * A role is added to a unit, with its captures, once its screen matches the approved one. The page is also
 * built for warden and student.
 */
export const roles: V2Role[] = ['admin', 'principal', 'vice-principal', 'staff', 'teacher', 'accountant', 'nurse', 'counselor', 'parent']
export const units = {
  'pending-messages-segments': ['admin', 'principal', 'vice-principal', 'staff', 'teacher', 'accountant', 'nurse', 'counselor', 'parent'],
  'pending-messages-supervised': ['admin', 'principal', 'vice-principal'],
  'pending-conversations-conversations': ['principal', 'vice-principal', 'staff', 'teacher', 'accountant', 'nurse', 'counselor'],
}
