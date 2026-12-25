/**
 * Cancel-invoice confirmation dialog, used by the invoice list and the invoice
 * page.
 *
 * An invoice that still holds payments cannot be cancelled here (D-2): the
 * dialog names the amount held, links to those payments, and keeps the cancel
 * button disabled. Void or refund the payments first.
 */

import { useCallback, useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { motion } from 'framer-motion'
import { AlertTriangle, Loader2, X } from 'lucide-react'
import { Button } from '@edforge/ui'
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

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isPending) onClose()
    },
    [isPending, onClose]
  )

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [handleKeyDown])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgb(var(--background-overlay)/0.40)] print:hidden">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-[rgb(var(--background-primary))] rounded-xl shadow-xl w-full max-w-sm p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cancel-invoice-title"
      >
        <div className="flex items-start gap-3 mb-4">
          <div className="p-2 rounded-full bg-[rgb(var(--state-danger-bg)/0.18)] ">
            <AlertTriangle className="w-5 h-5 text-[rgb(var(--state-danger-fg))] dark:text-[rgb(var(--state-danger-fg))]" />
          </div>
          <div>
            <h3 id="cancel-invoice-title" className="text-base font-semibold text-[rgb(var(--text-primary))]">
              {t(asks ? 'invoicePage.askVoidTitle' : 'invoices.cancelTitle', { invoiceNumber })}
            </h3>
            <p className="text-sm text-[rgb(var(--text-secondary))] mt-1">
              {asks ? (
                t('invoicePage.askVoidDetail', asks)
              ) : (
                <>
              {t('invoices.cancelDescriptionPrefix')}{' '}
              <span className="font-semibold text-[rgb(var(--state-danger-fg))] dark:text-[rgb(var(--state-danger-fg))]">
                {t('invoices.irreversible')}
              </span>
              . {t('invoices.cancelDescriptionSuffix')}
                </>
              )}
            </p>
          </div>
        </div>

        {approverOnly && !holdsPayments && (
          <p
            role="alert"
            className="mb-4 rounded-lg border border-[rgb(var(--state-warning-border))] bg-[rgb(var(--state-warning-bg)/0.18)] px-3 py-2.5 text-sm text-[rgb(var(--text-primary))]"
          >
            {t('financeErrors.approverRequiredFor.cancel_overdue')}
          </p>
        )}
        {holdsPayments ? (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-[rgb(var(--state-danger-border))] bg-[rgb(var(--state-danger-bg)/0.18)] px-3 py-2.5 text-sm text-[rgb(var(--text-primary))]"
          >
            <p>{t('invoices.cancelHeldPayments', { amount: format(amountPaid) })}</p>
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
        <div className="mb-4">
          <label
            htmlFor="cancel-invoice-reason"
            className="block text-sm font-medium text-[rgb(var(--text-secondary))] mb-1"
          >
            {t('invoices.cancelReason')}
          </label>
          <textarea
            id="cancel-invoice-reason"
            aria-describedby="cancel-invoice-reason-count"
            aria-invalid={tooLong || undefined}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t('invoices.cancelReasonPlaceholder')}
            rows={3}
            className="w-full px-3 py-2 text-sm border border-[rgb(var(--border-primary))] rounded-lg bg-[rgb(var(--background-primary))] text-[rgb(var(--text-primary))] resize-none focus:outline-none focus:ring-2 focus:ring-[rgb(var(--border-focus)/0.35)]"
            autoFocus
          />
          <p
            id="cancel-invoice-reason-count"
            className={`mt-1 text-right text-xs ${tooLong ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-tertiary))]'}`}
          >
            {t('invoices.cancelReasonCount', { count: trimmed.length, max: STATUS_CHANGE_REASON_MAX })}
          </p>
        </div>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={isPending}>
            {t('invoices.keepInvoice')}
          </Button>
          <Button
            onClick={() => onConfirm(trimmed)}
            disabled={holdsPayments || approverOnly || isPending || !trimmed || tooLong}
            className="bg-[rgb(var(--action-danger-bg))] hover:brightness-95 text-[rgb(var(--on-tint))]"
          >
            {isPending ? (
              <Loader2 className="w-4 h-4 animate-spin mr-1.5" />
            ) : (
              <X className="w-4 h-4 mr-1.5" />
            )}
            {t(asks ? 'invoicePage.askVoidConfirm' : 'invoices.cancelInvoice')}
          </Button>
        </div>
      </motion.div>
    </div>
  )
}
