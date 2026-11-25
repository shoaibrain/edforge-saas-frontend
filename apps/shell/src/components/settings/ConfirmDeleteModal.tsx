import { Button, Modal, ModalFooter } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'

interface ConfirmDeleteModalProps {
  open: boolean
  title: string
  /** Says what is removed and that it can't be undone. */
  message: string
  isPending?: boolean
  onCancel: () => void
  onConfirm: () => void
}

export function ConfirmDeleteModal({ open, title, message, isPending, onCancel, onConfirm }: ConfirmDeleteModalProps) {
  const { t } = useTranslation('settings')
  return (
    <Modal open={open} onClose={onCancel} title={title} size="sm">
      <p className="text-sm text-[rgb(var(--text-secondary))]">{message}</p>
      <ModalFooter>
        <Button variant="ghost" onClick={onCancel}>{t('common.cancel')}</Button>
        <Button variant="danger" isLoading={isPending} onClick={onConfirm}>{t('common.delete')}</Button>
      </ModalFooter>
    </Modal>
  )
}
