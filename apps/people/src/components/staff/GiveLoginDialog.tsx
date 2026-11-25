/**
 * Give a staff member a login. The server links the workspace's account that
 * has their email, or makes one and emails the invite; the school roles of
 * their current assignments come with it. Refusals show in place.
 */

import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { Button, Modal, ModalFooter } from '@edforge/ui'
import type { StaffResponseDto } from '@aibrains/shared-types'
import { useGiveLogin } from '../../hooks'
import { useStaffRefusal } from './useStaffRefusal'

export interface GiveLoginDialogProps {
  staff: Pick<StaffResponseDto, 'staffId' | 'firstName' | 'lastSurname' | 'email'>
  onClose: () => void
}

export function GiveLoginDialog({ staff, onClose }: GiveLoginDialogProps) {
  const { t } = useTranslation('people')
  const mutation = useGiveLogin()
  const { fail, alert, clear } = useStaffRefusal({ staff, onReloaded: onClose })
  const name = `${staff.firstName} ${staff.lastSurname}`

  const submit = () => {
    clear()
    mutation.mutate(staff.staffId, {
      onSuccess: ({ outcome, accessStatus }) => {
        if (outcome === 'created') {
          toast.success(t('giveLogin.done.created', { name }), { description: t('giveLogin.done.createdNote', { email: staff.email }) })
        } else if (accessStatus === 'disabled') {
          toast.warning(t('giveLogin.done.linked', { name }), { description: t('giveLogin.done.linkedDisabled') })
        } else {
          toast.success(t('giveLogin.done.linked', { name }), { description: t('giveLogin.done.linkedNote') })
        }
        onClose()
      },
      onError: fail,
    })
  }

  return (
    <Modal
      open
      onClose={() => !mutation.isPending && onClose()}
      title={t('giveLogin.title', { name })}
      description={t('giveLogin.body', { email: staff.email })}
      size="md"
    >
      <div className="flex flex-col gap-3">
        <p className="text-sm text-[rgb(var(--text-secondary))]">{t('giveLogin.roles')}</p>
        {alert}
      </div>
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>{t('actions.cancel')}</Button>
        <Button onClick={submit} isLoading={mutation.isPending}>{t('giveLogin.submit')}</Button>
      </ModalFooter>
    </Modal>
  )
}
