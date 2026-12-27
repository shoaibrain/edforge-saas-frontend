import type { V2Role } from '../../../config/nav-v2'

/** Roles served by the v2 Today. A lens joins only once it is built and passes its design checks. */
export const roles: V2Role[] = ['admin', 'principal', 'vice-principal', 'teacher', 'student', 'parent', 'accountant', 'nurse', 'counselor']

/** The screens switched on, each for the roles named: Today itself, not its panels or new-school and all-schools views. */
export const units = { 'shell-today-today': ['admin', 'principal', 'vice-principal', 'teacher', 'parent', 'accountant', 'nurse'], 'shell-today-student': ['student'], 'shell-today-counselor': ['counselor'] }

/** On trial: shown on uat only (bundler/uat-build.ts). Production keeps the current Today. */
export const uatOnly = true
