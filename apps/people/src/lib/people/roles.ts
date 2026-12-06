/**
 * The sign-in roles a person holds at one school and where each comes from
 * (`GET /users/:id/roles`): the job on their staff record, or an admin who
 * added it. Another role is added to the ones already held
 * (`POST /users/:id/roles`); nothing is replaced.
 */
import type { RoleAssignmentResponseDto, RoleGrantSource } from '@aibrains/shared-types'
import { SIGN_IN_ROLES, type SignInRole } from './jobs'

export interface HeldRole {
  role: string
  /** Why it is held, the job first. Empty when the server doesn't say. */
  sources: RoleGrantSource[]
}

const SOURCE_ORDER: RoleGrantSource[] = ['staff', 'admin', 'guardian', 'student', 'legacy']

const rank = (role: string): number => {
  const i = (SIGN_IN_ROLES as readonly string[]).indexOf(role)
  return i < 0 ? SIGN_IN_ROLES.length : i
}

/** Every role of the school's row, most senior first, each with its sources. */
export function heldRoles(row: Pick<RoleAssignmentResponseDto, 'role' | 'roles' | 'grants'> | undefined): HeldRole[] {
  if (!row) return []
  const roles: string[] = row.roles?.length ? row.roles : [row.role]
  return [...new Set(roles)]
    .sort((a, b) => rank(a) - rank(b))
    .map((role) => ({ role, sources: SOURCE_ORDER.filter((s) => row.grants?.some((g) => g.role === role && g.source === s)) }))
}

/**
 * A person's roles at one school from `GET /users/:id/roles` (W2-E3 part 2,
 * S3-19): what they hold, most senior first, the role names, and the sign-in
 * roles they could still be given. One reading for the profile card and the
 * phone's sign-in screen.
 */
export function rolesAt(
  data: { schoolRoles?: ReadonlyArray<Pick<RoleAssignmentResponseDto, 'schoolId' | 'role' | 'roles' | 'grants'>> } | null | undefined,
  schoolId: string | null | undefined,
): { held: HeldRole[]; names: string[]; addable: SignInRole[] } {
  const held = heldRoles(schoolId ? data?.schoolRoles?.find((r) => r.schoolId === schoolId) : undefined)
  const names = held.map((h) => h.role)
  return { held, names, addable: addableRoles(names) }
}

/** The sign-in roles the person doesn't hold yet, for the Add role picker. */
export function addableRoles(held: readonly string[]): SignInRole[] {
  return SIGN_IN_ROLES.filter((r) => !held.includes(r))
}

/**
 * Separation of duties: the person who leads the school also keeps its
 * accounts. Shown so the school knows; nothing is blocked.
 */
export function leadsAndKeepsAccounts(roles: readonly string[]): boolean {
  return roles.includes('Principal') && roles.includes('Accountant')
}
