/**
 * Whose calendar holds what (CL-2): a person sees what they act on or what
 * changes their day, not everything the school does. The server still decides
 * what they may read; this only leaves out what isn't theirs.
 */
import type { Persona } from '@edforge/abac'

type Audience = readonly Persona[]

export const LEADERS: Audience = ['admin', 'principal', 'vice-principal']
const TEACHING: Audience = [...LEADERS, 'teacher']
const FAMILIES: Audience = ['parent', 'student']

/** What the school puts on: an assembly, a program, graduation. */
export const SCHOOL_EVENTS: Audience = [...TEACHING, ...FAMILIES]
/** Parent-teacher meetings: also for those who are part of the day around them. */
export const MEETINGS: Audience = [...TEACHING, 'counselor', 'staff', ...FAMILIES]
export const EXAMS: Audience = [...TEACHING, 'counselor', ...FAMILIES]
export const GRADES_DUE: Audience = TEACHING
export const REPORT_CARDS: Audience = [...TEACHING, ...FAMILIES]
export const FEES: Audience = ['admin', 'accountant']

export const isFor = (personas: readonly string[], audience: Audience) => audience.some((persona) => personas.includes(persona))
export const isFamily = (personas: readonly string[]) => personas.length > 0 && personas.every((persona) => FAMILIES.some((each) => each === persona))
