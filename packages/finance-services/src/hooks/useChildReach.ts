import type { ContactSnapshot } from '@edforge/types'
import { useContactReach } from './useContactReach'
import { useStudentFamily } from './usePayments'

export type ChildReach = 'allowed' | 'restricted' | 'unchecked' | 'unknown'

/**
 * May this child's contact be offered a call? A "no contact" mark on a
 * brother's or sister's record counts. `unknown` while the records are read,
 * `unchecked` when one of them can't be; nothing is offered in either case.
 */
export function useChildReach(schoolId: string, studentId: string) {
  const family = useStudentFamily(schoolId, studentId)
  const ids = family.data ? [studentId, ...(family.data.siblings ?? []).map((s) => s.studentId)] : []
  const { known, failed, mayReach } = useContactReach(schoolId, ids)
  return (contact: ContactSnapshot): ChildReach => {
    if (!known) return failed || family.isError ? 'unchecked' : 'unknown'
    return mayReach(contact) ? 'allowed' : 'restricted'
  }
}
