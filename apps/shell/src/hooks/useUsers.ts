/**
 * useUsers Hooks
 *
 * React Query hooks for user management operations.
 * Follows the query key factory pattern used across the Shell.
 */

import { useEffect } from 'react'
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import type { AbacSchoolRole, UpdateRoleDto } from '@aibrains/shared-types'
import type { IdempotencyKeys } from '@edforge/api-client/idempotency'
import {
  assignRole,
  changeSchoolRole,
  createUser,
  endSchoolRole,
  getUser,
  getUserRoles,
  getSchoolRole,
  updateSchoolRole,
  getPermissionCatalog,
  getRoleDefaults,
  getUserTimeline,
  listInvitations,
  listUsers,
  listUsersPresenceSummary,
  listUserSessions,
  revokeUserSessions,
  sendInvitation,
  updateUser,
  changeGlobalRole,
  deleteUser,
  purgeUser,
  type CreateUserDto,
  type ListUsersParams,
  type UpdateUserDto,
  type UserResponseDto,
} from '@/services/users.service'
import type { ExtraConfig } from '@/lib/api'
import { accountCensus, COUNT_PAGE_CAP, COUNT_PARAMS, type AccountCensus } from '@/lib/users-access'
import type { GlobalRole } from '@edforge/types'

// ============================================================================
// QUERY KEY FACTORY
// ============================================================================

export const userKeys = {
  all: ['users'] as const,
  lists: () => [...userKeys.all, 'list'] as const,
  list: (params: ListUsersParams) => [...userKeys.lists(), params] as const,
  /** One server page of the list (S8-09), under `lists()` so every write that refreshes the list refreshes it. */
  page: (params: ListUsersParams) => [...userKeys.lists(), 'page', params] as const,
  detail: (userId: string) => [...userKeys.all, 'detail', userId] as const,
  roles: (userId: string) => [...userKeys.detail(userId), 'roles'] as const,
  schoolRole: (userId: string, schoolId: string) => [...userKeys.roles(userId), schoolId] as const,
  invitations: (userId: string) => [...userKeys.detail(userId), 'invitations'] as const,
  sessions: (userId: string) => [...userKeys.detail(userId), 'sessions'] as const,
  timeline: (userId: string) => [...userKeys.detail(userId), 'timeline'] as const,
}

const TIMELINE_PAGE_LIMIT = 20

/** The drawer shows school-role refusals in place, so the shell's generic 403 toast stays quiet. */
const REFUSAL_SHOWN: ExtraConfig = { meta: { gracefulDegradation: true } }

// ============================================================================
// QUERY HOOKS
// ============================================================================

/** Users page by page; every filter is applied by the server. A `partial` page means keep paging. */
export function useUsers(params: Omit<ListUsersParams, 'cursor'> = {}, enabled = true) {
  return useInfiniteQuery({
    queryKey: userKeys.list(params),
    queryFn: ({ pageParam }) => listUsers({ ...params, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => (lastPage.hasMore || lastPage.partial ? lastPage.lastEvaluatedKey : undefined),
    enabled,
    staleTime: 30 * 1000,
  })
}

/**
 * One page of users as the server pages it (S8-09): `limit` rows from
 * `cursor`, every filter applied by the server. The rows on show stay while
 * the next page loads. `next` is the cursor of the page after, when there is one.
 */
export function useUsersPage(params: ListUsersParams, enabled = true) {
  const query = useQuery({
    queryKey: userKeys.page(params),
    queryFn: () => listUsers(params),
    placeholderData: keepPreviousData,
    enabled,
    staleTime: 30 * 1000,
  })
  const page = query.data
  const next = page && (page.hasMore || page.partial) ? page.lastEvaluatedKey : undefined
  return { ...query, next }
}

/**
 * The pulse-band totals: reads the unfiltered list on, up to the page cap.
 * The unfiltered table shares this query, so one read serves both.
 */
export function useAccountCensus(enabled = true): AccountCensus {
  const { data, hasNextPage, isFetchingNextPage, isError, fetchNextPage } = useUsers(COUNT_PARAMS, enabled)
  const loaded = data?.pages.length ?? 0
  useEffect(() => {
    if (enabled && hasNextPage && !isFetchingNextPage && !isError && loaded < COUNT_PAGE_CAP) void fetchNextPage()
  }, [enabled, hasNextPage, isFetchingNextPage, isError, loaded, fetchNextPage])
  return isError ? { kind: 'unavailable' } : accountCensus(data?.pages)
}

export interface PresenceSummaryItem {
  userId: string
  lastSeenAt?: string
  band?: 'today' | 'week' | 'older' | 'never'
  coarse?: boolean
}

/** Presence summary (`GET /users/summary?view=presence`); returns empty map gracefully when 403/404. */
export function usePresenceSummary(enabled = true) {
  return useQuery<Map<string, PresenceSummaryItem>>({
    queryKey: [...userKeys.all, 'presence-summary'] as const,
    queryFn: async () => {
      try {
        const res = await listUsersPresenceSummary()
        return new Map(res.items.map((i) => [i.userId, i]))
      } catch {
        return new Map()
      }
    },
    enabled,
    staleTime: 60 * 1000,
    retry: false,
  })
}

/** One person (`GET /users/:id`); their account status comes from the server. */
export function useUser(userId: string) {
  return useQuery({
    queryKey: userKeys.detail(userId),
    queryFn: () => getUser(userId),
    staleTime: 30 * 1000,
  })
}

export function useUserRoles(userId: string) {
  return useQuery({
    queryKey: userKeys.roles(userId),
    queryFn: () => getUserRoles(userId),
    staleTime: 30 * 1000,
  })
}

export function useSchoolRole(userId: string, schoolId: string) {
  return useQuery({
    queryKey: userKeys.schoolRole(userId, schoolId),
    queryFn: () => getSchoolRole(userId, schoolId),
    staleTime: 30 * 1000,
  })
}

/** The server's default permissions per school role and its permission catalog, for the roles matrix. */
export function useRoleMatrix(userId: string | undefined) {
  const defaults = useQuery({ queryKey: ['roles', 'defaults'], queryFn: getRoleDefaults, staleTime: 60 * 60 * 1000 })
  const catalog = useQuery({
    queryKey: ['roles', 'catalog'],
    queryFn: () => getPermissionCatalog(userId as string),
    enabled: !!userId,
    staleTime: 60 * 60 * 1000,
  })
  return { defaults, catalog }
}

export function useUserInvitations(userId: string) {
  return useQuery({
    queryKey: userKeys.invitations(userId),
    queryFn: () => listInvitations(userId),
    staleTime: 30 * 1000,
  })
}

export function useUserSessions(userId: string) {
  return useQuery({
    queryKey: userKeys.sessions(userId),
    queryFn: () => listUserSessions(userId),
    staleTime: 30 * 1000,
  })
}

/** The access timeline page by page; a page may hold fewer entries than asked while `hasMore`. */
export function useUserTimeline(userId: string) {
  return useInfiniteQuery({
    queryKey: userKeys.timeline(userId),
    queryFn: ({ pageParam }) => getUserTimeline(userId, { limit: TIMELINE_PAGE_LIMIT, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.lastEvaluatedKey : undefined),
    staleTime: 30 * 1000,
  })
}

// ============================================================================
// MUTATION HOOKS
// ============================================================================

export interface InvitePersonInput {
  person: CreateUserDto
  schoolRole?: { schoolId: string; role: AbacSchoolRole }
}

/** The person exists once `POST /users` answers, so a school role refused after it comes back as `roleError`. */
export interface InvitePersonResult {
  user: UserResponseDto
  roleError?: unknown
}

/**
 * Creates the account (the server emails the invite), then gives the school
 * role. The create sends its body's Idempotency-Key from `keys`, settled once
 * answered, so a retry after a lost answer replays the first create.
 */
export function useInvitePerson(keys: IdempotencyKeys) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ person, schoolRole }: InvitePersonInput): Promise<InvitePersonResult> => {
      let user: UserResponseDto
      try {
        user = await createUser(person, { idempotencyKey: keys.keyFor(person) })
      } catch (err) {
        keys.settle(person, err)
        throw err
      }
      keys.settle(person)
      if (!schoolRole) return { user }
      try {
        await assignRole(user.userId, schoolRole, REFUSAL_SHOWN)
        return { user }
      } catch (roleError) {
        return { user, roleError }
      }
    },
    onSuccess: ({ user }) => {
      queryClient.setQueryData(userKeys.detail(user.userId), user)
      void queryClient.invalidateQueries({ queryKey: userKeys.lists() })
    },
  })
}

/** Toasts are the caller's: they name the person and map the refusals. */
export function useSendInvitation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (userId: string) => sendInvitation(userId),
    onSettled: () => queryClient.invalidateQueries({ queryKey: userKeys.all }),
  })
}

/** Toasts are the caller's: the answer's `sessionsRevoked` says whether the person was signed out. */
export function useChangeGlobalRole() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ userId, newRole }: { userId: string; newRole: GlobalRole }) =>
      changeGlobalRole(userId, newRole),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: userKeys.all }),
  })
}

/** Disable (`inactive`) or Enable (`active`). Toasts are the caller's: refusals show in place. */
export function useUpdateUserStatus() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ userId, status }: { userId: string; status: UpdateUserDto['status'] }) =>
      updateUser(userId, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: userKeys.all }),
  })
}

/** School-role writes. Each refreshes the list, the counts and the person; refusals are the caller's. */
export function useAssignSchoolRole() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ userId, schoolId, role }: { userId: string; schoolId: string; role: AbacSchoolRole }) =>
      assignRole(userId, { schoolId, role }, REFUSAL_SHOWN),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: userKeys.all }),
  })
}

export function useChangeSchoolRole() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ userId, schoolId, newRole }: { userId: string; schoolId: string; newRole: AbacSchoolRole }) =>
      changeSchoolRole(userId, schoolId, newRole, REFUSAL_SHOWN),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: userKeys.all }),
  })
}

export function useUpdateSchoolRole() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ userId, schoolId, data }: { userId: string; schoolId: string; data: UpdateRoleDto }) =>
      updateSchoolRole(userId, schoolId, data, REFUSAL_SHOWN),
    onSuccess: (_, { userId }) => queryClient.invalidateQueries({ queryKey: userKeys.roles(userId) }),
  })
}

export function useEndSchoolRole() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ userId, schoolId, reason }: { userId: string; schoolId: string; reason: string }) =>
      endSchoolRole(userId, schoolId, reason, REFUSAL_SHOWN),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: userKeys.all }),
  })
}

export function useRevokeUserSessions() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (userId: string) => revokeUserSessions(userId),
    onSuccess: (_data, userId) => queryClient.invalidateQueries({ queryKey: userKeys.detail(userId) }),
  })
}

/** Toasts are the caller's: refusals show in place. */
export function usePurgeUser() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (userId: string) => purgeUser(userId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: userKeys.all }),
  })
}

export function useDeleteUser() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (userId: string) => deleteUser(userId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: userKeys.all }),
  })
}
