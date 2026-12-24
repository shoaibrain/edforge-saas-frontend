import type { V2Role } from '../../../config/nav-v2'

/** Leaders set covers (matrix: timetable, Cover a class). The whole-school timetable isn't built yet. */
export const roles: V2Role[] = ['admin', 'principal', 'vice-principal']

export const units = {
  'academics-timetable-cover': ['admin', 'principal', 'vice-principal'],
  'academics-timetable-whole-school': [],
} as const satisfies Record<string, readonly V2Role[]>
