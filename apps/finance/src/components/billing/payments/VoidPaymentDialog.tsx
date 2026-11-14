/**
 * VoidPaymentDialog
 *
 * Confirms voiding one payment: its amount, method, date and receipt number,
 * and a required reason. Closes on Escape key or backdrop click. Used by the
 * payments list and the receipt page.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { AlertTriangle, Ban, Loader2, X } from 'lucide-react'
import { Button } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { Payment } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { formatDate } from '../../../utils/format-date'
import { formatPaymentGateway } from '../invoice-detail/gateway-label'

export function VoidPaymentDialog({
  payment,
  isPending,
  onConfirm,
  onCancel,
}: {
  payment: Payment
  isPending: boolean
  onConfirm: (reason: string) => void
  onCancel: () => void
}) {
  const { t } = useTranslation('payments')
  const voidSettings = useFinanceSettings()
  const { format: formatAmount } = useCurrency(voidSettings)
  const [reason, setReason] = useState('')
  const backdropRef = useRef<HTMLDivElement>(null)

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isPending) onCancel()
    },
    [onCancel, isPending],
  )

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [handleKeyDown])

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === backdropRef.current && !isPending) onCancel()
  }

  return (
    <div
      ref={backdropRef}
      onClick={handleBackdropClick}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[rgb(var(--background-overlay)/0.40)]"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-[rgb(var(--background-primary))] rounded-xl shadow-xl w-full max-w-sm mx-4 p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="void-payment-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-[rgb(var(--state-danger-bg)/0.18)] ">
              <AlertTriangle className="w-5 h-5 text-[rgb(var(--state-danger-fg))]" />
            </div>
            <h3 id="void-payment-title" className="text-lg font-semibold text-[rgb(var(--text-primary))]">
              {t('paymentsList.voidPayment')}
            </h3>
          </div>
          <button
            onClick={onCancel}
            disabled={isPending}
            className="p-1 rounded-md hover:bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-tertiary))] disabled:opacity-50"
            aria-label={t('actions.close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Payment details */}
        <div className="bg-[rgb(var(--background-secondary))] rounded-lg p-3 mb-4 space-y-1.5">
          <div className="flex justify-between text-sm">
            <span className="text-[rgb(var(--text-secondary))]">{t('lineItems.amount')}</span>
            <span className="font-medium text-[rgb(var(--text-primary))]">
              {formatAmount(payment.amount)}
            </span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-[rgb(var(--text-secondary))]">{t('paymentsList.gateway')}</span>
            <span className="font-medium text-[rgb(var(--text-primary))] capitalize">
              {formatPaymentGateway(payment.gateway, t)}
            </span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-[rgb(var(--text-secondary))]">{t('paymentsList.date')}</span>
            <span className="font-medium text-[rgb(var(--text-primary))]">
              {payment.paidAt
                ? formatDate(payment.paidAt, voidSettings)
                : payment.createdAt
                  ? formatDate(payment.createdAt, voidSettings)
                  : '-'}
            </span>
          </div>
          {payment.receiptNumber && (
            <div className="flex justify-between text-sm">
              <span className="text-[rgb(var(--text-secondary))]">{t('receipt.receiptNumber')}</span>
              <span className="font-medium text-[rgb(var(--text-primary))]">
                {payment.receiptNumber}
              </span>
            </div>
          )}
        </div>

        <p className="text-sm text-[rgb(var(--text-secondary))] mb-4">
          {t('paymentsList.voidDescription')}
        </p>

        {/* Reason input */}
        <div className="mb-6">
          <label className="block text-sm font-medium text-[rgb(var(--text-secondary))] mb-1">
            {t('paymentsList.voidReason')}
          </label>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t('paymentsList.voidReasonPlaceholder')}
            className="w-full px-3 py-2 text-sm border border-[rgb(var(--border-primary))] rounded-lg bg-[rgb(var(--background-primary))] text-[rgb(var(--text-primary))] focus:outline-none focus:ring-2 focus:ring-[rgb(var(--border-focus)/0.35)]"
            autoFocus
          />
        </div>

        {/* Actions */}
        <div className="flex gap-3">
          <Button
            variant="outline"
            onClick={onCancel}
            disabled={isPending}
            className="flex-1"
          >
            {t('actions.cancel')}
          </Button>
          <button
            type="button"
            onClick={() => onConfirm(reason.trim())}
            disabled={isPending || !reason.trim()}
            className="flex-1 py-2 rounded-xl bg-[rgb(var(--action-danger-bg))] text-[rgb(var(--action-primary-fg))] text-sm font-semibold hover:brightness-95 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isPending ? (
              <Loader2 className="w-4 h-4 animate-spin inline mr-1.5" />
            ) : (
              <Ban className="w-4 h-4 inline mr-1.5" />
            )}
            {t('paymentsList.voidPayment')}
          </button>
        </div>
      </motion.div>
    </div>
  )
}
