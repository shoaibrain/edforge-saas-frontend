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
import { Button, Field, Input, Modal } from '@edforge/ui'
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
  /** Who could pay it until now; "the family" when no contact is held. */
  payer?: string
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
  payer,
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

  const detail = { amount, student, payer: payer || t('invoices.theFamily') }

  const blocked = holdsPayments || approverOnly || !trimmed || tooLong
  const retry = failed !== undefined

  return (
    <Modal
      open
      presentation="auto"
      size="sm"
      title={t(title, { invoiceNumber })}
      onClose={() => !isPending && onClose()}
      closeDisabled={isPending}
      className="print:hidden"
    >
      <div className="flex flex-col gap-3.5 text-sm">
        <p className="m-0 text-[rgb(var(--text-secondary))]">{asks ? t('invoicePage.askVoidDetail', { approver: asks.approver, amount, student }) : t(draft ? 'invoices.cancelDraftDetail' : 'invoices.voidDetail', detail)}</p>

        {approverOnly && !holdsPayments && (
          <p role="alert" className="m-0 text-[rgb(var(--state-warning-fg))]">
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
              <Input
                aria-invalid={tooLong || undefined}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={t('invoices.voidReasonPlaceholder')}
                disabled={isPending}
              />
            </Field>
          )}

        {retry && (
          <p role="alert" className="m-0 text-[rgb(var(--state-danger-fg))]">
            <b>{t(asks ? 'invoices.askNotSaved' : 'invoices.voidNotSaved')}</b>{' '}
            {failed || (asks ? t('invoices.askNotSavedDetail', { approver: asks.approver }) : t('invoices.voidNotSavedDetail'))}
          </p>
        )}

        <div className="flex gap-2">
          <Button variant="gray" className="flex-1" onClick={onClose} disabled={isPending}>
            {t('invoices.keepInvoice')}
          </Button>
          <Button
            variant={retry ? 'filled' : 'gray'}
            className={retry ? 'flex-1' : 'flex-1 text-[rgb(var(--state-danger-fg))]'}
            onClick={() => onConfirm(trimmed)}
            disabled={blocked || isPending}
          >
            {retry ? t('invoices.voidRetry') : t(confirm)}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
