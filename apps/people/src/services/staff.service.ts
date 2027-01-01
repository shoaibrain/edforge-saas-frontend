/**
 * Staff Service
 *
 * Service for staff management with full CRUD, assignments,
 * employment history, credentials, and leave operations.
 * Uses types from @aibrains/shared-types (single source of truth).
 */

import { IDEMPOTENCY_HEADER } from '@edforge/api-client/idempotency'
import { apiGet, apiPost, apiPatch, apiDelete } from '../lib/api'
import type {
  ChangeLoginEmailDto,
  LoginEmailChangeResultDto,
  CreateStaffDto,
  CreateStaffWithUserDto,
  UpdateStaffDto,
  StaffResponseDto,
  StaffListResponseDto,
  StaffFilterDto,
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
  StaffLifecycleResultDto,
  StaffLifecyclePlanDto,
  StaffAccountResultDto,
  StaffSummaryDto,
  UserListResponseDto,
  UserResponseDto,
  StaffScheduledChangeDto,
  StaffScheduledChangeResponseDto,
} from '@aibrains/shared-types'

// Re-export types for convenience
export type {
  StaffResponseDto,
  StaffListResponseDto,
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
} from '@aibrains/shared-types'

// ============================================================================
// STAFF CRUD
// ============================================================================

/**
 * Create a new staff member
 * POST /staff
 */
async function createStaff(data: CreateStaffDto): Promise<StaffResponseDto> {
  return apiPost<StaffResponseDto>('/staff', data)
}

/**
 * Create staff member with linked user account (atomic)
 * POST /staff/with-user
 */
async function createStaffWithUser(
  data: CreateStaffWithUserDto,
): Promise<StaffWithUserResponseDto> {
  return apiPost<StaffWithUserResponseDto>('/staff/with-user', data)
}

/**
 * Get a staff member by ID
 * GET /staff/:staffId
 */
async function getStaff(staffId: string): Promise<StaffResponseDto> {
  return apiGet<StaffResponseDto>(`/staff/${staffId}`)
}

/**
 * Update a staff member
 * PATCH /staff/:staffId
 */
async function updateStaff(
  staffId: string,
  data: UpdateStaffDto,
): Promise<StaffResponseDto> {
  return apiPatch<StaffResponseDto>(`/staff/${staffId}`, data)
}

/**
 * Archive a staff member: nothing is removed, they leave the directory.
 * DELETE /staff/:staffId. Employment must have ended (409 STAFF_EMPLOYMENT_NOT_ENDED);
 * `terminate` ends it today first (`?terminate=true`).
 */
export async function archiveStaff(staffId: string, options: { terminate?: boolean; confirmOpenClasses?: boolean } = {}): Promise<void> {
  const params: Record<string, string> = {}
  if (options.terminate) params.terminate = 'true'
  if (options.confirmOpenClasses) params.confirmOpenClasses = 'true'
  return apiDelete(`/staff/${staffId}`, Object.keys(params).length ? { params } : undefined)
}

/**
 * Give an existing staff member a login: links the workspace's account with
 * their email, or creates one and emails an invite.
 * POST /staff/:staffId/account
 */
export async function giveLogin(staffId: string): Promise<StaffAccountResultDto> {
  return apiPost<StaffAccountResultDto>(`/staff/${staffId}/account`, {})
}

interface RebindStaffLoginOutcome {
  staffId: string
  userId: string
  previousUserId?: string
  email: string
  accessStatus: 'active' | 'invited' | 'disabled' | 'none'
  outcome: 'rebound' | 'already_linked'
}

/**
 * Link an existing staff record to an existing user account in the same
 * tenant, unlinking any previous unused/disabled login atomically.
 * PATCH /staff/:staffId/account (action: 'rebind_user')
 */
export async function rebindStaffLogin(
  staffId: string,
  data: { targetUserId: string; reason?: string; confirmUnlinkActive?: boolean },
): Promise<RebindStaffLoginOutcome> {
  return apiPatch<RebindStaffLoginOutcome>(`/staff/${staffId}/account`, {
    action: 'rebind_user',
    ...data,
  })
}

/** Accounts read page by page, so that nobody is reported missing from the first hundred. */
const ACCOUNT_PAGES = 50

/**
 * The accounts a staff record can switch to: not disabled and not on another
 * staff record. `complete` is false when there were more than the pages read.
 */
export async function listSwitchableAccounts(staffId: string): Promise<{ users: UserResponseDto[]; complete: boolean }> {
  const users: UserResponseDto[] = []
  let cursor: string | undefined
  for (let page = 0; page < ACCOUNT_PAGES; page += 1) {
    const res = await apiGet<UserListResponseDto>('/users', { limit: 100, ...(cursor ? { cursor } : {}) })
    users.push(...(res.items ?? []).filter((u) => (!u.staffId || u.staffId === staffId) && u.status !== 'inactive' && u.accountStatus !== 'disabled'))
    if (!res.hasMore || !res.lastEvaluatedKey) return { users, complete: true }
    cursor = res.lastEvaluatedKey
  }
  return { users, complete: false }
}

/**
 * Move a staff member's login, if nobody has signed in with it yet, to a new
 * sign-in email. The login is reissued under a new user id, which the
 * response names; the staff id stays. TenantAdmin only.
 * PATCH /staff/:staffId/account (Idempotency-Key required)
 */
export async function changeLoginEmail(
  staffId: string,
  data: ChangeLoginEmailDto,
  options: { idempotencyKey: string },
): Promise<LoginEmailChangeResultDto> {
  return apiPatch<LoginEmailChangeResultDto>(`/staff/${staffId}/account`, data, {
    headers: { [IDEMPOTENCY_HEADER]: options.idempotencyKey },
  })
}

/**
 * The workspace login that signs in with this email, if there is one.
 * GET /users?search= (TenantAdmin). The search also matches names, so the
 * email is compared exactly.
 */
async function findLoginByEmail(email: string): Promise<UserResponseDto | undefined> {
  const wanted = email.trim().toLowerCase()
  const page = await apiGet<UserListResponseDto>('/users', { search: wanted, limit: 20 })
  return (page.items ?? []).find((u) => u.email?.toLowerCase() === wanted)
}

/**
 * Send a user's invitation again, or issue a fresh one when it has lapsed.
 * POST /users/:id/invitations
 */
async function sendInvitation(userId: string): Promise<{ sentAt?: string }> {
  return apiPost<{ sentAt?: string }>(`/users/${userId}/invitations`, {})
}

/**
 * List staff with optional filters and pagination
 * GET /staff
 */
async function listStaff(
  filters?: Partial<StaffFilterDto>,
): Promise<StaffListResponseDto> {
  const params: Record<string, unknown> = {}
  if (filters?.limit) params.limit = filters.limit
  if (filters?.cursor) params.cursor = filters.cursor
  if (filters?.search) params.search = filters.search
  if (filters?.schoolId) params.schoolId = filters.schoolId
  if (filters?.role) params.role = filters.role
  if (filters?.employmentStatus) params.employmentStatus = filters.employmentStatus
  if (filters?.departmentId) params.departmentId = filters.departmentId

  return apiGet<StaffListResponseDto>('/staff', params)
}

/**
 * Directory counts for a school: by employment status, employment type and access status.
 * GET /staff/summary?schoolId= (TenantAdmin, or the school's Principal/VicePrincipal)
 */
async function getStaffSummary(schoolId: string): Promise<StaffSummaryDto> {
  return apiGet<StaffSummaryDto>('/staff/summary', { schoolId })
}

/**
 * Search staff by term (name, email)
 * GET /staff/search/:term
 */
async function searchStaff(term: string): Promise<StaffListResponseDto> {
  return apiGet<StaffListResponseDto>(`/staff/search/${encodeURIComponent(term)}`)
}

/**
 * Get staff by email
 * GET /staff/by-email
 */
async function getStaffByEmail(email: string): Promise<StaffResponseDto> {
  return apiGet<StaffResponseDto>('/staff/by-email', { email })
}

// ============================================================================
// STAFF ASSIGNMENTS
// ============================================================================

/**
 * Get all school assignments for a staff member
 * GET /staff/:staffId/assignments
 */
async function getStaffAssignments(
  staffId: string,
): Promise<StaffAssignmentResponseDto[]> {
  const response = await apiGet<{ items: StaffAssignmentResponseDto[] }>(
    `/staff/${staffId}/assignments`,
  )
  return response.items ?? []
}

/**
 * Create a school assignment for a staff member
 * POST /staff/:staffId/assignments
 */
async function createAssignment(
  staffId: string,
  data: AssignStaffToSchoolDto,
): Promise<StaffAssignmentResponseDto> {
  return apiPost<StaffAssignmentResponseDto>(`/staff/${staffId}/assignments`, data)
}

/**
 * Update a staff school assignment
 * PATCH /staff/:staffId/assignments/:assignmentId
 */
async function updateAssignment(
  staffId: string,
  assignmentId: string,
  data: UpdateStaffAssignmentDto,
): Promise<StaffAssignmentResponseDto> {
  return apiPatch<StaffAssignmentResponseDto>(
    `/staff/${staffId}/assignments/${assignmentId}`,
    data,
  )
}

/**
 * Remove a staff school assignment
 * DELETE /staff/:staffId/assignments/:assignmentId
 */
async function removeAssignment(
  staffId: string,
  assignmentId: string,
): Promise<void> {
  return apiDelete(`/staff/${staffId}/assignments/${assignmentId}`)
}

// ============================================================================
// EMPLOYMENT HISTORY
// ============================================================================

/**
 * PATCH /staff/:staffId/employment-status. An applied change returns the staff record; a
 * planned (dry run) or future-dated change returns `{ outcome, plan }`.
 */
export type EmploymentStatusChangeResult = StaffResponseDto | StaffLifecycleResultDto

export function isLifecycleResult(result: EmploymentStatusChangeResult): result is StaffLifecycleResultDto {
  return typeof (result as Partial<StaffLifecycleResultDto>).outcome === 'string'
}

// Moves to @aibrains/shared-types in the next publish.
export type EndEmploymentRequest = UpdateEmploymentStatusDto & { confirmOpenClasses?: boolean }

export async function updateEmploymentStatus(
  staffId: string,
  data: EndEmploymentRequest,
): Promise<EmploymentStatusChangeResult> {
  return apiPatch<EmploymentStatusChangeResult>(`/staff/${staffId}/employment-status`, data)
}

/** The same change as a dry run (`?dryRun=true`): what it would do, nothing written. */
export async function previewEmploymentStatus(
  staffId: string,
  data: UpdateEmploymentStatusDto,
): Promise<StaffLifecyclePlanDto> {
  const result = await apiPatch<StaffLifecycleResultDto>(`/staff/${staffId}/employment-status`, data, {
    params: { dryRun: 'true' },
  })
  return result.plan
}

/** GET /staff/:staffId/employment-status: the pending future-dated change, or null (TenantAdmin). */
async function getScheduledEmploymentChange(staffId: string): Promise<StaffScheduledChangeDto | null> {
  const res = await apiGet<StaffScheduledChangeResponseDto>(`/staff/${staffId}/employment-status`)
  return res?.item ?? null
}

/** DELETE /staff/:staffId/employment-status: cancel the pending change before it runs (204). */
async function cancelScheduledEmploymentChange(staffId: string): Promise<void> {
  await apiDelete(`/staff/${staffId}/employment-status`)
}

/**
 * Get employment history for a staff member
 * GET /staff/:staffId/employment-history
 */
async function getEmploymentHistory(
  staffId: string,
): Promise<EmploymentHistoryResponseDto[]> {
  const response = await apiGet<{ items: EmploymentHistoryResponseDto[] }>(
    `/staff/${staffId}/employment-history`,
  )
  return response.items ?? []
}

// ============================================================================
// CREDENTIALS (existing backend)
// ============================================================================

/**
 * Get staff credentials
 * GET /staff/:staffId/credentials
 */
async function getStaffCredentials(staffId: string): Promise<CredentialResponseDto[]> {
  const response = await apiGet<{ items: CredentialResponseDto[] }>(`/staff/${staffId}/credentials`)
  return response.items ?? []
}

/**
 * Add a credential to a staff member
 * POST /staff/:staffId/credentials
 */
async function addCredential(
  staffId: string,
  data: CreateCredentialDto,
): Promise<CredentialResponseDto> {
  return apiPost<CredentialResponseDto>(`/staff/${staffId}/credentials`, data)
}

/**
 * Update a staff credential
 * PATCH /staff/:staffId/credentials/:credentialId
 */
async function updateCredential(
  staffId: string,
  credentialId: string,
  data: UpdateCredentialDto,
): Promise<CredentialResponseDto> {
  return apiPatch<CredentialResponseDto>(`/staff/${staffId}/credentials/${credentialId}`, data)
}

/**
 * Delete a staff credential
 * DELETE /staff/:staffId/credentials/:credentialId
 */
async function deleteCredential(
  staffId: string,
  credentialId: string,
): Promise<void> {
  return apiDelete(`/staff/${staffId}/credentials/${credentialId}`)
}

// ============================================================================
// STAFF TRAININGS (Sprint B — routes: /staff/:staffId/trainings)
// ============================================================================

/**
 * Get staff trainings.
 * GET /staff/:staffId/trainings
 */
async function getStaffTrainings(staffId: string): Promise<StaffTrainingResponseDto[]> {
  const response = await apiGet<{ items: StaffTrainingResponseDto[] }>(`/staff/${staffId}/trainings`)
  return response.items ?? []
}

/**
 * Add a training record to a staff member.
 * POST /staff/:staffId/trainings
 */
async function addStaffTraining(
  staffId: string,
  data: CreateStaffTrainingDto,
): Promise<StaffTrainingResponseDto> {
  return apiPost<StaffTrainingResponseDto>(`/staff/${staffId}/trainings`, data)
}

/**
 * Update a staff training record.
 * PATCH /staff/:staffId/trainings/:trainingId
 */
async function updateStaffTraining(
  staffId: string,
  trainingId: string,
  data: UpdateStaffTrainingDto,
): Promise<StaffTrainingResponseDto> {
  return apiPatch<StaffTrainingResponseDto>(`/staff/${staffId}/trainings/${trainingId}`, data)
}

/**
 * Delete a staff training record.
 * DELETE /staff/:staffId/trainings/:trainingId
 */
async function deleteStaffTraining(
  staffId: string,
  trainingId: string,
): Promise<void> {
  return apiDelete(`/staff/${staffId}/trainings/${trainingId}`)
}

// ============================================================================
// LEAVE (existing backend — routes: /staff/:staffId/leave)
// ============================================================================

/**
 * Get leave requests for a staff member
 * GET /staff/:staffId/leave
 */
async function getLeaveRequests(staffId: string): Promise<LeaveRequestResponseDto[]> {
  const response = await apiGet<{ items: LeaveRequestResponseDto[] }>(`/staff/${staffId}/leave`)
  return response.items ?? []
}

/**
 * Create a leave request
 * POST /staff/:staffId/leave
 */
async function createLeaveRequest(
  staffId: string,
  data: CreateLeaveRequestDto,
): Promise<LeaveRequestResponseDto> {
  return apiPost<LeaveRequestResponseDto>(`/staff/${staffId}/leave`, data)
}

/**
 * Approve a leave request
 * PATCH /staff/:staffId/leave/:leaveId/approve
 */
async function approveLeaveRequest(
  staffId: string,
  leaveId: string,
  data: ApproveLeaveDto,
): Promise<LeaveRequestResponseDto> {
  return apiPatch<LeaveRequestResponseDto>(`/staff/${staffId}/leave/${leaveId}/approve`, data)
}

/**
 * Reject a leave request
 * PATCH /staff/:staffId/leave/:leaveId/reject
 */
async function rejectLeaveRequest(
  staffId: string,
  leaveId: string,
  data: RejectLeaveDto,
): Promise<LeaveRequestResponseDto> {
  return apiPatch<LeaveRequestResponseDto>(`/staff/${staffId}/leave/${leaveId}/reject`, data)
}

/**
 * Cancel a leave request
 * PATCH /staff/:staffId/leave/:leaveId/cancel
 */
async function cancelLeaveRequest(
  staffId: string,
  leaveId: string,
  data: CancelLeaveDto,
): Promise<LeaveRequestResponseDto> {
  return apiPatch<LeaveRequestResponseDto>(`/staff/${staffId}/leave/${leaveId}/cancel`, data)
}

// ============================================================================
// EXPORTED SERVICE OBJECT
// ============================================================================

export const staffService = {
  // Staff CRUD
  createStaff,
  createStaffWithUser,
  getStaff,
  updateStaff,
  archiveStaff,
  giveLogin,
  rebindStaffLogin,
  listSwitchableAccounts,
  changeLoginEmail,
  findLoginByEmail,
  sendInvitation,
  listStaff,
  getStaffSummary,
  searchStaff,
  getStaffByEmail,
  // Assignments
  getStaffAssignments,
  createAssignment,
  updateAssignment,
  removeAssignment,
  // Employment History
  updateEmploymentStatus,
  previewEmploymentStatus,
  getScheduledEmploymentChange,
  cancelScheduledEmploymentChange,
  getEmploymentHistory,
  // Credentials
  getStaffCredentials,
  addCredential,
  updateCredential,
  deleteCredential,
  // Trainings (Sprint B)
  getStaffTrainings,
  addStaffTraining,
  updateStaffTraining,
  deleteStaffTraining,
  // Leave
  getLeaveRequests,
  createLeaveRequest,
  approveLeaveRequest,
  rejectLeaveRequest,
  cancelLeaveRequest,
}
