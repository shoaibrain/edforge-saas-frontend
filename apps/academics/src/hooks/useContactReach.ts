import { useQueries } from '@tanstack/react-query'
import { isRestrictedContact, mayReachContact, type ContactSnapshot } from '@edforge/types'
import { getStudent } from '../services/academics.service'
import { studentKeys } from './useStudents'

/**
 * `mayReachContact` against the guardian records of `studentIds`: the family
 * reads carry no restriction. Nothing may be reached until every record is in.
 */
export function useContactReach(studentIds: readonly string[], schoolId?: string) {
  const ids = [...new Set(studentIds)].sort()
  const reads = useQueries({
    queries: ids.map((studentId) => ({
      // The server refuses a read that names no school to everyone but the tenant admin.
      queryKey: schoolId ? studentKeys.atSchool(studentId, schoolId) : studentKeys.detail(studentId),
      queryFn: () => getStudent(studentId, schoolId),
      staleTime: 5 * 60 * 1000,
    })),
  })
  const known = ids.length > 0 && reads.every((r) => !!r.data)
  const guardians = known ? reads.flatMap((r) => r.data!.guardians ?? []) : undefined
  const readable = reads.flatMap((r) => r.data?.guardians ?? [])
  return {
    mayReach: (contact: ContactSnapshot) => mayReachContact(contact, guardians),
    /** A record not read yet and not refused either: one failure counts as an answer, so retries are not waited for. */
    reading: reads.some((r) => !r.data && !r.isError && !r.failureCount),
    /** Marked on any record that could be read. */
    isRestricted: (contact: ContactSnapshot) => isRestrictedContact(contact, readable),
  }
}
