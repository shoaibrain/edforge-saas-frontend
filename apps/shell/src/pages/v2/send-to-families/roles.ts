import type { V2Role } from '../../../config/nav-v2'

/**
 * Everyone the shell can sign in as: the office and the school's leaders write
 * notices, and the page itself tells anyone else that only they do.
 */
export const roles: V2Role[] = ['admin', 'principal', 'vice-principal', 'staff', 'teacher', 'accountant', 'nurse', 'counselor', 'parent', 'student']
