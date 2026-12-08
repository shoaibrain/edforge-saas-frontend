/**
 * Today is built from the jobs a person does at the active school (Round 4
 * C-01), not from one persona. A principal who also teaches gets both the
 * school's picture and their own classes; an accountant gets the money.
 *
 * Pure, so the matrix is unit-tested. Navigation (dock, rail, sidebar) keeps
 * its persona (lib/phone-persona); only Today reads jobs.
 */
import { isSchoolLead } from '@edforge/abac'
import type { SchoolRole, UserIdentity } from '@edforge/types'

export type TodayJob = 'lead' | 'teach' | 'money' | 'staff'

/** The order Today shows its sections in. */
export const JOB_ORDER: readonly TodayJob[] = ['lead', 'teach', 'money', 'staff']

type JobUser = Pick<UserIdentity, 'globalRole' | 'assignments' | 'schoolRoles'>

/** Every role the user holds at the school: the full list when the server sent it, else the primary role. */
export function rolesAt(user: JobUser | null | undefined, schoolId: string | null | undefined): SchoolRole[] {
  if (!user || !schoolId) return []
  const primary = user.assignments?.[schoolId]
  return [...new Set([...(user.schoolRoles?.[schoolId] ?? []), ...(primary ? [primary] : [])])]
}

/** Whether Today should ask which classrooms the user teaches: only someone who holds Teacher at the school. */
export function mayTeach(user: JobUser | null | undefined, schoolId: string | null | undefined): boolean {
  return rolesAt(user, schoolId).includes('Teacher')
}

export interface JobChecks {
  /** The ABAC check at the active school. */
  can: (action: 'view' | 'edit' | 'approve', resource: 'billing' | 'staff') => boolean
  /** True when the user teaches at least one classroom; false or 'unknown' leaves the teach job out. */
  teaches: boolean | 'unknown'
}

/** The user's jobs at the active school, in Today's order. Students, parents and no school have none. */
export function todayJobs(user: JobUser | null | undefined, schoolId: string | null | undefined, { can, teaches }: JobChecks): TodayJob[] {
  if (!user || !schoolId) return []
  const roles = rolesAt(user, schoolId)
  const staffMember = user.globalRole === 'TenantAdmin' || roles.some((r) => r !== 'Student' && r !== 'Parent')
  if (!staffMember) return []
  const jobs = new Set<TodayJob>()
  if (isSchoolLead(user as UserIdentity, schoolId)) jobs.add('lead')
  if (teaches === true) jobs.add('teach')
  if (can('view', 'billing')) jobs.add('money')
  if (can('edit', 'staff') || can('approve', 'staff')) jobs.add('staff')
  return JOB_ORDER.filter((j) => jobs.has(j))
}
