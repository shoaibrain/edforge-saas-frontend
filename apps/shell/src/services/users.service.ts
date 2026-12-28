/**
 * Users Service
 * 
 * API client for user management operations.
 * Communicates with the Users API backend.
 */

import { apiGet, apiPatch, apiPost, apiDelete } from '../lib/api'
import type { ExtraConfig } from '../lib/api'
import { IDEMPOTENCY_HEADER } from '@edforge/api-client/idempotency'
import type { GlobalRole } from '@edforge/types'
import type {
  AbacSchoolRole,
  AccountStatus,
  RoleAssignmentResponseDto,
  RoleDefaultsResponseDto,
  SendInvitationResultDto,
  SessionListResponseDto,
  UserInvitationListDto,
  UserRolesResponseDto,
  UserSchoolRolesDto,
  UserTimelinePageDto,
  UpdateRoleDto,
} from '@aibrains/shared-types'

// ============================================================================
// ADDRESS TYPES
// ============================================================================

export interface UserAddress {
  street: string
  street2?: string
  city: string
  state: string
  postalCode: string
  country: string
  /** Nepal's address (#1628 R4B-6, edforge#498): kept alongside the general fields. */
  province?: string
  district?: string
  municipality?: string
  wardNumber?: string
  /** A nearby place that helps find the address, up to 120 characters. */
  landmark?: string
}

// ============================================================================
// USER TYPES - Matching Backend DTOs
// ============================================================================

/**
 * User response from the API
 */
export interface UserResponseDto {
  userId: string
  /** The linked staff record, when the user is staff. */
  staffId?: string
  email: string
  firstName: string
  lastName: string
  middleName?: string
  displayName?: string
  phone?: string
  phoneCountryCode?: string
  avatarUrl?: string
  /** R4B-6: present with an uploaded photo; `/users/{id}/photo?v={photoVersion}`, read with the token. */
  photoVersion?: string
  photoUrl?: string
  address?: UserAddress
  globalRole: GlobalRole
  status: 'pending' | 'active' | 'inactive' | 'suspended'
  accountStatus?: AccountStatus
  lastInvitedAt?: string
  lastLoginAt?: string
  lastSeenAt?: string
  /** R4B-6: from the sign-in service; null when it could not say. */
  mfaEnabled?: boolean | null
  mfaMethod?: 'totp' | 'sms' | null
  createdAt: string
  updatedAt: string
}

/** A `GET /users` row: the user, their account status and their live roles per school. */
export interface UserListItem extends UserResponseDto {
  accountStatus: AccountStatus
  schoolRoles: UserSchoolRolesDto[]
}

/**
 * Update user request DTO
 * Note: phone should include country code (e.g., "+1 555-123-4567")
 */
export interface UpdateUserDto {
  firstName?: string
  lastName?: string
  displayName?: string
  phone?: string
  avatarUrl?: string
  address?: Partial<UserAddress>
  status?: 'active' | 'inactive' | 'suspended'
}

/**
 * Assign role request DTO
 */
export interface AssignRoleDto {
  schoolId: string
  role: string
  departmentId?: string
  expiresAt?: string
  permissionOverrides?: any[]
}

/**
 * Create user request DTO
 */
export interface CreateUserDto {
  email: string
  firstName: string
  lastName: string
  middleName?: string
  phone?: string
  globalRole?: GlobalRole
}

/**
 * User list response DTO
 */
export interface UserListResponseDto {
  items: UserListItem[]
  lastEvaluatedKey?: string
  hasMore: boolean
  /** The server's read budget ran out before the page filled (Sprint 11 Phase 2). */
  partial?: boolean
}

// ============================================================================
// NOTIFICATION TYPES
// ============================================================================

/**
 * Notification channel settings
 */
export interface NotificationChannelSettings {
  email: {
    enabled: boolean
    digest: 'immediate' | 'daily' | 'weekly' | 'never'
  }
  push: {
    enabled: boolean
  }
  sms: {
    enabled: boolean
    phone?: string
  }
}

/**
 * Notification category settings
 */
export interface NotificationCategorySettings {
  announcements: boolean
  attendance: boolean
  grades: boolean
  messages: boolean
  calendar: boolean
  billing: boolean
  security: boolean
}

/**
 * Full notification settings
 */
export interface NotificationSettings {
  channels: NotificationChannelSettings
  categories: NotificationCategorySettings
}

// ============================================================================
// PREFERENCES TYPES
// ============================================================================

/**
 * Raw preferences response from backend (may have flat notification structure)
 */
interface RawUserPreferencesResponse {
  tenantId: string
  userId: string
  theme?: 'light' | 'dark' | 'system'
  language?: string
  timezone?: string
  dateFormat?: string
  timeFormat?: '12h' | '24h'
  weekStartsOn?: 'sunday' | 'monday'
  hidePresence?: boolean
  notifications?: NotificationSettings | {
    // Flat structure from backend
    email?: boolean
    push?: boolean
    sms?: boolean
    digest?: 'immediate' | 'daily' | 'weekly' | 'never'
  }
  defaultSchoolId?: string
  createdAt: string
  updatedAt: string
  version?: number
  // Backend-specific fields to ignore
  entityType?: string
  entityKey?: string
  createdBy?: string
  updatedBy?: string
}

/**
 * User preferences from the API (normalized)
 */
export interface UserPreferences {
  tenantId: string
  userId: string
  theme: 'light' | 'dark' | 'system'
  language: string
  timezone: string
  dateFormat: string
  timeFormat: '12h' | '24h'
  weekStartsOn: 'sunday' | 'monday'
  hidePresence?: boolean
  notifications: NotificationSettings
  defaultSchoolId?: string
  createdAt: string
  updatedAt: string
  version: number
}

/**
 * Normalize backend preferences response to frontend expected structure.
 * Handles flat vs nested notification settings and adds defaults for missing fields.
 */
function normalizePreferences(raw: RawUserPreferencesResponse): UserPreferences {
  // Check if notifications is in flat format (backend) vs nested format (frontend)
  const rawNotifications = raw.notifications as any

  let notifications: NotificationSettings

  if (rawNotifications?.channels) {
    // Already in nested format — use actual data, fill in missing categories with defaults
    notifications = {
      channels: rawNotifications.channels,
      categories: {
        announcements: rawNotifications.categories?.announcements ?? true,
        attendance: rawNotifications.categories?.attendance ?? true,
        grades: rawNotifications.categories?.grades ?? true,
        messages: rawNotifications.categories?.messages ?? true,
        calendar: rawNotifications.categories?.calendar ?? true,
        billing: rawNotifications.categories?.billing ?? true,
        security: true, // Always enabled
      },
    }
  } else {
    // Convert flat format to nested format, using actual category data if present
    const emailEnabled = rawNotifications?.email ?? true
    notifications = {
      channels: {
        email: {
          enabled: emailEnabled,
          digest: rawNotifications?.digest ?? 'immediate'
        },
        push: {
          enabled: rawNotifications?.push ?? true
        },
        sms: {
          enabled: rawNotifications?.sms ?? false,
          phone: undefined
        }
      },
      categories: {
        announcements: rawNotifications?.categories?.announcements ?? true,
        attendance: rawNotifications?.categories?.attendance ?? true,
        grades: rawNotifications?.categories?.grades ?? true,
        messages: rawNotifications?.categories?.messages ?? true,
        calendar: rawNotifications?.categories?.calendar ?? true,
        billing: rawNotifications?.categories?.billing ?? true,
        security: true, // Always enabled
      }
    }
  }

  return {
    tenantId: raw.tenantId,
    userId: raw.userId,
    theme: raw.theme ?? 'system',
    language: raw.language ?? 'en-US',
    timezone: raw.timezone ?? 'America/New_York',
    dateFormat: raw.dateFormat ?? 'MM/DD/YYYY',
    timeFormat: raw.timeFormat ?? '12h',
    weekStartsOn: raw.weekStartsOn ?? 'sunday',
    hidePresence: raw.hidePresence,
    notifications,
    defaultSchoolId: raw.defaultSchoolId,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    version: raw.version ?? 1
  }
}

/**
 * Update preferences request DTO
 */
export interface UpdatePreferencesDto {
  theme?: 'light' | 'dark' | 'system'
  language?: string
  timezone?: string
  dateFormat?: string
  timeFormat?: '12h' | '24h'
  weekStartsOn?: 'sunday' | 'monday'
  hidePresence?: boolean
  notifications?: Partial<NotificationSettings>
  defaultSchoolId?: string
}

/**
 * Prepare notifications for backend.
 * Backend now accepts both flat and nested formats (via z.union).
 * We send nested format directly to preserve categories.
 */
function preparePreferencesForBackend(data: UpdatePreferencesDto): any {
  if (!data.notifications) return data

  const notif = data.notifications as Partial<NotificationSettings>

  // Send nested format directly — backend normalizes on its side
  return {
    ...data,
    notifications: {
      channels: notif.channels,
      categories: notif.categories,
    },
  }
}

// ============================================================================
// SECURITY TYPES
// ============================================================================

/**
 * Active session info
 */
export interface UserSession {
  sessionId: string
  deviceName: string
  deviceType: 'desktop' | 'mobile' | 'tablet' | 'unknown'
  browser: string
  os: string
  ipAddress: string
  location?: string
  lastActivityAt: string
  createdAt: string
  isCurrent: boolean
}

/**
 * Login history entry
 */
export interface LoginHistoryEntry {
  id: string
  timestamp: string
  ipAddress: string
  location?: string
  /** English "browser on os" for older screens; new screens build it from browser and os in the reader's language. */
  deviceInfo: string
  browser?: string
  os?: string
  status: 'success' | 'failed' | 'blocked'
  failureReason?: string
}

/**
 * Security overview
 */
export interface SecurityOverview {
  /** R4B-6: from the sign-in service; null when it could not say. */
  mfaEnabled: boolean | null
  mfaMethod?: 'totp' | 'sms' | null
  /** Server field (shared-types securityOverviewSchema); absent when no change is on record. */
  passwordLastChangedAt?: string
  lastLoginAt?: string
  activeSessions: number
  recentLoginAttempts: number
  securityScore: number
  recommendations: string[]
}

// ============================================================================
// USER API METHODS
// ============================================================================

/**
 * Get user by ID
 * GET /users/:id
 */
export async function getUser(userId: string): Promise<UserResponseDto> {
  return fromServer(await apiGet<UserResponseDto>(`/users/${userId}`))
}

export async function listUsersPresenceSummary(): Promise<{
  items: Array<{ userId: string; lastSeenAt?: string; band?: 'today' | 'week' | 'older' | 'never'; coarse?: boolean }>
}> {
  return apiGet('/users/summary', { view: 'presence' }, { meta: { gracefulDegradation: true } })
}

/**
 * List/search users with optional filters
 * GET /users
 */
/**
 * The server's global roles are `TenantAdmin | TenantUser` (shared-types `globalRoleSchema`);
 * the app calls the second one `StandardUser`. Translate at this boundary only.
 */
type ServerGlobalRole = 'TenantAdmin' | 'TenantUser'

export function toServerRole(role: string): ServerGlobalRole {
  return role === 'TenantAdmin' ? 'TenantAdmin' : 'TenantUser'
}

/** One global role as the app reads it: the server's `TenantUser` is `StandardUser`; anything else is kept. */
export function globalRoleFromServer(role: unknown): unknown {
  return role === 'TenantUser' ? 'StandardUser' : role
}

function fromServer<T extends { globalRole?: unknown }>(user: T): T {
  return { ...user, globalRole: user.globalRole === 'TenantAdmin' ? 'TenantAdmin' : 'StandardUser' }
}

export interface ListUsersParams {
  limit?: number
  cursor?: string
  search?: string
  accountStatus?: AccountStatus
  globalRole?: string
  schoolId?: string
  role?: string
}

export async function listUsers(
  params: ListUsersParams = {}
): Promise<UserListResponseDto> {
  const query: Record<string, any> = { limit: params.limit ?? 50 }
  if (params.cursor) query.cursor = params.cursor
  if (params.search) query.search = params.search
  if (params.accountStatus) query.accountStatus = params.accountStatus
  if (params.globalRole) query.globalRole = toServerRole(params.globalRole)
  if (params.schoolId) query.schoolId = params.schoolId
  if (params.role) query.role = params.role

  const page = await apiGet<UserListResponseDto>('/users', query)
  return { ...page, items: page.items.map(fromServer) }
}

/**
 * Resend a user's invitation, or re-issue it when it has lapsed.
 * POST /users/:id/invitations (body `{}`): 409 ACCOUNT_ALREADY_ACTIVE or ACCOUNT_DISABLED when there is none to send.
 */
export async function sendInvitation(userId: string): Promise<SendInvitationResultDto> {
  return apiPost<SendInvitationResultDto>(`/users/${userId}/invitations`, {})
}

/**
 * Create user
 * POST /users (optional Idempotency-Key: a retry with the same key and body gets the first answer)
 */
export async function createUser(
  data: CreateUserDto,
  opts?: { idempotencyKey?: string }
): Promise<UserResponseDto> {
  const body = data.globalRole ? { ...data, globalRole: toServerRole(data.globalRole) } : data
  const config = opts?.idempotencyKey ? { headers: { [IDEMPOTENCY_HEADER]: opts.idempotencyKey } } : undefined
  return fromServer(await apiPost<UserResponseDto, typeof body>('/users', body, config))
}

/**
 * Assign role to user
 * POST /users/:id/roles
 */
export async function assignRole(userId: string, data: AssignRoleDto, config?: ExtraConfig): Promise<void> {
  return apiPost(`/users/${userId}/roles`, data, config)
}

/** GET /users/:id/roles: one row per school with every live role there (`role` is the most senior). */
export async function getUserRoles(userId: string): Promise<UserRolesResponseDto> {
  return apiGet<UserRolesResponseDto>(`/users/${userId}/roles`)
}

/** POST /users/:id/roles/:schoolId/change: swaps the school's most senior role for `newRole`; the others stay. */
export async function changeSchoolRole(
  userId: string,
  schoolId: string,
  newRole: AbacSchoolRole,
  config?: ExtraConfig
): Promise<RoleAssignmentResponseDto> {
  return apiPost<RoleAssignmentResponseDto>(`/users/${userId}/roles/${schoolId}/change`, { newRole }, config)
}

/** GET /users/:id/roles/:schoolId: the person's role at one school, with where each role comes from. */
export async function getSchoolRole(userId: string, schoolId: string): Promise<RoleAssignmentResponseDto> {
  return apiGet<RoleAssignmentResponseDto>(`/users/${userId}/roles/${schoolId}`)
}

/** PATCH /users/:id/roles/:schoolId: department, end date and permission exceptions (exceptions are tenant-admin only). */
export async function updateSchoolRole(
  userId: string,
  schoolId: string,
  data: UpdateRoleDto,
  config?: ExtraConfig
): Promise<RoleAssignmentResponseDto> {
  return apiPatch<RoleAssignmentResponseDto, UpdateRoleDto>(`/users/${userId}/roles/${schoolId}`, data, config)
}

/** One entry of the server's permission registry. */
export interface PermissionDefinition {
  resource: string
  actions: string[]
  description: string
  category: string
}

/** GET /users/:id/roles/permissions/catalog: every resource and its actions. The path needs a user; any signed-in user may read it. */
export async function getPermissionCatalog(userId: string): Promise<{ permissions: PermissionDefinition[] }> {
  return apiGet<{ permissions: PermissionDefinition[] }>(`/users/${userId}/roles/permissions/catalog`)
}

/** GET /roles/defaults: each school role's default permission patterns. */
export async function getRoleDefaults(): Promise<RoleDefaultsResponseDto> {
  return apiGet<RoleDefaultsResponseDto>('/roles/defaults')
}

/** DELETE /users/:id/roles/:schoolId with `{ reason }`: ends every role at the school (404 when none is live). */
export async function endSchoolRole(userId: string, schoolId: string, reason: string, config?: ExtraConfig): Promise<void> {
  return apiDelete(`/users/${userId}/roles/${schoolId}`, { ...config, data: { reason } })
}

/** GET /users/:id/invitations: every invite sent to the user, newest first. */
export async function listInvitations(userId: string): Promise<UserInvitationListDto> {
  return apiGet<UserInvitationListDto>(`/users/${userId}/invitations`)
}

/** GET /users/:id/timeline: one page of the access timeline, newest first. Keep paging while `hasMore`. */
export async function getUserTimeline(userId: string, params: { limit: number; cursor?: string }): Promise<UserTimelinePageDto> {
  return apiGet<UserTimelinePageDto>(`/users/${userId}/timeline`, params.cursor ? { limit: params.limit, cursor: params.cursor } : { limit: params.limit })
}

/** GET /sessions/user/:userId: every session row of the user, whatever its status. */
export async function listUserSessions(userId: string): Promise<SessionListResponseDto> {
  return apiGet<SessionListResponseDto>(`/sessions/user/${userId}`)
}

/** POST /sessions/user/:userId/revoke-all: ends every session and signs the user out of Cognito everywhere. */
export async function revokeUserSessions(userId: string): Promise<{ revokedCount: number }> {
  return apiPost<{ revokedCount: number }>(`/sessions/user/${userId}/revoke-all`, {})
}

/**
 * Update user profile
 * PATCH /users/:id
 */
export async function updateUser(
  userId: string,
  data: UpdateUserDto
): Promise<UserResponseDto> {
  return fromServer(await apiPatch<UserResponseDto, UpdateUserDto>(`/users/${userId}`, data))
}

/**
 * Change user's global role
 * PATCH /users/:id/global-role
 */
export async function changeGlobalRole(
  userId: string,
  newRole: GlobalRole
): Promise<{ userId: string; previousRole: string; newRole: string; sessionsRevoked: number }> {
  return apiPatch(`/users/${userId}/global-role`, { globalRole: toServerRole(newRole) })
}

/**
 * Delete user (soft delete)
 * DELETE /users/:id
 */
export async function deleteUser(userId: string): Promise<void> {
  return apiDelete(`/users/${userId}`)
}

/**
 * Get user preferences
 * GET /users/:id/preferences
 * Note: Response is normalized to handle backend flat structure
 */
export async function getPreferences(userId: string): Promise<UserPreferences> {
  const raw = await apiGet<RawUserPreferencesResponse>(`/users/${userId}/preferences`)
  return normalizePreferences(raw)
}

/**
 * Update user preferences
 * PATCH /users/:id/preferences
 * Note: Request is flattened to match backend format, response is normalized
 */
export async function updatePreferences(
  userId: string,
  data: UpdatePreferencesDto
): Promise<UserPreferences> {
  // Prepare notifications for backend (sends nested format with categories)
  const preparedData = preparePreferencesForBackend(data)

  const raw = await apiPatch<RawUserPreferencesResponse, typeof preparedData>(
    `/users/${userId}/preferences`,
    preparedData
  )
  return normalizePreferences(raw)
}

// ============================================================================
// SECURITY API METHODS
// ============================================================================

/**
 * Get security overview
 * GET /users/:id/security
 */
async function getSecurityOverview(userId: string): Promise<SecurityOverview> {
  return apiGet<SecurityOverview>(`/users/${userId}/security`)
}

/**
 * Register the caller's current session (SR.1).
 * POST /users/:id/security/sessions
 *
 * Called after sign-in so the access token maps to a tracked session row —
 * Amplify-direct logins don't create one otherwise. Upsert semantics (keyed on
 * the access-token hash), so calling it again on reload is idempotent.
 */
export async function registerSession(userId: string): Promise<UserSession> {
  return apiPost<UserSession>(`/users/${userId}/security/sessions`, {})
}

/**
 * Heartbeat / token-rotation rebind for the caller's own session (SR.3).
 * PATCH /users/:id/security/sessions/:sessionId
 *
 * Keeps the row fresh and rebinds it to the current access token after a
 * silent Cognito refresh. Strictly self-only on the backend.
 */
export async function touchSession(
  userId: string,
  sessionId: string
): Promise<UserSession> {
  return apiPatch<UserSession>(
    `/users/${userId}/security/sessions/${sessionId}`,
    {}
  )
}

/**
 * Get active sessions
 * GET /users/:id/security/sessions
 *
 * The backend wraps the list in `SecuritySessionsListDto`
 * (`{ sessions, total, currentSessionId }`), NOT a bare array — unwrap to the
 * array the UI expects. Returning the wrapper directly crashed the sessions
 * list with `x.some is not a function`.
 */
export async function getActiveSessions(userId: string): Promise<UserSession[]> {
  const res = await apiGet<{
    sessions?: UserSession[]
    total?: number
    currentSessionId?: string
  }>(`/users/${userId}/security/sessions`)
  return Array.isArray(res?.sessions) ? res.sessions : []
}

/**
 * Revoke a specific session
 * DELETE /users/:id/security/sessions/:sessionId
 */
export async function revokeSession(
  userId: string,
  sessionId: string,
  config?: ExtraConfig
): Promise<{ success: boolean }> {
  return apiDelete(`/users/${userId}/security/sessions/${sessionId}`, config)
}

/**
 * Revoke the user's sessions (SR.4).
 * POST /users/:id/security/sessions/revoke-all[?exceptCurrent=true]
 *
 * Default (`exceptCurrent=false`) is a full "sign out everywhere" — revokes all
 * tracked sessions and triggers a Cognito global sign-out (kills refresh
 * tokens). `exceptCurrent=true` keeps the caller's current session alive
 * ("sign out other devices") and does NOT global-sign-out.
 *
 * NOTE: `exceptCurrent` is a QUERY parameter on the backend, not a body field.
 */
export async function revokeAllSessions(
  userId: string,
  exceptCurrent = false
): Promise<{ success: boolean; revokedCount: number }> {
  return apiPost(
    `/users/${userId}/security/sessions/revoke-all?exceptCurrent=${exceptCurrent}`,
    {}
  )
}

/** One page of login history + the opaque cursor for the next (older) page. */
export interface LoginHistoryPage {
  entries: LoginHistoryEntry[]
  nextCursor?: string
}

/**
 * Get a page of login history.
 * GET /users/:id/security/login-history?limit=&cursor=
 *
 * The backend returns a WRAPPED, differently-shaped DTO:
 *   { entries: [{ timestamp, status, ipAddress, userAgent, browser, os,
 *     deviceType, location, failureReason }], total, hasMore, nextCursor }
 * — not a bare `LoginHistoryEntry[]`. Unwrap + map each entry to the UI shape
 * (compose `deviceInfo` from browser/os; synthesize a stable `id`). Returning
 * the wrapper directly would crash the list with `x.some is not a function`.
 */
export async function getLoginHistory(
  userId: string,
  opts: { limit?: number; cursor?: string } = {}
): Promise<LoginHistoryPage> {
  const params = new URLSearchParams({ limit: String(opts.limit ?? 10) })
  if (opts.cursor) params.set('cursor', opts.cursor)

  const res = await apiGet<{
    entries?: Array<{
      timestamp: string
      status: LoginHistoryEntry['status']
      ipAddress: string
      userAgent?: string
      browser?: string
      os?: string
      location?: string
      failureReason?: string
    }>
    nextCursor?: string
  }>(`/users/${userId}/security/login-history?${params.toString()}`)

  const entries: LoginHistoryEntry[] = (
    Array.isArray(res?.entries) ? res.entries : []
  ).map((e, i) => ({
    id: `${e.timestamp}-${i}`,
    timestamp: e.timestamp,
    ipAddress: e.ipAddress,
    location: e.location,
    deviceInfo:
      [e.browser, e.os].filter(Boolean).join(' on ') ||
      e.userAgent ||
      'Unknown device',
    browser: e.browser,
    os: e.os,
    status: e.status,
    failureReason: e.failureReason,
  }))

  return { entries, nextCursor: res?.nextCursor }
}

// ============================================================================
// PROFILE PHOTO (#1628 R4B-6)
// ============================================================================

export interface PhotoUploadTicket {
  uploadUrl: string
  key: string
  /** Signed into the URL: the PUT must carry them. */
  headers?: Record<string, string>
  expiresIn: number
}

/** Ask where to upload a photo: `{ contentType, size }` must already pass `photoProblem`. */
async function startPhotoUpload(userId: string, body: { contentType: string; size: number }): Promise<PhotoUploadTicket> {
  return apiPost<PhotoUploadTicket>(`/users/${encodeURIComponent(userId)}/photo`, body)
}

/** Use the uploaded photo. */
async function completePhotoUpload(userId: string, key: string): Promise<{ photoVersion: string; photoUrl: string }> {
  return apiPatch<{ photoVersion: string; photoUrl: string }>(`/users/${encodeURIComponent(userId)}/photo`, { key })
}

async function removePhoto(userId: string): Promise<void> {
  return apiDelete<void>(`/users/${encodeURIComponent(userId)}/photo`)
}

/** The same three steps for the staff record's photo, which staff lists and pages show; a person may change their own. */
async function startStaffPhotoUpload(staffId: string, body: { contentType: string; size: number }): Promise<PhotoUploadTicket> {
  return apiPost<PhotoUploadTicket>(`/staff/${encodeURIComponent(staffId)}/photo`, body)
}

async function completeStaffPhotoUpload(staffId: string, key: string): Promise<{ photoVersion: string; photoUrl: string }> {
  return apiPatch<{ photoVersion: string; photoUrl: string }>(`/staff/${encodeURIComponent(staffId)}/photo`, { key })
}

async function removeStaffPhoto(staffId: string): Promise<void> {
  return apiDelete<void>(`/staff/${encodeURIComponent(staffId)}/photo`)
}

export const usersService = {
  startPhotoUpload,
  completePhotoUpload,
  removePhoto,
  startStaffPhotoUpload,
  completeStaffPhotoUpload,
  removeStaffPhoto,
  // User profile
  getUser,
  listUsers,
  sendInvitation,
  createUser,
  assignRole,
  getUserRoles,
  changeSchoolRole,
  endSchoolRole,
  listInvitations,
  getUserTimeline,
  updateUser,
  changeGlobalRole,
  deleteUser,

  // Preferences
  getPreferences,
  updatePreferences,

  // Avatar

  // Security
  getSecurityOverview,
  getActiveSessions,
  revokeSession,
  revokeAllSessions,
  getLoginHistory,
  listUserSessions,
  revokeUserSessions,
}
