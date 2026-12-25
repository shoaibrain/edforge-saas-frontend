import { useQueries } from '@tanstack/react-query'
import { mayReachContact, type ContactSnapshot } from '@edforge/types'
import { getStudent } from '../services/academics.service'
import { useActiveSchoolId } from '../stores/app.store'
import { studentKeys } from './useStudents'

/**
 * `mayReachContact` against the guardian records of `studentIds`: the family
 * reads carry no restriction. Nothing may be reached until every record is in.
 */
export function useContactReach(studentIds: readonly string[]) {
  const schoolId = useActiveSchoolId() ?? ''
  const ids = [...new Set(studentIds)].sort()
  const reads = useQueries({
    queries: ids.map((studentId) => ({
      queryKey: [...studentKeys.detail(studentId), 'in', schoolId],
      queryFn: () => getStudent(studentId, schoolId),
      enabled: !!schoolId,
      staleTime: 5 * 60 * 1000,
    })),
  })
  const known = ids.length > 0 && reads.every((r) => !!r.data)
  const guardians = known ? reads.flatMap((r) => r.data!.guardians ?? []) : undefined
  return { mayReach: (contact: ContactSnapshot) => mayReachContact(contact, guardians) }
}
