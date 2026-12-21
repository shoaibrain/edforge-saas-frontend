import { useQuery } from '@tanstack/react-query'
import { personPicture } from '@edforge/ui/avatar'
import { rowPhotoPath, useApiImage } from '@edforge/api-client/photos'
import { useAuthStore } from '../stores/auth.store'
import { usersService, type UserResponseDto } from '../services/users.service'
import { useStudentIdentity } from './useStudentIdentity'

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
  const { studentId } = useStudentIdentity()
  const photo = useApiImage(rowPhotoPath(data?.photoUrl))
  if (!userId || (isPending && !isError)) return undefined
  return photo ?? userAvatarSrc(data, userId, studentId)
}

/**
 * The signed-in person's generated picture, seeded as others see them: by
 * their staff record, else (a student) by their student record, else by
 * their user id.
 */
export function userAvatarSrc(
  profile: Pick<UserResponseDto, 'avatarUrl' | 'staffId' | 'userId'> | undefined,
  fallbackUserId?: string,
  studentId?: string | null,
): string | undefined {
  if (profile?.staffId) return personPicture('staff', profile.staffId, profile.avatarUrl)
  if (studentId) return personPicture('student', studentId, profile?.avatarUrl)
  return personPicture('user', profile?.userId || fallbackUserId, profile?.avatarUrl)
}
