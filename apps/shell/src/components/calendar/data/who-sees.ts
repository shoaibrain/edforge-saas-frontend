/**
 * Whose calendar holds what (CL-2): a person sees what they act on or what
 * changes their day, not everything the school does. The server still decides
 * what they may read; this only leaves out what isn't theirs.
 */
import type { Persona } from '@edforge/abac'

type Audience = readonly Persona[]

export const LEADERS: Audience = ['admin', 'principal', 'vice-principal']
export const TEACHING: Audience = [...LEADERS, 'teacher']
export const FAMILIES: Audience = ['parent', 'student']

/** What the school puts on: an assembly, a program, graduation. */
export const SCHOOL_EVENTS: Audience = [...TEACHING, ...FAMILIES]
/** Parent-teacher meetings: also for those who are part of the day around them. */
export const MEETINGS: Audience = [...TEACHING, 'counselor', 'staff', 'parent']
/** Each grade's exams. Everyone else sees when a term's exams run, for that changes the school's day. */
export const EXAMS: Audience = [...TEACHING, 'counselor', ...FAMILIES]
/** Who has the Exams layer to show and hide. */
export const EXAMS_LAYER: Audience = [...EXAMS, 'accountant', 'nurse']
export const GRADES_DUE: Audience = [...TEACHING]
export const REPORT_CARDS: Audience = [...TEACHING, ...FAMILIES]
/** Screenings and checks: the health room, whoever runs the school, the teachers whose classes go, and the families of who goes. */
export const HEALTH: Audience = [...TEACHING, 'nurse', ...FAMILIES]
/** Who has the Health layer to show and hide. */
export const HEALTH_LAYER: Audience = [...HEALTH, 'accountant']
export const FEES: Audience = ['admin', 'accountant']
/** The server answers these with every family's bills, not with their own children's. */
const SCHOOL_BILLS: Audience = [...LEADERS, 'accountant']

export const isFor = (personas: readonly string[], audience: Audience) => audience.some((persona) => personas.includes(persona))
export const isPaying = (personas: readonly string[]) => personas.includes('parent') && !isFor(personas, SCHOOL_BILLS)
export const isFamily = (personas: readonly string[]) => personas.length > 0 && personas.every((persona) => FAMILIES.some((each) => each === persona))
