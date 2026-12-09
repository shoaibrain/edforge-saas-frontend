import { useQuery } from '@tanstack/react-query'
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

/**
 * The signed-in user's own picture if they set one (an uploaded photo, read
 * with the token, R4B-6; else an older avatar link); otherwise undefined and
 * the avatar shows initials, like every other person in the app (#752 UI-06).
 */
export function useCurrentUserAvatar(): string | undefined {
  const userId = useAuthStore((s) => s.user?.id)
  const { data, isPending, isError } = useCurrentUserProfile()
  const photo = useApiImage(data?.photoUrl)
  if (!userId || (isPending && !isError)) return undefined
  return photo ?? userAvatarSrc(data)
}

export function userAvatarSrc(profile: Pick<UserResponseDto, 'avatarUrl'> | undefined): string | undefined {
  return profile?.avatarUrl || undefined
}
