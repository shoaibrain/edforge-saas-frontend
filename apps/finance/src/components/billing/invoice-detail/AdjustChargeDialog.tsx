/**
 * Adjust charge (FIN-5.9): lower an issued invoice's charge by an amount, at
 * most what is still due. Nothing is refunded; the amount stops being owed.
 *
 * - A concession: the page offers it only to the school's Principal or a
 *   TenantAdmin, and only while charge adjustments are on.
 * - Sends an idempotency key bound to the request (amount, reason), held by
 *   the page per invoice until success: a retry after a lost answer reuses
 *   it, even from a reopened dialog; an edited request gets a new one.
 * - Explains the server's refusals; on 404 CHARGE_ADJUSTMENTS_DISABLED the
 *   action is withdrawn for the session.
 */

import { useCallback, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Loader2, MinusCircle, X } from 'lucide-react'
import { Button, Input, Textarea } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { CreateChargeAdjustmentDto, Invoice } from '@edforge/types'
import { amountInputValue, parseAmountInput, sanitizeAmountInput } from '../../../utils/amount'
import { extractApiErrorBody, extractApiErrorCode, extractApiMessage, keepsIdempotencyKey } from '../../../lib/api-validation-errors'
import { markChargeAdjustmentsDisabled } from '../../../lib/charge-adjustments'

const REASON_MAX = 500

const REFUSAL_KEYS: Record<string, string> = {
  ADJUSTMENT_EXCEEDS_AMOUNT_DUE: 'adjustCharge.refused.exceeds',
  INVOICE_NOT_ADJUSTABLE: 'adjustCharge.refused.notAdjustable',
  CHARGE_ADJUSTMENTS_DISABLED: 'adjustCharge.refused.disabled',
  APPROVER_REQUIRED: 'adjustCharge.refused.approverRequired',
  IDEMPOTENCY_KEY_REUSED: 'adjustCharge.refused.keyReused',
  CONCURRENT_UPDATE: 'adjustCharge.refused.concurrent',
}

export interface AdjustChargeDialogProps {
  invoice: Pick<Invoice, 'id' | 'invoiceNumber' | 'amountDue'>
  format: (amount: number) => string
  isPending: boolean
  /** Posts the adjustment; rejects with the API error when the server refuses. */
  onConfirm: (data: CreateChargeAdjustmentDto) => Promise<void>
  /**
   * The page's key for this invoice, so it outlives the dialog: closing and
   * reopening after a lost answer resends the same request under the same key.
   */
  keyRef: { current: { signature: string; key: string } | null }
  onClose: () => void
}

export function AdjustChargeDialog({ invoice, format, isPending, onConfirm, onClose, keyRef }: AdjustChargeDialogProps) {
  const { t } = useTranslation('payments')
  const amountDue = invoice.amountDue ?? 0
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [submitError, setSubmitError] = useState<string | null>(null)

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isPending) onClose()
    },
    [isPending, onClose],
  )
  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [handleKeyDown])

  const parsedAmount = parseAmountInput(amount)
  const trimmedReason = reason.trim()
  const blocker =
    !amount.trim() || parsedAmount <= 0
      ? t('adjustCharge.blocked.amount')
      : parsedAmount > amountDue
        ? t('adjustCharge.blocked.exceeds', { amount: format(amountDue) })
        : !trimmedReason
          ? t('adjustCharge.blocked.reason')
          : trimmedReason.length > REASON_MAX
            ? t('adjustCharge.blocked.reasonTooLong', { max: REASON_MAX })
            : null

  const submit = async () => {
    if (blocker || isPending) return
    setSubmitError(null)
    const signature = JSON.stringify({ invoiceId: invoice.id, amount: parsedAmount, reason: trimmedReason })
    if (keyRef.current?.signature !== signature) keyRef.current = { signature, key: crypto.randomUUID() }
    try {
      await onConfirm({ amount: parsedAmount, reason: trimmedReason, idempotencyKey: keyRef.current.key })
    } catch (err) {
      const code = extractApiErrorCode(err) ?? ''
      // Only a lost answer (no status, 502, 504) may be retried with the same key.
      if (!keepsIdempotencyKey(err)) keyRef.current = null
      if (code === 'CHARGE_ADJUSTMENTS_DISABLED') markChargeAdjustmentsDisabled()
      const refusal = REFUSAL_KEYS[code]
      const params = (extractApiErrorBody(err)?.params ?? {}) as { amountDue?: unknown }
      const due = typeof params.amountDue === 'number' ? params.amountDue : amountDue
      setSubmitError(
        refusal
          ? t(refusal, { amount: format(due) })
          : (extractApiMessage(err) ?? t('adjustCharge.failed')),
      )
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgb(var(--background-overlay)/0.40)] print:hidden">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-[rgb(var(--background-primary))] rounded-xl shadow-xl w-full max-w-sm mx-4 p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="adjust-charge-title"
      >
        <div className="flex items-center justify-between mb-4">
          <h3 id="adjust-charge-title" className="text-lg font-semibold text-[rgb(var(--text-primary))]">
            {t('adjustCharge.title', { invoiceNumber: invoice.invoiceNumber })}
          </h3>
          <button
            onClick={onClose}
            disabled={isPending}
            className="p-1 rounded-md hover:bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-tertiary))] disabled:opacity-50"
            aria-label={t('actions.close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label htmlFor="adjust-amount" className="block text-sm font-medium text-[rgb(var(--text-secondary))] mb-1">
              {t('adjustCharge.amount')}
            </label>
            <Input
              id="adjust-amount"
              inputMode="decimal"
              value={amount}
              placeholder={amountInputValue(amountDue)}
              onChange={(e) => setAmount(sanitizeAmountInput(e.target.value, amount))}
              aria-describedby="adjust-amount-hint"
              autoFocus
            />
            <p id="adjust-amount-hint" className="mt-1 text-xs text-[rgb(var(--text-tertiary))]">
              {t('adjustCharge.amountHint', { amount: format(amountDue) })}
            </p>
          </div>

          <div>
            <label htmlFor="adjust-reason" className="block text-sm font-medium text-[rgb(var(--text-secondary))] mb-1">
              {t('adjustCharge.reason')}
            </label>
            <Textarea
              id="adjust-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              maxLength={REASON_MAX}
              showCharacterCount
              placeholder={t('adjustCharge.reasonPlaceholder')}
            />
          </div>

          <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('adjustCharge.consequence')}</p>

          {submitError && (
            <p
              role="alert"
              className="rounded-lg border border-[rgb(var(--state-danger-border))] bg-[rgb(var(--state-danger-bg))] px-3 py-2 text-sm text-[rgb(var(--state-danger-fg))]"
            >
              {submitError}
            </p>
          )}
        </div>

        <div className="flex gap-3 mt-6">
          <Button variant="outline" onClick={onClose} disabled={isPending} className="flex-1">
            {t('actions.cancel')}
          </Button>
          <Button
            onClick={() => void submit()}
            disabled={isPending || blocker !== null}
            aria-describedby={blocker ? 'adjust-blocker' : undefined}
            className="flex-1"
          >
            {isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : <MinusCircle className="w-4 h-4 mr-1.5" />}
            {t('adjustCharge.submit')}
          </Button>
        </div>
        {blocker && (
          <p id="adjust-blocker" className="mt-2 text-xs text-[rgb(var(--text-tertiary))]">
            {blocker}
          </p>
        )}
      </motion.div>
    </div>
  )
}
