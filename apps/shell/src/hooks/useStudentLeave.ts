/**
 * Student leave reads and writes (acadStudentLeave). The family's list acts
 * in the Parent role; a write invalidates every leave read, so the queue and
 * the family's page agree after any decision.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CreateStudentLeaveDto, UpdateStudentLeaveDto } from '@aibrains/shared-types'
import type { RoleContext } from '@edforge/api-client'
import { askStudentLeave, decideStudentLeave, listStudentLeave, studentLeaveKeys, type StudentLeave } from '@edforge/api-client/school-life'

export function useStudentLeaveList(schoolId: string | null | undefined, studentId: string | null | undefined, roleContext?: RoleContext, enabled = true) {
  return useQuery({
    queryKey: [...studentLeaveKeys.forStudent(schoolId ?? '', studentId ?? ''), roleContext ?? null],
    queryFn: async () => (await listStudentLeave(schoolId!, studentId!, roleContext)).items,
    enabled: enabled && !!schoolId && !!studentId,
    staleTime: 30_000,
  })
}

export function useAskStudentLeave(schoolId: string, studentId: string, roleContext?: RoleContext) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: CreateStudentLeaveDto) => askStudentLeave(schoolId, studentId, body, roleContext),
    onSettled: () => queryClient.invalidateQueries({ queryKey: studentLeaveKeys.all }),
  })
}

export function useChangeStudentLeave(schoolId: string, roleContext?: RoleContext) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ leave, body }: { leave: StudentLeave; body: UpdateStudentLeaveDto }) =>
      decideStudentLeave(schoolId, leave.studentId, leave.leaveId, body, roleContext),
    onSettled: () => queryClient.invalidateQueries({ queryKey: studentLeaveKeys.all }),
  })
}
