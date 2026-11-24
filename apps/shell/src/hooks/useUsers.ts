/**
 * useUsers Hooks
 *
 * React Query hooks for user management operations.
 * Follows the query key factory pattern used across the Shell.
 */

import { useEffect } from 'react'
import { readApiError } from '@edforge/api-client'
import { i18n } from '@edforge/i18n'
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  listUsers,
  sendInvitation,
  updateUser,
  changeGlobalRole,
  deleteUser,
  type ListUsersParams,
  type UpdateUserDto,
} from '@/services/users.service'
import { accountCensus, COUNT_PAGE_CAP, COUNT_PARAMS, type AccountCensus } from '@/lib/users-access'
import type { GlobalRole } from '@edforge/types'

// ============================================================================
// QUERY KEY FACTORY
// ============================================================================

export const userKeys = {
  all: ['users'] as const,
  lists: () => [...userKeys.all, 'list'] as const,
  list: (params: ListUsersParams) => [...userKeys.lists(), params] as const,
}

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

// ============================================================================
// MUTATION HOOKS
// ============================================================================

/** Toasts are the caller's: they name the person and map the refusals. */
export function useSendInvitation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (userId: string) => sendInvitation(userId),
    onSettled: () => queryClient.invalidateQueries({ queryKey: userKeys.all }),
  })
}

export function useChangeGlobalRole() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ userId, newRole }: { userId: string; newRole: GlobalRole }) =>
      changeGlobalRole(userId, newRole),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: userKeys.all })
      toast.success(i18n.t(data.sessionsRevoked > 0 ? 'settings:people.role.changedSignedOut' : 'settings:people.role.changed'))
    },
    onError: (error: unknown) => {
      toast.error(readApiError(error).message)
    },
  })
}

export function useUpdateUserStatus() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ userId, status }: { userId: string; status: UpdateUserDto['status'] }) =>
      updateUser(userId, { status }),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: userKeys.all })
      toast.success(i18n.t(`settings:usersAccess.toast.status.${variables.status}`))
    },
    onError: (error: unknown) => {
      toast.error(readApiError(error).message)
    },
  })
}

export function useDeleteUser() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (userId: string) => deleteUser(userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: userKeys.all })
      toast.success(i18n.t('settings:usersAccess.toast.deleted'))
    },
    onError: (error: unknown) => {
      toast.error(readApiError(error).message)
    },
  })
}
