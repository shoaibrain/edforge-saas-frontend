import { useQuery } from '@tanstack/react-query'
import { avatarUrl } from '@edforge/ui/avatar'
import { useAuthStore } from '../stores/auth.store'
import { usersService, type UserResponseDto } from '../services/users.service'

/** The signed-in user's profile, under the same query key the account settings page reads. */
export function useCurrentUserProfile() {
  const userId = useAuthStore((s) => s.user?.id)
  return useQuery<UserResponseDto>({
    queryKey: ['user', userId],
    queryFn: () => usersService.getUser(userId!),
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  })
}

/**
 * The signed-in user's picture: their own `avatarUrl` if set, else the one
 * generated for their linked staff record (so the header matches the staff
 * roster), else for their user id. Undefined while the profile loads, so the
 * header does not swap pictures once it arrives.
 */
export function useCurrentUserAvatar(): string | undefined {
  const userId = useAuthStore((s) => s.user?.id)
  const { data, isPending, isError } = useCurrentUserProfile()
  if (!userId || (isPending && !isError)) return undefined
  return userAvatarSrc(data, userId)
}

export function userAvatarSrc(
  profile: Pick<UserResponseDto, 'avatarUrl' | 'staffId' | 'userId'> | undefined,
  fallbackUserId?: string,
): string | undefined {
  return profile?.avatarUrl || avatarUrl('user', profile?.staffId || profile?.userId || fallbackUserId)
}
