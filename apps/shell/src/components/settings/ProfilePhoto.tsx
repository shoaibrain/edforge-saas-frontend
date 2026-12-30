/**
 * Your profile's photo (#1628 R4B-6): the uploaded photo, read with the
 * token in its 96px copy, else the generated picture others see for the
 * person (a student's seeded by their student record), else their initials
 * (R-63); Change photo picks a JPEG, PNG or WebP up
 * to 2 MB, and Remove photo takes it away. Someone on the staff has two
 * records, their sign-in and their staff record, and the staff list, their
 * page and messages read the staff one: a photo is saved to both, and removed
 * from both, before we say so. A student sees Add or Change
 * photo only where their school allows it at their age (A-1); otherwise the
 * control is not there at all, while Remove photo stays for a photo they have.
 */
import { useRef } from 'react'
import { toast } from 'sonner'
import { showErrorToast } from '@/components/RequestIdRef'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Button } from '@edforge/ui'
import { rowPhotoPath, useApiImage } from '@edforge/api-client/photos'
import { staffPhotoService } from '@/services/staff-photo.service'
import { usersService, type UserResponseDto } from '@/services/users.service'
import { userAvatarSrc } from '@/hooks/useCurrentUserAvatar'
import { useOwnPhotoUploadAllowed } from '@/hooks/useOwnPhotoUpload'
import { useStudentIdentity } from '@/hooks/useStudentIdentity'
import { useAuthStore } from '@/stores/auth.store'
import { PHOTO_TYPES, photoProblem, prepareForUpload, uploadPhoto } from '@/lib/settings/photo'
import { serverErrorMessage } from '@/lib/settings/server-errors'

export function ProfilePhoto({ profile, name }: { profile: UserResponseDto; name: string }) {
  const { t } = useTranslation('settings')
  const queryClient = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  const canUpload = useOwnPhotoUploadAllowed()
  const photo = useApiImage(rowPhotoPath(profile.photoUrl))
  const userId = useAuthStore((s) => s.user?.id)
  const { studentId } = useStudentIdentity()
  const { staffId } = profile
  // On a failure too: the staff record may have changed before the sign-in record's save failed.
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['user', profile.userId] })
    void queryClient.invalidateQueries({ queryKey: ['users'] })
    if (staffId) for (const key of ['staff', 'people']) void queryClient.invalidateQueries({ queryKey: [key] })
  }

  const upload = useMutation({
    mutationFn: async (file: File) => {
      const prepared = await prepareForUpload(file)
      const prepare = async () => prepared
      if (staffId)
        await uploadPhoto(prepared, {
          prepare,
          start: (body) => staffPhotoService.start(staffId, body),
          complete: (key) => staffPhotoService.complete(staffId, key),
        })
      return uploadPhoto(prepared, {
        prepare,
        start: (body) => usersService.startPhotoUpload(profile.userId, body),
        complete: (key) => usersService.completePhotoUpload(profile.userId, key),
      })
    },
    onSettled: refresh,
    onSuccess: () => void toast.success(t('account.page.photo.saved')),
    onError: (err: unknown) => showErrorToast(serverErrorMessage(err, t), err),
  })
  const remove = useMutation({
    mutationFn: async () => {
      if (staffId) await staffPhotoService.remove(staffId)
      return usersService.removePhoto(profile.userId)
    },
    onSettled: refresh,
    onSuccess: () => void toast.success(t('account.page.photo.removed')),
    onError: (err: unknown) => showErrorToast(serverErrorMessage(err, t), err),
  })

  const pick = (file: File | undefined) => {
    if (!file) return
    const problem = photoProblem(file)
    if (problem) return void toast.error(t(`account.page.photo.${problem}`))
    upload.mutate(file)
  }

  const busy = upload.isPending || remove.isPending
  const has = !!profile.photoUrl
  return (
    <div className="flex flex-col items-start gap-2">
      <Avatar decorative size="xl" shape="circle" src={photo ?? userAvatarSrc(profile, userId, studentId)} name={name} alt="" />
      {(canUpload || has) && (
        <span className="flex flex-wrap gap-1">
          {canUpload && (
            <Button variant="ghost" size="sm" onClick={() => input.current?.click()} isLoading={upload.isPending} disabled={busy}>
              {has ? t('account.page.photo.change') : t('account.page.photo.add')}
            </Button>
          )}
          {has && (
            <Button variant="ghost" size="sm" className="text-[rgb(var(--state-danger-fg))]" onClick={() => remove.mutate()} isLoading={remove.isPending} disabled={busy}>
              {t('account.page.photo.remove')}
            </Button>
          )}
        </span>
      )}
      {canUpload && (
        <input
          ref={input}
          type="file"
          accept={PHOTO_TYPES.join(',')}
          className="sr-only"
          tabIndex={-1}
          aria-label={has ? t('account.page.photo.change') : t('account.page.photo.add')}
          onChange={(e) => {
            pick(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      )}
    </div>
  )
}
