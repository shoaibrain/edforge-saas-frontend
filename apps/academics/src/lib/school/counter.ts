import { usePermission, usePersonas } from '@edforge/abac'

/** Who takes a payment from a student's record: the admin and the accountant, while they may create billing. The principal takes it at the counter; the vice principal never. */
export function useTakesPaymentFromRecord(schoolId: string): boolean {
  const mayCreate = usePermission('create', 'billing', schoolId)
  const fromRecord = usePersonas(undefined, schoolId).some((p) => p === 'admin' || p === 'accountant')
  return mayCreate && fromRecord
}
