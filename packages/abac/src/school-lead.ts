/**
 * The school's leaders: a TenantAdmin, or someone holding Principal or
 * VicePrincipal at the school. The server keeps some school-wide reads to them
 * (the staff summary refuses anyone else with 403 STAFF_SUMMARY_RESTRICTED).
 */

import { useContext } from 'react'
import { ABACContext } from './hooks'
import type { UserIdentity } from '@edforge/types'

export function isSchoolLead(user: UserIdentity | null | undefined, schoolId: string | null | undefined): boolean {
  if (!user) return false
  if (user.globalRole === 'TenantAdmin') return true
  if (!schoolId) return false
  const roles = [...(user.schoolRoles?.[schoolId] ?? []), user.assignments?.[schoolId]]
  return roles.includes('Principal') || roles.includes('VicePrincipal')
}

export function useIsSchoolLead(schoolId?: string | null): boolean {
  const ctx = useContext(ABACContext)
  return isSchoolLead(ctx?.user, schoolId ?? ctx?.activeSchoolId)
}
