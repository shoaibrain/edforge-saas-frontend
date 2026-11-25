/** A student's enrollments across years and schools, and the account's schools a student can move to. */
import { useQuery } from '@tanstack/react-query'
import { retryTransient } from '@edforge/api-client/errors'
import { getStudentSchoolAssociations, listTenantSchools } from '../services/academics.service'

export function useTenantSchools(enabled = true) {
  return useQuery({
    queryKey: ['schools', 'tenant'],
    queryFn: listTenantSchools,
    enabled,
    staleTime: 5 * 60 * 1000,
    retry: retryTransient(2),
  })
}

export function useStudentSchoolAssociations(studentId: string, schoolId: string | null | undefined) {
  return useQuery({
    queryKey: ['students', 'detail', studentId, 'associations', schoolId],
    queryFn: () => getStudentSchoolAssociations(studentId, schoolId as string),
    enabled: !!studentId && !!schoolId,
    staleTime: 60 * 1000,
    retry: retryTransient(2),
  })
}
