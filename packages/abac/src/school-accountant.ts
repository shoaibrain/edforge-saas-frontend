/**
 * The phone's accountant (#756 §4.2): someone whose role at the school is
 * Accountant and who is not a TenantAdmin. The same rule as the shell's
 * `phonePersona(...) === 'accountant'`, readable from a remote, which has no
 * auth store of its own, to lay out a screen the accountant's dock treats
 * differently (Invoices is pushed from Today for them, a place for a leader).
 */

import { useContext } from 'react'
import { ABACContext } from './hooks'
import type { UserIdentity } from '@edforge/types'

export function isSchoolAccountant(
  user: Pick<UserIdentity, 'globalRole' | 'assignments'> | null | undefined,
  schoolId: string | null | undefined,
): boolean {
  if (!user || user.globalRole === 'TenantAdmin' || !schoolId) return false
  return user.assignments?.[schoolId] === 'Accountant'
}

export function useIsSchoolAccountant(schoolId?: string | null): boolean {
  const ctx = useContext(ABACContext)
  return isSchoolAccountant(ctx?.user, schoolId ?? ctx?.activeSchoolId)
}
