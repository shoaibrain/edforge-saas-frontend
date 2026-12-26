import type { V2Role } from '../../../config/nav-v2'

/** The design roles of the Timetable place. A role joins once its captures are mapped and pass. */
export const roles: V2Role[] = ['admin', 'principal', 'vice-principal', 'teacher']

/** Cover a class is for leaders (matrix: timetable); teachers read the whole school. */
export const units = {
  'academics-timetable-cover': ['admin', 'principal', 'vice-principal'],
  'academics-timetable-whole-school': ['admin', 'principal', 'vice-principal', 'teacher'],
} as const
