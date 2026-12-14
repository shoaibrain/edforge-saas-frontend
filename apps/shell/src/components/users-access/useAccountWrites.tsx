/**
 * Users & Access writes: a refusal shown in place inside a dialog or as a
 * toast outside one, and Enable, which needs no dialog. A stale read never
 * shows as an error: it reloads the person and says so.
 */

import { useCallback, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import { RequestIdRef, readRequestId, showErrorToast } from '@/components/RequestIdRef'
import { readApiError } from '@edforge/api-client/errors'
import { InlineAlert, onVersionConflict } from '@edforge/ui'
import { useUpdateUserStatus, userKeys } from '@/hooks/useUsers'
import { accessRefusal, firstNameOf, personName, type Refusal, type RefusalTone, type Translate } from '@/lib/users-access'
import type { UserResponseDto } from '@/services/users.service'

type Person = Pick<UserResponseDto, 'userId' | 'firstName' | 'lastName' | 'email'>

const personKeys = (userId: string) => [userKeys.detail(userId), userKeys.lists()]

export interface AccessRefusalOptions {
  person: Person
  t: Translate
  /** After a reload the dialog's choices are stale, so it closes. */
  onReloaded: () => void
  /** The copy for a 404, when it means the thing changed has already gone and a reload shows that. */
  goneKey?: string
}

export function useAccessRefusal({ person, t, onReloaded, goneKey }: AccessRefusalOptions) {
  const queryClient = useQueryClient()
  const [shown, setShown] = useState<(Pick<Refusal, 'text' | 'tone'> & { requestId?: string }) | null>(null)
  const fail = (err: unknown) => {
    const refusal = accessRefusal(err, t, firstNameOf(person))
    const reload = refusal?.tone === 'info' ? refusal.text : goneKey && readApiError(err).status === 404 ? t(goneKey) : null
    if (reload) {
      void onVersionConflict(queryClient, personKeys(person.userId), reload)
      onReloaded()
      return
    }
    const base = refusal ?? { text: serverErrorMessage(err, t), tone: 'danger' as const }
    setShown({ ...base, requestId: readRequestId(err) })
  }
  const alert = shown && (
    <InlineAlert variant={shown.tone}>
      <div className="flex flex-col gap-1">
        <span>{shown.text}</span>
        <RequestIdRef requestId={shown.requestId} />
      </div>
    </InlineAlert>
  )
  return { fail, alert, clear: () => setShown(null) }
}

const TOAST: Record<Exclude<RefusalTone, 'info'>, 'error' | 'warning'> = { danger: 'error', warning: 'warning' }

/** For writes made from a row or a button with no dialog of their own. */
export function useRefusalToast(t: Translate) {
  const queryClient = useQueryClient()
  return useCallback(
    (err: unknown, person: Person) => {
      const refusal = accessRefusal(err, t, firstNameOf(person))
      if (!refusal) showErrorToast(serverErrorMessage(err, t), err)
      else if (refusal.tone === 'info') void onVersionConflict(queryClient, personKeys(person.userId), refusal.text)
      else toast[TOAST[refusal.tone]](refusal.text)
    },
    [queryClient, t],
  )
}

/** Enable needs no confirming: it only lets the person sign in again. */
export function useEnableAccount(t: Translate) {
  const mutation = useUpdateUserStatus()
  const showRefusal = useRefusalToast(t)
  const enable = (person: Person) =>
    mutation.mutate(
      { userId: person.userId, status: 'active' },
      {
        onSuccess: () => toast.success(t('usersAccess.enable.done', { name: personName(person) })),
        onError: (err) => showRefusal(err, person),
      },
    )
  return { enable, enablingId: mutation.isPending ? mutation.variables?.userId : undefined }
}
