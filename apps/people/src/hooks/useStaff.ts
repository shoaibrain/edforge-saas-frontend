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
  StaffLifecyclePlanDto,
  StaffAccountResultDto,
  AssignRoleDto,
  UserRolesResponseDto,
  ChangeLoginEmailDto,
  LoginEmailChangeResultDto,
} from '@aibrains/shared-types'
import { readApiError } from '@edforge/api-client/errors'
import type { QueryClient } from '@tanstack/react-query'
import { staffService, type EmploymentStatusChangeResult, type EndEmploymentRequest } from '../services/staff.service'
import { peopleService } from '../services/people.service'
import { isLoginMovePending, rememberMovedLogin, withMovedLogin } from '../lib/moved-logins'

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
  scheduled: (id: string) =>
    [...staffKeys.all, 'scheduled-status', id] as const,
  credentials: (id: string) =>
    [...staffKeys.all, 'credentials', id] as const,
  trainings: (id: string) =>
    [...staffKeys.all, 'trainings', id] as const,
  leave: (id: string) =>
    [...staffKeys.all, 'leave', id] as const,
  roles: (userId: string) =>
    [...staffKeys.all, 'roles', userId] as const,
}

/**
 * After any change to a staff member: every staff read (lists, the People
 * roster, details, school leave), the People reads built on them (accounts,
 * audit) and user accounts. The roster drives the profile header, the
 * Overview and the Staff list, so a narrower refresh leaves them stale.
 */
export function invalidatePeople(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: staffKeys.all })
  void queryClient.invalidateQueries({ queryKey: ['people'] })
  void queryClient.invalidateQueries({ queryKey: ['users'] })
}

// ============================================================================
// QUERY HOOKS
// ============================================================================

/**
 * Get a single staff member by ID
 */
export function useStaffDetail(
  staffId: string | undefined,
  options?: Partial<UseQueryOptions<StaffResponseDto>>,
) {
  return useQuery({
    queryKey: staffKeys.detail(staffId!),
    queryFn: async () => withMovedLogin(await staffService.getStaff(staffId!)),
    enabled: !!staffId,
    staleTime: 30_000,
    // Until the read names the moved login itself (see moved-logins).
    refetchInterval: () => (staffId && isLoginMovePending(staffId) ? 5_000 : false),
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

/**
 * The sign-in roles of a staff member's login, one row per school
 */
export function useUserRoles(userId: string | undefined, enabled = true) {
  return useQuery<UserRolesResponseDto>({
    queryKey: staffKeys.roles(userId!),
    queryFn: () => peopleService.getUserRoles(userId!),
    enabled: enabled && !!userId,
    staleTime: 30_000,
    retry: retryNewLogin,
    retryDelay: 3_000,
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
    onSuccess: () => invalidatePeople(queryClient),
  })
}

/**
 * Create a staff member with linked user account (atomic)
 */
export function useCreateStaffWithUser() {
  const queryClient = useQueryClient()

  return useMutation<StaffWithUserResponseDto, Error, CreateStaffWithUserDto>({
    mutationFn: (data) => staffService.createStaffWithUser(data),
    onSuccess: () => invalidatePeople(queryClient),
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
    onSuccess: () => invalidatePeople(queryClient),
  })
}

/**
 * Archive a staff member; `terminate` ends a still-running employment today first.
 */
export function useArchiveStaff() {
  const queryClient = useQueryClient()

  return useMutation<void, Error, { staffId: string; terminate?: boolean; confirmOpenClasses?: boolean }>({
    mutationFn: ({ staffId, terminate, confirmOpenClasses }) => staffService.archiveStaff(staffId, { terminate, confirmOpenClasses }),
    onSettled: () => invalidatePeople(queryClient),
  })
}

/**
 * Give a staff member a login (link their account or create and invite one).
 */
export function useGiveLogin() {
  const queryClient = useQueryClient()

  return useMutation<StaffAccountResultDto, Error, string>({
    mutationFn: (staffId) => staffService.giveLogin(staffId),
    onSettled: () => invalidatePeople(queryClient),
  })
}

/**
 * Change the sign-in email of a login nobody has used yet. The login gets a
 * new user id: the staff record is rewritten with it at once, every read
 * keyed by the old id is dropped (it would only 404), and the People reads
 * refresh. Reads that still name the old id are corrected (moved-logins).
 */
export function useChangeLoginEmail(staffId: string) {
  const queryClient = useQueryClient()

  return useMutation<LoginEmailChangeResultDto, Error, { data: ChangeLoginEmailDto; idempotencyKey: string }>({
    mutationFn: ({ data, idempotencyKey }) => staffService.changeLoginEmail(staffId, data, { idempotencyKey }),
    onSuccess: (result) => applyLoginEmailChange(queryClient, staffId, result),
  })
}

export function applyLoginEmailChange(queryClient: QueryClient, staffId: string, result: LoginEmailChangeResultDto): void {
  rememberMovedLogin(staffId, result)
  queryClient.setQueryData<StaffResponseDto>(staffKeys.detail(staffId), (old) => (old ? withMovedLogin(old) : old))
  const former = result.previousUserId
  for (const queryKey of [['user', former], staffKeys.roles(former), ['users', 'detail', former]]) {
    queryClient.removeQueries({ queryKey })
  }
  invalidatePeople(queryClient)
}

/** A just-moved login's reads can 404 for a moment (eventually consistent): one retry after a pause. */
export function retryNewLogin(failureCount: number, error: unknown): boolean {
  return failureCount < 1 && readApiError(error).status === 404
}

/**
 * Send a login's invitation email again (Remind, the phone Staff list's pill).
 * The caller says what happened; the People reads refresh either way.
 */
export function useSendInvitation() {
  const queryClient = useQueryClient()

  return useMutation<{ sentAt?: string }, Error, string>({
    mutationFn: (userId) => staffService.sendInvitation(userId),
    onSettled: () => invalidatePeople(queryClient),
  })
}

/**
 * Add a sign-in role to the ones a login already holds at a school
 */
export function useAddSchoolRole() {
  const queryClient = useQueryClient()

  return useMutation<void, Error, { userId: string; data: AssignRoleDto }>({
    mutationFn: ({ userId, data }) => peopleService.assignRole(userId, data),
    onSuccess: () => invalidatePeople(queryClient),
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
    onSuccess: () => invalidatePeople(queryClient),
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
    onSuccess: () => invalidatePeople(queryClient),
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
    onSuccess: () => invalidatePeople(queryClient),
  })
}

/**
 * The pending future-dated employment status change (`GET
 * /staff/:id/employment-status`), null when none is pending. TenantAdmin
 * only, so the profile asks only for an admin.
 */
export function useScheduledEmploymentChange(staffId: string, enabled: boolean) {
  return useQuery({
    queryKey: staffKeys.scheduled(staffId),
    queryFn: () => staffService.getScheduledEmploymentChange(staffId),
    enabled: enabled && !!staffId,
    retry: false,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  })
}

/** Cancel the pending change (`DELETE /staff/:id/employment-status`). */
export function useCancelScheduledEmploymentChange() {
  const queryClient = useQueryClient()
  return useMutation<void, Error, { staffId: string }>({
    mutationFn: ({ staffId }) => staffService.cancelScheduledEmploymentChange(staffId),
    onSuccess: (_r, { staffId }) => {
      queryClient.setQueryData(staffKeys.scheduled(staffId), null)
      invalidatePeople(queryClient)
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
    { staffId: string; data: EndEmploymentRequest }
  >({
    mutationFn: ({ staffId, data }) =>
      staffService.updateEmploymentStatus(staffId, data),
    onSuccess: () => invalidatePeople(queryClient),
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
    onSuccess: () => invalidatePeople(queryClient),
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
    onSuccess: () => invalidatePeople(queryClient),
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
    onSuccess: () => invalidatePeople(queryClient),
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
    onSuccess: () => invalidatePeople(queryClient),
  })
}
