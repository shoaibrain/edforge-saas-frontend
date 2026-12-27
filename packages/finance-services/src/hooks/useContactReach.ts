import { useQueries } from '@tanstack/react-query'
import { mayReachContact, type ContactSnapshot, type GuardianReach } from '@edforge/types'
import { getStudent } from '../services/students.service'
import { studentKeys } from './usePayments'

/**
 * `mayReachContact` against the guardian records of `studentIds`, read one
 * student at a time: the family and agreement reads carry no restriction.
 * `known` is false until every record is in, and nothing may be reached then.
 */
export function useContactReach(schoolId: string, studentIds: readonly string[]) {
  const ids = [...new Set(studentIds)].sort()
  const reads = useQueries({
    queries: ids.map((studentId) => ({
      queryKey: studentKeys.one(schoolId, studentId),
      queryFn: () => getStudent(studentId, schoolId),
      enabled: !!schoolId,
      staleTime: 5 * 60 * 1000,
      retry: false,
    })),
  })
  const known = ids.length > 0 && reads.every((r) => !!r.data)
  const guardians = known ? reads.flatMap((r) => (r.data as { guardians?: GuardianReach[] }).guardians ?? []) : undefined
  const failed = !known && reads.some((r) => r.isError)
  return { known, failed, mayReach: (contact: ContactSnapshot) => mayReachContact(contact, guardians) }
}
