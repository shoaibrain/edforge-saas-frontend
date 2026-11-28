import { getRoleCategory, type SchoolRole, type UserIdentity } from '@edforge/types'

/** How the header names the signed-in person and the schools they reach. */

/** Every role the person holds at a school, the primary one first. */
export function rolesAt(user: UserIdentity, schoolId: string): SchoolRole[] {
  return user.schoolRoles?.[schoolId] ?? (user.assignments[schoolId] ? [user.assignments[schoolId]] : [])
}

export const isPortalRole = (role: SchoolRole) => {
  const category = getRoleCategory(role)
  return category === 'student' || category === 'parent'
}

/** Schools where the person works: any role that is not student or parent. */
export function workSchoolIds(user: UserIdentity): string[] {
  return Object.keys(user.assignments ?? {}).filter((id) => rolesAt(user, id).some((role) => !isPortalRole(role)))
}

export function monogramOf(name: string | undefined): string {
  if (!name) return ''
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('')
}

type Translate = (key: string, options?: Record<string, unknown>) => string

/** "Organization admin", or the role at the header's school: "Principal · Scoggins Middle School". */
export function roleLineOf(user: UserIdentity, activeSchoolId: string | null, schoolName: string | undefined, t: Translate): string {
  if (user.globalRole === 'TenantAdmin') return t('settings:usersAccess.globalRole.TenantAdmin')
  const role = activeSchoolId ? user.assignments[activeSchoolId] : undefined
  if (!role) return t('settings:usersAccess.globalRole.StandardUser')
  const roleLabel = t(`settings:usersAccess.schoolRole.${role}`)
  return schoolName ? t('userMenu.roleAt', { role: roleLabel, school: schoolName }) : roleLabel
}

