/**
 * Concessions (write-off, charge adjustment, "price reduced" refund, cancelling
 * an overdue invoice, lowering a previous balance) need a Principal at the school or a TenantAdmin; the
 * server refuses anyone else with 403 APPROVER_REQUIRED. The UI offers them
 * on the same rule, so others see why instead of a refusal.
 */

import { useContext } from 'react'
import { ABACContext } from './hooks'
import type { UserIdentity } from '@edforge/types'

export function isConcessionApprover(user: UserIdentity | null | undefined, schoolId: string | null | undefined): boolean {
  if (!user) return false
  if (user.globalRole === 'TenantAdmin') return true
  if (!schoolId) return false
  const roles = [...(user.schoolRoles?.[schoolId] ?? []), user.assignments?.[schoolId]]
  return roles.includes('Principal')
}

export function useIsConcessionApprover(schoolId: string | null | undefined): boolean {
  const ctx = useContext(ABACContext)
  return isConcessionApprover(ctx?.user, schoolId ?? ctx?.activeSchoolId)
}

/**
 * Agreement activation and financial re-version are TenantAdmin only (AG-D6);
 * the server refuses anyone else with 403 AGREEMENT_ACTIVATION_TENANT_ADMIN_ONLY.
 */
export function useIsTenantAdmin(): boolean {
  const ctx = useContext(ABACContext)
  return ctx?.user?.globalRole === 'TenantAdmin'
}
