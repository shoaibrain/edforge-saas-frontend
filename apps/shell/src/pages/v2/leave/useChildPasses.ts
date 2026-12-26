/**
 * A guardian's side of a child's residence passes (acadResidentialFamily). The
 * server lets only a guardian without a contact restriction agree or decline,
 * and holds the school's approval until one of them agrees.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiGet, apiPost } from '@edforge/api-client'
import type { FamilyResidentialPass, StudentRoom } from '@edforge/api-client/hooks'
import { retryUnlessRoleRefused, roleRequest } from '../../../lib/portal-role'

const path = (schoolId: string, studentId: string) => `/academics/schools/${schoolId}/residential/students/${studentId}`
const key = (schoolId: string, studentId: string) => ['child-passes', schoolId, studentId]

export function useChildPasses(schoolId: string, studentId: string, enabled = true) {
  return useQuery({
    queryKey: key(schoolId, studentId),
    queryFn: () => apiGet<StudentRoom>(`${path(schoolId, studentId)}/room`, undefined, roleRequest('Parent')),
    enabled: enabled && !!schoolId && !!studentId,
    retry: retryUnlessRoleRefused,
  })
}

/** Closes a request nobody answered, so the student can ask again. */
export function useCloseChildPass(schoolId: string, studentId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (leaveId: string) => apiPost<FamilyResidentialPass>(`${path(schoolId, studentId)}/leave-requests/${leaveId}/withdraw`, {}, roleRequest('Parent')),
    onSettled: () => client.invalidateQueries({ queryKey: key(schoolId, studentId) }),
  })
}

export function useAnswerChildPass(schoolId: string, studentId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ leaveId, decision }: { leaveId: string; decision: 'agree' | 'decline' }) =>
      apiPost<FamilyResidentialPass>(`${path(schoolId, studentId)}/leave-requests/${leaveId}/agreement`, { decision }, roleRequest('Parent')),
    // A refusal also means the list is out of date: the pass was decided or taken back.
    onSettled: () => client.invalidateQueries({ queryKey: key(schoolId, studentId) }),
  })
}
