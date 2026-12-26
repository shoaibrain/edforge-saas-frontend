/**
 * A student's own room and passes (edforge PR 2646, switch
 * acadResidentialFamily). The server answers for the student and their
 * guardians only.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiGet, apiPost } from '@edforge/api-client'
import type { FamilyPassRequest, FamilyResidentialPass, StudentRoom } from '@edforge/api-client/hooks'
import { retryUnlessRoleRefused, roleRequest } from '../../../lib/portal-role'

const path = (schoolId: string, studentId: string) => `/academics/schools/${schoolId}/residential/students/${studentId}`
const key = (schoolId: string, studentId: string) => ['my-room', schoolId, studentId]

export function useMyRoom(schoolId: string, studentId: string | null) {
  return useQuery({
    queryKey: key(schoolId, studentId ?? ''),
    queryFn: () => apiGet<StudentRoom>(`${path(schoolId, studentId!)}/room`, undefined, roleRequest('Student')),
    enabled: !!schoolId && !!studentId,
    retry: retryUnlessRoleRefused,
  })
}

export function useAskForPass(schoolId: string, studentId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (request: FamilyPassRequest) => apiPost<FamilyResidentialPass>(`${path(schoolId, studentId)}/leave-requests`, request, roleRequest('Student')),
    onSuccess: () => client.invalidateQueries({ queryKey: key(schoolId, studentId) }),
  })
}
