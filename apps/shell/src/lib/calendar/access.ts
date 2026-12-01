/**
 * Who reaches `/calendar` (#717 CA-01). Kept apart from the calendar's views and
 * reads, since the route gate and the account sheet load with the shell.
 */
import type { UserIdentity } from '@edforge/types'
import { isPortalRole, rolesAt } from '../shell-people'

/** A person who holds only a parent or student role at the school (and is not an organization admin). */
export function isPortalOnly(user: UserIdentity | null, schoolId: string | null): boolean {
  if (!user || user.globalRole === 'TenantAdmin' || !schoolId) return false
  const roles = rolesAt(user, schoolId)
  return roles.length > 0 && roles.every(isPortalRole)
}

/** Where a parent or student who opens `/calendar` goes instead: their portal's calendar. Null for staff. */
export function portalCalendarPath(user: UserIdentity | null, schoolId: string | null): string | null {
  if (!user || !schoolId || !isPortalOnly(user, schoolId)) return null
  return rolesAt(user, schoolId).includes('Parent') ? '/parent-portal/attendance' : '/student-portal/attendance'
}

/** Whether the person can open this school's calendar: an organization admin any school, others where they work. */
export function canOpenSchool(user: UserIdentity | null, schoolId: string): boolean {
  if (!user) return false
  if (user.globalRole === 'TenantAdmin') return true
  return rolesAt(user, schoolId).some((role) => !isPortalRole(role))
}
