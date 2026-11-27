/**
 * Staff React Query Hooks
 *
 * Query and mutation hooks for staff management,
 * built on top of staffService.
 */

import {
  useQuery,
  useMutation,
  useQueryClient,
  type UseQueryOptions,
} from '@tanstack/react-query'
import { useIsSchoolLead } from '@edforge/abac'
import type {
  StaffResponseDto,
  StaffFilterDto,
  CreateStaffDto,
  CreateStaffWithUserDto,
  UpdateStaffDto,
  StaffWithUserResponseDto,
  AssignStaffToSchoolDto,
  UpdateStaffAssignmentDto,
  StaffAssignmentResponseDto,
  UpdateEmploymentStatusDto,
  EmploymentHistoryResponseDto,
  CreateCredentialDto,
  UpdateCredentialDto,
  CredentialResponseDto,
  CreateStaffTrainingDto,
  UpdateStaffTrainingDto,
  StaffTrainingResponseDto,
  CreateLeaveRequestDto,
  LeaveRequestResponseDto,
  ApproveLeaveDto,
  RejectLeaveDto,
  CancelLeaveDto,
  StaffSummaryDto,
  StaffLifecyclePlanDto,
  StaffAccountResultDto,
} from '@aibrains/shared-types'
import { isCode } from '@edforge/api-client/errors'
import { staffService, type EmploymentStatusChangeResult } from '../services/staff.service'
import { usePaginatedQuery, type PaginatedResponse } from './usePaginatedQuery'

// ============================================================================
// QUERY KEY FACTORY
// ============================================================================

export const staffKeys = {
  all: ['staff'] as const,
  lists: () => [...staffKeys.all, 'list'] as const,
  list: (filters?: Partial<StaffFilterDto>) =>
    [...staffKeys.lists(), { ...filters }] as const,
  summaries: () => [...staffKeys.all, 'summary'] as const,
  summary: (schoolId: string) => [...staffKeys.summaries(), schoolId] as const,
  details: () => [...staffKeys.all, 'detail'] as const,
  detail: (id: string) => [...staffKeys.details(), id] as const,
  assignments: (id: string) =>
    [...staffKeys.all, 'assignments', id] as const,
  history: (id: string) =>
    [...staffKeys.all, 'history', id] as const,
  credentials: (id: string) =>
    [...staffKeys.all, 'credentials', id] as const,
  trainings: (id: string) =>
    [...staffKeys.all, 'trainings', id] as const,
  leave: (id: string) =>
    [...staffKeys.all, 'leave', id] as const,
}

// ============================================================================
// QUERY HOOKS
// ============================================================================

/**
 * Paginated staff list with cursor-based pagination
 */
export function useStaffList(filters?: Partial<Omit<StaffFilterDto, 'limit' | 'cursor'>>) {
  return usePaginatedQuery<StaffResponseDto>({
    queryKey: [...staffKeys.list(filters)],
    queryFn: async ({ limit, cursor }) => {
      const response = await staffService.listStaff({
        ...filters,
        limit,
        cursor,
      })
      return {
        items: response.items,
        lastEvaluatedKey: response.lastEvaluatedKey,
        hasMore: response.hasMore,
        partial: response.partial,
      } as PaginatedResponse<StaffResponseDto>
    },
    limit: 20,
  })
}

/**
 * The school's directory counts (`GET /staff/summary`), over the same people
 * as the school's staff list. TenantAdmin and the school's leaders only: anyone
 * else is not sent, and `restricted` says the counts are not theirs to see.
 */
export function useStaffSummary(schoolId: string | null | undefined) {
  const canRead = useIsSchoolLead(schoolId)
  const query = useQuery<StaffSummaryDto, Error>({
    queryKey: staffKeys.summary(schoolId ?? ''),
    queryFn: () => staffService.getStaffSummary(schoolId!),
    enabled: !!schoolId && canRead,
    staleTime: 30_000,
    retry: (failures, error) => !isCode(error, 'STAFF_SUMMARY_RESTRICTED') && failures < 2,
  })
  return { ...query, restricted: !canRead || isCode(query.error, 'STAFF_SUMMARY_RESTRICTED') }
}

/**
 * Get a single staff member by ID
 */
export function useStaffDetail(
  staffId: string | undefined,
  options?: Partial<UseQueryOptions<StaffResponseDto>>,
) {
  return useQuery({
    queryKey: staffKeys.detail(staffId!),
    queryFn: () => staffService.getStaff(staffId!),
    enabled: !!staffId,
    staleTime: 30_000,
    ...options,
  })
}

/**
 * Get staff school assignments
 */
export function useStaffAssignments(staffId: string | undefined) {
  return useQuery({
    queryKey: staffKeys.assignments(staffId!),
    queryFn: () => staffService.getStaffAssignments(staffId!),
    enabled: !!staffId,
    staleTime: 30_000,
  })
}

/**
 * Get staff employment history
 */
export function useStaffEmploymentHistory(staffId: string | undefined) {
  return useQuery<EmploymentHistoryResponseDto[]>({
    queryKey: staffKeys.history(staffId!),
    queryFn: () => staffService.getEmploymentHistory(staffId!),
    enabled: !!staffId,
    staleTime: 60_000,
  })
}

// ============================================================================
// MUTATION HOOKS
// ============================================================================

/**
 * Create a staff member (without user account)
 */
export function useCreateStaff() {
  const queryClient = useQueryClient()

  return useMutation<StaffResponseDto, Error, CreateStaffDto>({
    mutationFn: (data) => staffService.createStaff(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: staffKeys.lists() })
      queryClient.invalidateQueries({ queryKey: staffKeys.summaries() })
    },
  })
}

/**
 * Create a staff member with linked user account (atomic)
 */
export function useCreateStaffWithUser() {
  const queryClient = useQueryClient()

  return useMutation<StaffWithUserResponseDto, Error, CreateStaffWithUserDto>({
    mutationFn: (data) => staffService.createStaffWithUser(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: staffKeys.lists() })
      queryClient.invalidateQueries({ queryKey: staffKeys.summaries() })
      queryClient.invalidateQueries({ queryKey: ['users'] })
    },
  })
}

/**
 * Update a staff member
 */
export function useUpdateStaff() {
  const queryClient = useQueryClient()

  return useMutation<
    StaffResponseDto,
    Error,
    { staffId: string; data: UpdateStaffDto }
  >({
    mutationFn: ({ staffId, data }) => staffService.updateStaff(staffId, data),
    onSuccess: (_, { staffId }) => {
      queryClient.invalidateQueries({ queryKey: staffKeys.detail(staffId) })
      queryClient.invalidateQueries({ queryKey: staffKeys.lists() })
      queryClient.invalidateQueries({ queryKey: staffKeys.summaries() })
    },
  })
}

/**
 * Archive a staff member; `terminate` ends a still-running employment today first.
 */
export function useArchiveStaff() {
  const queryClient = useQueryClient()

  return useMutation<void, Error, { staffId: string; terminate?: boolean }>({
    mutationFn: ({ staffId, terminate }) => staffService.archiveStaff(staffId, { terminate }),
    onSettled: (_, __, { staffId }) => {
      queryClient.invalidateQueries({ queryKey: staffKeys.lists() })
      queryClient.invalidateQueries({ queryKey: staffKeys.summaries() })
      queryClient.invalidateQueries({ queryKey: staffKeys.detail(staffId) })
    },
  })
}

/**
 * Give a staff member a login (link their account or create and invite one).
 */
export function useGiveLogin() {
  const queryClient = useQueryClient()

  return useMutation<StaffAccountResultDto, Error, string>({
    mutationFn: (staffId) => staffService.giveLogin(staffId),
    onSettled: (_, __, staffId) => {
      queryClient.invalidateQueries({ queryKey: staffKeys.detail(staffId) })
      queryClient.invalidateQueries({ queryKey: staffKeys.lists() })
      queryClient.invalidateQueries({ queryKey: staffKeys.summaries() })
      queryClient.invalidateQueries({ queryKey: ['users'] })
    },
  })
}

/**
 * Create a staff school assignment
 */
export function useCreateAssignment() {
  const queryClient = useQueryClient()

  return useMutation<
    StaffAssignmentResponseDto,
    Error,
    { staffId: string; data: AssignStaffToSchoolDto }
  >({
    mutationFn: ({ staffId, data }) =>
      staffService.createAssignment(staffId, data),
    onSuccess: (_, { staffId }) => {
      queryClient.invalidateQueries({ queryKey: staffKeys.assignments(staffId) })
      queryClient.invalidateQueries({ queryKey: staffKeys.detail(staffId) })
    },
  })
}

/**
 * Update a staff school assignment
 */
export function useUpdateAssignment() {
  const queryClient = useQueryClient()

  return useMutation<
    StaffAssignmentResponseDto,
    Error,
    { staffId: string; assignmentId: string; data: UpdateStaffAssignmentDto }
  >({
    mutationFn: ({ staffId, assignmentId, data }) =>
      staffService.updateAssignment(staffId, assignmentId, data),
    onSuccess: (_, { staffId }) => {
      queryClient.invalidateQueries({ queryKey: staffKeys.assignments(staffId) })
      queryClient.invalidateQueries({ queryKey: staffKeys.detail(staffId) })
    },
  })
}

/**
 * Remove a staff school assignment
 */
export function useRemoveAssignment() {
  const queryClient = useQueryClient()

  return useMutation<void, Error, { staffId: string; assignmentId: string }>({
    mutationFn: ({ staffId, assignmentId }) =>
      staffService.removeAssignment(staffId, assignmentId),
    onSuccess: (_, { staffId }) => {
      queryClient.invalidateQueries({ queryKey: staffKeys.assignments(staffId) })
      queryClient.invalidateQueries({ queryKey: staffKeys.detail(staffId) })
    },
  })
}

/**
 * What an employment status change would do, read when `request` is set (a
 * dry run; nothing is written, nothing is cached).
 */
export function useEmploymentStatusPlan(staffId: string, request: UpdateEmploymentStatusDto | null) {
  return useQuery<StaffLifecyclePlanDto, Error>({
    queryKey: [...staffKeys.all, 'plan', staffId, request],
    queryFn: () => staffService.previewEmploymentStatus(staffId, request!),
    enabled: !!request,
    retry: false,
    staleTime: 0,
    gcTime: 0,
  })
}

/**
 * The same dry run, asked for on demand.
 */
export function usePreviewEmploymentStatus() {
  return useMutation<StaffLifecyclePlanDto, Error, { staffId: string; data: UpdateEmploymentStatusDto }>({
    mutationFn: ({ staffId, data }) => staffService.previewEmploymentStatus(staffId, data),
  })
}

/**
 * Update staff employment status
 */
export function useUpdateEmploymentStatus() {
  const queryClient = useQueryClient()

  return useMutation<
    EmploymentStatusChangeResult,
    Error,
    { staffId: string; data: UpdateEmploymentStatusDto }
  >({
    mutationFn: ({ staffId, data }) =>
      staffService.updateEmploymentStatus(staffId, data),
    onSuccess: (_, { staffId }) => {
      queryClient.invalidateQueries({ queryKey: staffKeys.detail(staffId) })
      queryClient.invalidateQueries({ queryKey: staffKeys.history(staffId) })
      queryClient.invalidateQueries({ queryKey: staffKeys.lists() })
      queryClient.invalidateQueries({ queryKey: staffKeys.summaries() })
    },
  })
}

// ============================================================================
// CREDENTIAL HOOKS
// ============================================================================

/**
 * Get staff credentials
 */
export function useStaffCredentials(staffId: string | undefined) {
  return useQuery<CredentialResponseDto[]>({
    queryKey: staffKeys.credentials(staffId!),
    queryFn: () => staffService.getStaffCredentials(staffId!),
    enabled: !!staffId,
    staleTime: 30_000,
  })
}

/**
 * Create a credential
 */
export function useCreateCredential() {
  const queryClient = useQueryClient()

  return useMutation<
    CredentialResponseDto,
    Error,
    { staffId: string; data: CreateCredentialDto }
  >({
    mutationFn: ({ staffId, data }) =>
      staffService.addCredential(staffId, data),
    onSuccess: (_, { staffId }) => {
      queryClient.invalidateQueries({ queryKey: staffKeys.credentials(staffId) })
      queryClient.invalidateQueries({ queryKey: staffKeys.detail(staffId) })
    },
  })
}

/**
 * Update a credential
 */
export function useUpdateCredential() {
  const queryClient = useQueryClient()

  return useMutation<
    CredentialResponseDto,
    Error,
    { staffId: string; credentialId: string; data: UpdateCredentialDto }
  >({
    mutationFn: ({ staffId, credentialId, data }) =>
      staffService.updateCredential(staffId, credentialId, data),
    onSuccess: (_, { staffId }) => {
      queryClient.invalidateQueries({ queryKey: staffKeys.credentials(staffId) })
    },
  })
}

/**
 * Delete a credential
 */
export function useDeleteCredential() {
  const queryClient = useQueryClient()

  return useMutation<void, Error, { staffId: string; credentialId: string }>({
    mutationFn: ({ staffId, credentialId }) =>
      staffService.deleteCredential(staffId, credentialId),
    onSuccess: (_, { staffId }) => {
      queryClient.invalidateQueries({ queryKey: staffKeys.credentials(staffId) })
      queryClient.invalidateQueries({ queryKey: staffKeys.detail(staffId) })
    },
  })
}

// ============================================================================
// STAFF TRAINING HOOKS (Sprint B)
// ============================================================================

/**
 * Get staff trainings.
 */
export function useStaffTrainings(staffId: string | undefined) {
  return useQuery<StaffTrainingResponseDto[]>({
    queryKey: staffKeys.trainings(staffId!),
    queryFn: () => staffService.getStaffTrainings(staffId!),
    enabled: !!staffId,
    staleTime: 30_000,
  })
}

/**
 * Create a training record.
 */
export function useCreateStaffTraining() {
  const queryClient = useQueryClient()

  return useMutation<
    StaffTrainingResponseDto,
    Error,
    { staffId: string; data: CreateStaffTrainingDto }
  >({
    mutationFn: ({ staffId, data }) =>
      staffService.addStaffTraining(staffId, data),
    onSuccess: (_, { staffId }) => {
      queryClient.invalidateQueries({ queryKey: staffKeys.trainings(staffId) })
      queryClient.invalidateQueries({ queryKey: staffKeys.detail(staffId) })
    },
  })
}

/**
 * Update a training record.
 */
export function useUpdateStaffTraining() {
  const queryClient = useQueryClient()

  return useMutation<
    StaffTrainingResponseDto,
    Error,
    { staffId: string; trainingId: string; data: UpdateStaffTrainingDto }
  >({
    mutationFn: ({ staffId, trainingId, data }) =>
      staffService.updateStaffTraining(staffId, trainingId, data),
    onSuccess: (_, { staffId }) => {
      queryClient.invalidateQueries({ queryKey: staffKeys.trainings(staffId) })
    },
  })
}

/**
 * Delete a training record.
 */
export function useDeleteStaffTraining() {
  const queryClient = useQueryClient()

  return useMutation<void, Error, { staffId: string; trainingId: string }>({
    mutationFn: ({ staffId, trainingId }) =>
      staffService.deleteStaffTraining(staffId, trainingId),
    onSuccess: (_, { staffId }) => {
      queryClient.invalidateQueries({ queryKey: staffKeys.trainings(staffId) })
      queryClient.invalidateQueries({ queryKey: staffKeys.detail(staffId) })
    },
  })
}

// ============================================================================
// LEAVE HOOKS
// ============================================================================

/**
 * Get staff leave requests
 */
export function useStaffLeaveRequests(staffId: string | undefined) {
  return useQuery<LeaveRequestResponseDto[]>({
    queryKey: staffKeys.leave(staffId!),
    queryFn: () => staffService.getLeaveRequests(staffId!),
    enabled: !!staffId,
    staleTime: 30_000,
  })
}

/**
 * Create a leave request
 */
export function useCreateLeaveRequest() {
  const queryClient = useQueryClient()

  return useMutation<
    LeaveRequestResponseDto,
    Error,
    { staffId: string; data: CreateLeaveRequestDto }
  >({
    mutationFn: ({ staffId, data }) =>
      staffService.createLeaveRequest(staffId, data),
    onSuccess: (_, { staffId }) => {
      queryClient.invalidateQueries({ queryKey: staffKeys.leave(staffId) })
      queryClient.invalidateQueries({ queryKey: [...staffKeys.all, 'school-leave'] })
    },
  })
}

/**
 * Approve a leave request
 */
export function useApproveLeave() {
  const queryClient = useQueryClient()

  return useMutation<
    LeaveRequestResponseDto,
    Error,
    { staffId: string; leaveId: string; data: ApproveLeaveDto }
  >({
    mutationFn: ({ staffId, leaveId, data }) =>
      staffService.approveLeaveRequest(staffId, leaveId, data),
    onSuccess: (_, { staffId }) => {
      queryClient.invalidateQueries({ queryKey: staffKeys.leave(staffId) })
      queryClient.invalidateQueries({ queryKey: [...staffKeys.all, 'school-leave'] })
    },
  })
}

/**
 * Reject a leave request
 */
export function useRejectLeave() {
  const queryClient = useQueryClient()

  return useMutation<
    LeaveRequestResponseDto,
    Error,
    { staffId: string; leaveId: string; data: RejectLeaveDto }
  >({
    mutationFn: ({ staffId, leaveId, data }) =>
      staffService.rejectLeaveRequest(staffId, leaveId, data),
    onSuccess: (_, { staffId }) => {
      queryClient.invalidateQueries({ queryKey: staffKeys.leave(staffId) })
      queryClient.invalidateQueries({ queryKey: [...staffKeys.all, 'school-leave'] })
    },
  })
}

/**
 * Cancel a leave request
 */
export function useCancelLeave() {
  const queryClient = useQueryClient()

  return useMutation<
    LeaveRequestResponseDto,
    Error,
    { staffId: string; leaveId: string; data: CancelLeaveDto }
  >({
    mutationFn: ({ staffId, leaveId, data }) =>
      staffService.cancelLeaveRequest(staffId, leaveId, data),
    onSuccess: (_, { staffId }) => {
      queryClient.invalidateQueries({ queryKey: staffKeys.leave(staffId) })
      queryClient.invalidateQueries({ queryKey: [...staffKeys.all, 'school-leave'] })
    },
  })
}
