import { useContactReach, useStudentFamily } from '@edforge/finance-services'
import type { ContactSnapshot } from '@edforge/types'

/** May this agreement's payer be called or written to? A family agreement waits for the brothers and sisters first. */
export function usePayerReach(schoolId: string, studentIds: readonly string[], familyId: string | undefined) {
  const family = useStudentFamily(schoolId, familyId ? (studentIds[0] ?? null) : null)
  const contact = useContactReach(schoolId, [...studentIds, ...(family.data?.siblings ?? []).map((s) => s.studentId)])
  return (payer: ContactSnapshot) => (!familyId || !!family.data) && contact.mayReach(payer)
}
