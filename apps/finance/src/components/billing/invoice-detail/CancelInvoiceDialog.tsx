/**
 * Cancel-invoice confirmation dialog, used by the invoice list and the invoice
 * page.
 *
 * An invoice that still holds payments cannot be cancelled here (D-2): the
 * dialog names the amount held, links to those payments, and keeps the cancel
 * button disabled. Void or refund the payments first.
 */

import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'
import { Button, Field, Modal, ModalFooter, Textarea } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'

/** Longest status-change reason the server accepts. */
const STATUS_CHANGE_REASON_MAX = 500

export interface CancelInvoiceDialogProps {
  invoiceNumber: string
  invoiceId: string
  /** Money the invoice holds; above zero, cancelling is refused. */
  amountPaid: number
  /** The payments holding it, when the caller has them (the invoice page). */
  heldPayments?: ReadonlyArray<{ id: string; receiptNumber: string | null; applied: number }>
  /** The caller is still fetching those payments: say so, rather than link to the invoice. */
  heldPaymentsLoading?: boolean
  format: (amount: number) => string
  isPending: boolean
  /** Cancelling an overdue invoice is a concession; others see why they cannot. */
  approverOnly?: boolean
  /** The office asks the principal, and nothing changes until they approve. */
  asks?: { approver: string; amount: string; student: string }
  onConfirm: (reason: string) => void
  onClose: () => void
}

export function CancelInvoiceDialog({
  invoiceNumber,
  invoiceId,
  amountPaid,
  heldPayments,
  heldPaymentsLoading = false,
  format,
  isPending,
  approverOnly = false,
  asks,
  onConfirm,
  onClose,
}: CancelInvoiceDialogProps) {
  const { t } = useTranslation('payments')
  const [reason, setReason] = useState('')
  const holdsPayments = amountPaid > 0.005
  const trimmed = reason.trim()
  const tooLong = trimmed.length > STATUS_CHANGE_REASON_MAX

  return (
    <Modal
      open
      presentation="auto"
      size="sm"
      onClose={() => !isPending && onClose()}
      closeDisabled={isPending}
      title={t(asks ? 'invoicePage.askVoidTitle' : 'invoices.cancelTitle', { invoiceNumber })}
      className="print:hidden"
    >
      <div className="space-y-4">
        <p className="text-sm text-[rgb(var(--text-secondary))]">
          {asks ? (
            t('invoicePage.askVoidDetail', asks)
          ) : (
            <>
              {t('invoices.cancelDescriptionPrefix')}{' '}
              <span className="font-semibold text-[rgb(var(--state-danger-fg))]">{t('invoices.irreversible')}</span>
              . {t('invoices.cancelDescriptionSuffix')}
            </>
          )}
        </p>

        {approverOnly && !holdsPayments && (
          <p role="alert" className="text-sm text-[rgb(var(--state-warning-fg))]">
            {t('financeErrors.approverRequiredFor.cancel_overdue')}
          </p>
        )}
        {holdsPayments ? (
          <div role="alert" className="text-sm text-[rgb(var(--text-primary))]">
            <p className="text-[rgb(var(--state-danger-fg))]">{t('invoices.cancelHeldPayments', { amount: format(amountPaid) })}</p>
            {heldPaymentsLoading ? (
              <p className="mt-2 text-[rgb(var(--text-secondary))]">{t('invoices.cancelHeldPaymentsLoading')}</p>
            ) : heldPayments && heldPayments.length > 0 ? (
              <ul className="mt-2 space-y-1">
                {heldPayments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3">
                    <Link
                      to="/payments/$paymentId/receipt"
                      params={{ paymentId: p.id }}
                      search={{ invoiceId }}
                      className="font-semibold underline underline-offset-4"
                    >
                      {p.receiptNumber ?? t('invoices.cancelHeldPaymentNoReceipt')}
                    </Link>
                    <span className="tabular-nums">{format(p.applied)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <Link
                to="/invoices/$invoiceId"
                params={{ invoiceId }}
                className="mt-2 inline-block font-semibold underline underline-offset-4"
              >
                {t('invoices.cancelHeldPaymentsOpen')}
              </Link>
            )}
          </div>
        ) : (
          <Field
            controlId="cancel-invoice-reason"
            label={t('invoices.cancelReason')}
            required
            helperText={t('invoices.cancelReasonCount', { count: trimmed.length, max: STATUS_CHANGE_REASON_MAX })}
          >
            <Textarea
              rows={3}
              aria-invalid={tooLong || undefined}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('invoices.cancelReasonPlaceholder')}
              autoFocus
            />
          </Field>
        )}
      </div>
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={isPending}>
          {t('invoices.keepInvoice')}
        </Button>
        <Button
          variant="danger"
          onClick={() => onConfirm(trimmed)}
          disabled={holdsPayments || approverOnly || isPending || !trimmed || tooLong}
        >
          {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />}
          {t(asks ? 'invoicePage.askVoidConfirm' : 'invoices.cancelInvoice')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
