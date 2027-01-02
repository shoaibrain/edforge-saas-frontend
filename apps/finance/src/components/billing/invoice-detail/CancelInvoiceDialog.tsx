/**
 * The void sheet (design finance/billing/invoice, void-sheet and void-failed),
 * used by the invoice list and the invoice page. A draft was never sent, so it
 * is cancelled, not voided.
 *
 * An invoice that still holds payments cannot be voided here (D-2): the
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
  draft?: boolean
  /** Whose account the money comes off, and how much, already formatted. */
  student: string
  amount: string
  /** The last try didn't save: what the server said, or '' when it said nothing. */
  failed?: string
  /** Cancelling an overdue invoice is a concession; others see why they cannot. */
  approverOnly?: boolean
  /** The office asks the principal, and nothing changes until they approve. */
  asks?: { approver: string }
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
  draft = false,
  student,
  amount,
  failed,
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
  const title = asks ? 'invoicePage.askVoidTitle' : draft ? 'invoices.cancelDraftTitle' : 'invoices.voidTitle'
  const confirm = asks ? 'invoicePage.askVoidConfirm' : draft ? 'invoices.cancelDraft' : 'invoices.voidConfirm'

  return (
    <Modal
      open
      presentation="auto"
      size="sm"
      onClose={() => !isPending && onClose()}
      closeDisabled={isPending}
      title={t(title, { invoiceNumber })}
      className="print:hidden"
    >
      <div className="space-y-4">
        <p className="text-sm text-[rgb(var(--text-secondary))]">
          {asks ? t('invoicePage.askVoidDetail', { approver: asks.approver, amount, student }) : t(draft ? 'invoices.cancelDraftDetail' : 'invoices.voidDetail', { amount, student })}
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
            label={t('invoices.voidReason')}
            error={tooLong ? t('invoices.cancelReasonCount', { count: trimmed.length, max: STATUS_CHANGE_REASON_MAX }) : undefined}
          >
            <Textarea
              rows={2}
              aria-invalid={tooLong || undefined}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('invoices.voidReasonPlaceholder')}
              autoFocus
            />
          </Field>
        )}
        {failed !== undefined && (
          <p role="alert" className="text-sm text-text-primary">
            <b className="text-state-danger-fg">{t(asks ? 'invoices.askNotSaved' : 'invoices.voidNotSaved')}</b>{' '}
            {failed || (asks ? t('invoices.askNotSavedDetail', { approver: asks.approver }) : t('invoices.voidNotSavedDetail'))}
          </p>
        )}
      </div>
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={isPending}>
          {t('invoices.keepInvoice')}
        </Button>
        <Button
          variant={failed === undefined ? 'danger' : 'primary'}
          onClick={() => onConfirm(trimmed)}
          disabled={holdsPayments || approverOnly || isPending || !trimmed || tooLong}
        >
          {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />}
          {failed === undefined ? t(confirm) : t('invoices.voidRetry')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
