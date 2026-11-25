import { Button, Modal, ModalFooter } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'

interface ConfirmDeleteModalProps {
  open: boolean
  title: string
  /** Says what is removed and, when it is a delete, that it can't be undone. */
  message: string
  /** The confirm button's label; Delete by default. */
  confirmLabel?: string
  isPending?: boolean
  onCancel: () => void
  onConfirm: () => void
}

export function ConfirmDeleteModal({ open, title, message, confirmLabel, isPending, onCancel, onConfirm }: ConfirmDeleteModalProps) {
  const { t } = useTranslation('settings')
  return (
    <Modal open={open} onClose={onCancel} title={title} size="sm">
      <p className="text-sm text-[rgb(var(--text-secondary))]">{message}</p>
      <ModalFooter>
        <Button variant="ghost" onClick={onCancel}>{t('common.cancel')}</Button>
        <Button variant="danger" isLoading={isPending} onClick={onConfirm}>{confirmLabel ?? t('common.delete')}</Button>
      </ModalFooter>
    </Modal>
  )
}
