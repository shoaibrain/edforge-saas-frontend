/**
 * Cancel-invoice confirmation dialog. Built on @edforge/ui Modal (focus
 * trap, Esc/backdrop close, bottom sheet on phones); every close path is
 * blocked while the cancel request is in flight. Mounted conditionally by
 * the caller — it is always open while mounted.
 */

import { useState } from 'react'
import { AlertTriangle, Loader2, X } from 'lucide-react'
import { Button, Modal, ModalFooter } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'

export interface CancelInvoiceDialogProps {
  invoiceNumber: string
  isPending: boolean
  onConfirm: (reason: string) => void
  onClose: () => void
}

export function CancelInvoiceDialog({
  invoiceNumber,
  isPending,
  onConfirm,
  onClose,
}: CancelInvoiceDialogProps) {
  const { t } = useTranslation('payments')
  const [reason, setReason] = useState('')

  return (
    <Modal
      open
      onClose={onClose}
      closeDisabled={isPending}
      size="sm"
      className="print:hidden"
      title={t('invoices.cancelTitle', { invoiceNumber })}
      description={
        <>
          {t('invoices.cancelDescriptionPrefix')}{' '}
          <span className="font-semibold text-[rgb(var(--state-danger-fg))]">
            {t('invoices.irreversible')}
          </span>
          . {t('invoices.cancelDescriptionSuffix')}
        </>
      }
      icon={
        <div className="p-2 rounded-full bg-[rgb(var(--state-danger-bg)/0.18)]">
          <AlertTriangle className="w-5 h-5 text-[rgb(var(--state-danger-fg))]" />
        </div>
      }
    >
      <label
        htmlFor="cancel-invoice-reason"
        className="block text-sm font-medium text-[rgb(var(--text-secondary))] mb-1"
      >
        {t('invoices.cancelReason')}
      </label>
      <textarea
        id="cancel-invoice-reason"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder={t('invoices.cancelReasonPlaceholder')}
        rows={3}
        className="w-full px-3 py-2 text-sm border border-[rgb(var(--border-primary))] rounded-lg bg-[rgb(var(--background-primary))] text-[rgb(var(--text-primary))] resize-none focus:outline-none focus:ring-2 focus:ring-[rgb(var(--border-focus)/0.35)]"
        autoFocus
      />

      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={isPending}>
          {t('invoices.keepInvoice')}
        </Button>
        <Button
          onClick={() => onConfirm(reason.trim())}
          disabled={isPending || !reason.trim()}
          className="bg-[rgb(var(--action-danger-bg))] hover:brightness-95 text-[rgb(var(--action-primary-fg))]"
        >
          {isPending ? (
            <Loader2 className="w-4 h-4 animate-spin me-1.5" />
          ) : (
            <X className="w-4 h-4 me-1.5" />
          )}
          {t('invoices.cancelInvoice')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
