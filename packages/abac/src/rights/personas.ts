/**
 * The people the approved design draws, by what they do at one school. A user
 * can be several at once (a teacher who is also a warden). Most come from the
 * roles the server assigns; three come from facts the server keeps on records.
 */

import type { SchoolRole, UserIdentity } from '@edforge/types'

export type Persona =
  | 'admin'
  | 'principal'
  | 'vice-principal'
  | 'accountant'
  | 'teacher'
  | 'nurse'
  | 'counselor'
  | 'librarian'
  | 'staff'
  | 'warden'
  | 'driver'
  | 'helper'
  | 'caretaker'
  | 'parent'
  | 'student'

export const PERSONAS: readonly Persona[] = [
  'admin',
  'principal',
  'vice-principal',
  'accountant',
  'teacher',
  'nurse',
  'counselor',
  'librarian',
  'staff',
  'warden',
  'driver',
  'helper',
  'caretaker',
  'parent',
  'student',
]

/** Everyone who works at the school: the design's `*staff`. */
export const STAFF_PERSONAS: readonly Persona[] = PERSONAS.filter((p) => p !== 'parent' && p !== 'student')

const ROLE_PERSONA: Record<SchoolRole, Persona> = {
  Principal: 'principal',
  VicePrincipal: 'vice-principal',
  Accountant: 'accountant',
  Teacher: 'teacher',
  Nurse: 'nurse',
  Counselor: 'counselor',
  Staff: 'staff',
  Parent: 'parent',
  Student: 'student',
}

/**
 * Facts the server keeps on records rather than as roles:
 * - `warden`: the user's staff id is in a residence's `wardenStaffIds`.
 * - `driver`: the user's staff id is a route's or vehicle's `driverStaffId`.
 * - `librarian`: the user's staff record has `staffRole: 'librarian'`.
 *
 * The bus helper has no record on the server yet (edforge #2403), and the
 * caretaker is parked in the design, so nobody is either for now.
 */
export interface PersonaFacts {
  warden?: boolean
  driver?: boolean
  librarian?: boolean
}

/** The roles the user holds at the school: the union the server checks, primary role included. */
export function rolesAt(user: Pick<UserIdentity, 'assignments' | 'schoolRoles'>, schoolId: string): SchoolRole[] {
  const held = new Set<SchoolRole>(user.schoolRoles?.[schoolId] ?? [])
  const primary = user.assignments[schoolId]
  if (primary) held.add(primary)
  return [...held]
}

/**
 * Who the user is at the school, in the design's order (leaders first). A
 * TenantAdmin is the school's admin wherever they look, and may also hold a
 * role there. No user or no school is nobody.
 */
export function personasAt(
  user: Pick<UserIdentity, 'globalRole' | 'assignments' | 'schoolRoles'> | null | undefined,
  schoolId: string | null | undefined,
  facts: PersonaFacts = {},
): Persona[] {
  if (!user || !schoolId) return []
  const held = new Set<Persona>()
  if (user.globalRole === 'TenantAdmin') held.add('admin')
  for (const role of rolesAt(user, schoolId)) held.add(ROLE_PERSONA[role])
  const isStaff = [...held].some((p) => STAFF_PERSONAS.includes(p))
  if (isStaff && facts.warden) held.add('warden')
  // Transport crew are staff with no school persona of their own: driving is the one they can hold.
  const crew = (rolesAt(user, schoolId) as string[]).includes('TransportCrew')
  if ((isStaff || crew) && facts.driver) held.add('driver')
  if (isStaff && facts.librarian) held.add('librarian')
  return PERSONAS.filter((p) => held.has(p))
}

export function isStaffPersona(p: Persona): boolean {
  return STAFF_PERSONAS.includes(p)
}
