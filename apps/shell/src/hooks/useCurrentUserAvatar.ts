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
  const photo = useApiImage(rowPhotoPath(data?.photoUrl))
  if (!userId || (isPending && !isError)) return undefined
  return photo ?? userAvatarSrc(data, userId)
}

const API_PHOTO_PATH = /^\/(users|staff)\/[^/?#]+\/photo(\?|$)/

/**
 * The 96px copy of a photo the API serves (`/users/{id}/photo?v=…`), for the
 * avatars in rows, menus and the dock: `?size=96`, which falls back to the
 * full photo when there is no copy. Only the API's own photo paths change; an
 * absolute or signed URL is returned as it came, since a new query part would
 * break its signature.
 */
export function rowPhotoPath(path: string | null | undefined): string | undefined {
  if (!path) return undefined
  if (!API_PHOTO_PATH.test(path)) return path
  const [base, query = ''] = path.split('?')
  const params = new URLSearchParams(query)
  params.set('size', '96')
  return `${base}?${params.toString()}`
}

export function userAvatarSrc(
  profile: Pick<UserResponseDto, 'avatarUrl' | 'staffId' | 'userId'> | undefined,
  fallbackUserId?: string,
): string | undefined {
  return profile?.staffId
    ? personPicture('staff', profile.staffId, profile.avatarUrl)
    : personPicture('user', profile?.userId || fallbackUserId, profile?.avatarUrl)
}
