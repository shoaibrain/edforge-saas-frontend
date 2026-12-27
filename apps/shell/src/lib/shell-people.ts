import { getRoleCategory, type SchoolRole, type UserIdentity } from '@edforge/types'
import { initialsOf } from '@edforge/ui'
import { assignedAt } from '../config/place-assignments'

/** How the header names the signed-in person and the schools they reach. */

/** Every role the person holds at a school, the primary one first. */
export function rolesAt(user: UserIdentity, schoolId: string): SchoolRole[] {
  return user.schoolRoles?.[schoolId] ?? (user.assignments[schoolId] ? [user.assignments[schoolId]] : [])
}

/**
 * The server's role for a bus's crew (edforge #2403). It holds no staff rights, only the reads and
 * scans of its own bus, and the web's school roles don't list it yet.
 */
export const isTransportCrew = (user: UserIdentity | null | undefined, schoolId: string | null | undefined): boolean =>
  !!user && !!schoolId && (rolesAt(user, schoolId) as readonly string[]).includes('TransportCrew')

export const isPortalRole = (role: SchoolRole) => {
  const category = getRoleCategory(role)
  return category === 'student' || category === 'parent'
}

/** Schools where the person works: any role that is not student or parent. */
export function workSchoolIds(user: UserIdentity): string[] {
  return Object.keys(user.assignments ?? {}).filter((id) => rolesAt(user, id).some((role) => !isPortalRole(role)))
}

/**
 * Whether the person works at the school: an organization admin, or any role there that is not student or parent.
 * Only then may they read other people's records (search, lists); families and students read their own portal.
 */
export function worksAt(user: UserIdentity | null, schoolId: string | null): boolean {
  if (!user) return false
  if (user.globalRole === 'TenantAdmin') return true
  return !!schoolId && rolesAt(user, schoolId).some((role) => !isPortalRole(role))
}

/** A person's or school's initials (the shared `initialsOf`). */
export function monogramOf(name: string | undefined): string {
  return initialsOf(name)
}

type Translate = (key: string, options?: Record<string, unknown>) => string

/** "Organization admin", or the role at the header's school: "Principal · Scoggins Middle School". */
export function roleLineOf(user: UserIdentity, activeSchoolId: string | null, schoolName: string | undefined, t: Translate): string {
  if (user.globalRole === 'TenantAdmin') return t('settings:usersAccess.globalRole.TenantAdmin')
  const role = activeSchoolId ? user.assignments[activeSchoolId] : undefined
  if (!role) return t('settings:usersAccess.globalRole.StandardUser')
  // Someone on staff with an assignment is named by it, as the design names a residence head.
  const held = role === 'Staff' ? assignedAt(activeSchoolId)[0] : undefined
  // The design titles this role's holder "School nurse"; the access role stays "Nurse" where roles are given out.
  const roleLabel = t(held ? `userMenu.assigned.${held}` : role === 'Nurse' ? 'userMenu.schoolNurse' : `settings:usersAccess.schoolRole.${role}`)
  return schoolName ? t('userMenu.roleAt', { role: roleLabel, school: schoolName }) : roleLabel
}

