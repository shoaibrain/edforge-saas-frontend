import type { V2Role } from '../../../config/nav-v2'

/** Families first: they open the Calendar on what is coming. Staff keep today's page until their captures pass. */
export const roles: V2Role[] = ['parent', 'student']

/** The screens switched on, each for the roles named: a family's Calendar is its Schedule until the other views pass. */
export const units = { 'shell-calendar-schedule': ['parent', 'student'], 'shell-calendar-day': ['parent', 'student'], 'shell-calendar-week': ['parent', 'student'], 'shell-calendar-month': ['parent', 'student'], 'shell-calendar-term': ['parent', 'student'] }

/** On trial: shown on uat only (bundler/uat-build.ts). Production keeps the current Calendar until the whole page passes. */
export const uatOnly = true
