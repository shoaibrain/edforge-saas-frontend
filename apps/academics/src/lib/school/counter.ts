import { usePersonas } from '@edforge/abac'

/** Who takes a payment from a student's record: the admin and the accountant. The principal takes it at the counter; the vice principal never. */
export function useTakesPaymentFromRecord(schoolId: string): boolean {
  return usePersonas(undefined, schoolId).some((p) => p === 'admin' || p === 'accountant')
}
