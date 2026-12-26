import type { V2Role } from '../../../config/nav-v2'

const FAMILIES: V2Role[] = ['parent', 'student']
const LEADERS: V2Role[] = ['admin', 'principal', 'vice-principal']
const STAFF: V2Role[] = [...LEADERS, 'teacher', 'staff', 'accountant', 'nurse', 'counselor']

export const roles: V2Role[] = [...FAMILIES, ...STAFF]

/** The screens switched on, each for the roles named: a family's Calendar is its Schedule until the other views pass. */
export const units = {
  'shell-calendar-schedule': roles,
  'shell-calendar-day': STAFF,
  'shell-calendar-week': STAFF,
  'shell-calendar-month': STAFF,
  'shell-calendar-term': STAFF,
  'shell-calendar-new-event': [...LEADERS, 'accountant'],
}

/** On trial: shown on uat only (bundler/uat-build.ts). Production keeps the current Calendar until the whole page passes. */
export const uatOnly = true
