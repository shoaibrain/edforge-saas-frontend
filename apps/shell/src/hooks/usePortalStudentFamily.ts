/**
 * usePortalStudentFamily — the family group a child belongs to, as the parent sees it.
 *
 * In the Parent role the server lists only the siblings linked to the same guardian, and answers
 * `{ family: null, siblings: [] }` for a child in no family group.
 */

import { useQuery } from '@tanstack/react-query'
import type { StudentFamily } from '@edforge/types'
import { readApiError } from '@edforge/api-client'
import { apiGet } from '../lib/api'
import { usePortalRequest } from '../lib/portal-role'

export const portalFamilyKeys = {
  all: ['portal-family'] as const,
  detail: (schoolId: string, studentId: string) => [...portalFamilyKeys.all, schoolId, studentId] as const,
}

export function usePortalStudentFamily(studentId: string, schoolId: string) {
  const request = usePortalRequest()
  return useQuery({
    queryKey: portalFamilyKeys.detail(schoolId, studentId),
    queryFn: () => apiGet<StudentFamily>(`/academics/students/${studentId}/family`, { schoolId }, request),
    enabled: !!studentId && !!schoolId,
    staleTime: 10 * 60 * 1000,
    retry: (failureCount, error) => {
      const { status } = readApiError(error)
      return failureCount < 1 && (status === undefined || status >= 500)
    },
  })
}
