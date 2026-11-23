/**
 * useUsers Hooks
 *
 * React Query hooks for user management operations.
 * Follows the query key factory pattern used across the Shell.
 */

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
  updateUser,
  changeGlobalRole,
  deleteUser,
  type ListUsersParams,
  type UpdateUserDto,
} from '@/services/users.service'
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

/** Users page by page; `search`, `globalRole` and `status` are applied by the server. */
export function useUsers(params: Omit<ListUsersParams, 'cursor'> = {}, enabled = true) {
  return useInfiniteQuery({
    queryKey: userKeys.list(params),
    queryFn: ({ pageParam }) => listUsers({ ...params, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.lastEvaluatedKey : undefined),
    enabled,
    staleTime: 30 * 1000,
  })
}

// ============================================================================
// MUTATION HOOKS
// ============================================================================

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
      toast.success(`User status changed to ${variables.status}`)
    },
    onError: (error: any) => {
      toast.error(error?.message || 'Failed to update user status')
    },
  })
}

export function useDeleteUser() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (userId: string) => deleteUser(userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: userKeys.all })
      toast.success('User deleted successfully')
    },
    onError: (error: any) => {
      toast.error(error?.message || 'Failed to delete user')
    },
  })
}
