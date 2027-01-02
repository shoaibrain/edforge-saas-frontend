/**
 * Account dialogs shared by the row's "More actions" and the person drawer:
 * change the global role (the person is signed out everywhere), disable, and
 * delete an account that never signed in. Refusals show in place.
 */

import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { apiDelete } from '@/lib/api'
import { Button, InlineAlert, Modal, ModalFooter, RadioGroup } from '@edforge/ui'
import type { GlobalRole } from '@edforge/types'
import { useChangeGlobalRole, useDeleteUser, userKeys, useUpdateUserStatus } from '@/hooks/useUsers'
import { GLOBAL_ROLE_CHOICES, firstNameOf, personName, type Translate } from '@/lib/users-access'
import type { UserResponseDto } from '@/services/users.service'
import { useAccessRefusal } from './useAccountWrites'

type Person = Pick<UserResponseDto, 'userId' | 'firstName' | 'lastName' | 'email'>

export function ChangeRoleModal({ user, t, onClose }: { user: Person & Pick<UserResponseDto, 'globalRole'>; t: Translate; onClose: () => void }) {
  const [role, setRole] = useState<GlobalRole>(user.globalRole === 'TenantAdmin' ? 'StandardUser' : 'TenantAdmin')
  const mutation = useChangeGlobalRole()
  const { fail, alert, clear } = useAccessRefusal({ person: user, t, onReloaded: onClose })
  const firstName = firstNameOf(user)

  const submit = () => {
    clear()
    mutation.mutate(
      { userId: user.userId, newRole: role },
      {
        onSuccess: ({ sessionsRevoked }) => {
          const done = t(`usersAccess.roleChange.done.${role}`, { name: firstName })
          if (sessionsRevoked > 0) toast.success(done, { description: t('usersAccess.roleChange.signedOut', { count: sessionsRevoked }) })
          else toast.success(done)
          onClose()
        },
        onError: fail,
      },
    )
  }

  return (
    <Modal presentation="auto"
      open
      onClose={() => !mutation.isPending && onClose()}
      title={t('usersAccess.roleChange.title', { name: personName(user) })}
      description={t('usersAccess.roleChange.intro')}
      size="lg"
    >
      <div className="flex flex-col gap-4">
        <RadioGroup
          aria-label={t('usersAccess.col.globalRole')}
          variant="card"
          value={role}
          onChange={(v) => setRole(v as GlobalRole)}
          options={GLOBAL_ROLE_CHOICES.map((r) => ({
            value: r,
            label: (
              <>
                {t(`usersAccess.globalRole.${r}`)}{' '}
                {r === user.globalRole && <span className="font-normal text-[rgb(var(--text-secondary))]">{t('usersAccess.roleChange.now')}</span>}
              </>
            ),
            description: t(`usersAccess.globalRoleHelp.${r}`),
          }))}
        />
        <InlineAlert variant="warning">{t('usersAccess.roleChange.notice', { name: firstName })}</InlineAlert>
        {alert}
      </div>
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>{t('usersAccess.dialog.cancel')}</Button>
        <Button onClick={submit} disabled={role === user.globalRole} isLoading={mutation.isPending}>{t(`usersAccess.roleChange.submit.${role}`)}</Button>
      </ModalFooter>
    </Modal>
  )
}

/** Stops the sign-in and ends every session; records and roles stay. */
export function DisableAccountDialog({ person, t, onClose }: { person: Person; t: Translate; onClose: () => void }) {
  const mutation = useUpdateUserStatus()
  const { fail, alert, clear } = useAccessRefusal({ person, t, onReloaded: onClose })
  const name = personName(person)

  const disable = () => {
    clear()
    mutation.mutate(
      { userId: person.userId, status: 'inactive' },
      {
        onSuccess: () => {
          toast.success(t('usersAccess.disable.done', { name }))
          onClose()
        },
        onError: fail,
      },
    )
  }

  return (
    <Modal presentation="auto" open onClose={() => !mutation.isPending && onClose()} title={t('usersAccess.disable.title', { name })} description={t('usersAccess.disable.body')} size="md">
      {alert}
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>{t('usersAccess.dialog.cancel')}</Button>
        <Button variant="danger" onClick={disable} isLoading={mutation.isPending}>{t('usersAccess.disable.submit')}</Button>
      </ModalFooter>
    </Modal>
  )
}

/**
 * Only for an account that never signed in. `DELETE /users/:id` disables the
 * account and ends every school role; the row stays, shown as disabled.
 * With `purge` the account and its sign-in are deleted for good.
 */
export function DeleteAccountDialog({ person, t, onClose, purge, onRemoved }: { person: Person; t: Translate; onClose: () => void; purge?: boolean; onRemoved?: () => void }) {
  const softDelete = useDeleteUser()
  const queryClient = useQueryClient()
  const purgeMutation = useMutation({
    mutationFn: (userId: string) => apiDelete<void>(`/users/${userId}?purge=true`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: userKeys.all }),
  })
  const mutation = purge ? purgeMutation : softDelete
  const { fail, alert, clear } = useAccessRefusal({ person, t, onReloaded: onClose })
  const name = personName(person)
  const copy = purge ? 'usersAccess.remove' : 'usersAccess.delete'

  const remove = () => {
    clear()
    mutation.mutate(person.userId, {
      onSuccess: () => {
        toast.success(t(`${copy}.done`, { name }))
        onClose()
        onRemoved?.()
      },
      onError: fail,
    })
  }

  return (
    <Modal presentation="auto" open onClose={() => !mutation.isPending && onClose()} title={t(`${copy}.title`, { name })} description={t(`${copy}.body`)} size="md">
      {alert}
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>{t('usersAccess.dialog.cancel')}</Button>
        <Button variant="danger" onClick={remove} isLoading={mutation.isPending}>{t(`${copy}.submit`)}</Button>
      </ModalFooter>
    </Modal>
  )
}
