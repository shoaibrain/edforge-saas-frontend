import { useQuery } from '@tanstack/react-query'
import { personPicture } from '@edforge/ui/avatar'
import { useAuthStore } from '../stores/auth.store'
import { usersService, type UserResponseDto } from '../services/users.service'
import { useApiImage } from './useApiImage'

/** The signed-in user's profile, under the same query key the account settings page reads. */
export function useCurrentUserProfile() {
  const userId = useAuthStore((s) => s.user?.id)
  return useQuery<UserResponseDto>({
    queryKey: ['user', userId],
    queryFn: () => usersService.getUser(userId!),
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
  })
}

export function useCurrentUserAvatar(): string | undefined {
  const userId = useAuthStore((s) => s.user?.id)
  const { data, isPending, isError } = useCurrentUserProfile()
  const photo = useApiImage(data?.photoUrl)
  if (!userId || (isPending && !isError)) return undefined
  return photo ?? userAvatarSrc(data, userId)
}

export function userAvatarSrc(
  profile: Pick<UserResponseDto, 'avatarUrl' | 'staffId' | 'userId'> | undefined,
  fallbackUserId?: string,
): string | undefined {
  return profile?.staffId
    ? personPicture('staff', profile.staffId, profile.avatarUrl)
    : personPicture('user', profile?.userId || fallbackUserId, profile?.avatarUrl)
}
