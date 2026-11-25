import type { SchoolRole, UserIdentity } from '@edforge/types'

/** The schools where the user holds the role, as their primary role or alongside it. */
export function schoolsWithRole(user: Pick<UserIdentity, 'assignments' | 'schoolRoles'> | null | undefined, role: SchoolRole): string[] {
  if (!user) return []
  const ids = new Set<string>()
  for (const [schoolId, primary] of Object.entries(user.assignments ?? {})) if (primary === role) ids.add(schoolId)
  for (const [schoolId, roles] of Object.entries(user.schoolRoles ?? {})) if (roles.includes(role)) ids.add(schoolId)
  return [...ids]
}
