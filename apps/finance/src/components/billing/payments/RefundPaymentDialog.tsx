/**
 * Refund a completed payment (FIN-3.7).
 *
 * - Prefills what is left to refund (amount less completed refunds), from a
 *   fresh read of the payment, and says why Refund is disabled.
 * - Sends an idempotency key bound to the request (payment, amount, reason):
 *   a retry after a lost answer reuses it, an edited request gets a new one.
 * - Maps the server's refund refusals to plain language and re-reads the
 *   payment, so the figures on screen are the server's.
 * - Two modes (FIN-5.8), each with its consequence spelled out:
 *   `return_money` (default): the amount becomes due again on the invoice;
 *   `price_reduced`: the charge comes down and nothing becomes due. The
 *   second is offered only while charge adjustments are on, only for a
 *   payment made against a single invoice, and only to a Principal at the
 *   school or a TenantAdmin (a concession).
 * - Refund approval (FIN-7.4): with approval on for the tenant and the amount
 *   above its threshold, or after the server answers 403
 *   REFUND_APPROVAL_REQUIRED, the dialog sends a refund request for another
 *   finance user to approve instead of refunding.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Loader2, X } from 'lucide-react'
import { Button, RadioGroup } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { CreateRefundDto, CreateRefundRequestDto, Payment, RefundApprovalPolicy, RefundMode } from '@edforge/types'
import { usePayment } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { formatDate } from '../../../utils/format-date'
import { amountInputValue, parseAmountInput, roundMoney, sanitizeAmountInput } from '../../../utils/amount'
import { extractApiErrorBody, extractApiErrorCode, extractApiMessage } from '../../../lib/api-validation-errors'
import { formatPaymentGateway } from '../invoice-detail/gateway-label'
import { markChargeAdjustmentsDisabled, useChargeAdjustmentsEnabled } from '../../../lib/charge-adjustments'
import { useIsConcessionApprover } from '@edforge/abac'
import { canReducePrice } from './refund-mode'
import { refundNeedsApproval } from '../../../lib/tenant-settings'

const REFUSAL_KEYS: Record<string, string> = {
  PAYMENT_REFUND_EXCEEDS_AMOUNT: 'paymentsList.refundRefused.exceeds',
  PAYMENT_REFUND_NOT_ELIGIBLE: 'paymentsList.refundRefused.notEligible',
  PAYMENT_REFUND_SPLIT_PARTIAL_UNSUPPORTED: 'paymentsList.refundRefused.splitPartial',
  PAYMENT_REFUND_MULTI_TARGET_PARTIAL_UNSUPPORTED: 'paymentsList.refundRefused.multiTargetPartial',
  PAYMENT_REFUND_PREVIOUS_BALANCE_UNSUPPORTED: 'paymentsList.refundRefused.previousBalance',
  REFUND_ADJUSTMENT_SINGLE_INVOICE_ONLY: 'paymentsList.refundRefused.singleInvoiceOnly',
  INVOICE_NOT_ADJUSTABLE: 'paymentsList.refundRefused.notAdjustable',
  CHARGE_ADJUSTMENTS_DISABLED: 'paymentsList.refundRefused.adjustmentsDisabled',
  APPROVER_REQUIRED: 'paymentsList.refundRefused.approverRequired',
  INVALID_REFUND_TARGET: 'refundRequests.refused.invalidTarget',
}


const REFUND_MODES: readonly RefundMode[] = ['return_money', 'price_reduced']

/** The invoices a refund request can name: the payment's own, or its invoice targets. */
export function requestInvoiceTargets(payment: Pick<Payment, 'invoiceId' | 'applications'>): Array<{ invoiceId: string; amount?: number }> {
  if (payment.invoiceId) return [{ invoiceId: payment.invoiceId }]
  return (payment.applications ?? []).flatMap((a) =>
    a.targetType === 'invoice' ? [{ invoiceId: a.invoiceId, amount: a.amount }] : [],
  )
}

export function refundableOf(payment: Pick<Payment, 'amount' | 'refunds'>): number {
  const refunded = (payment.refunds ?? [])
    .filter((r) => r.status === 'completed')
    .reduce((sum, r) => sum + r.amount, 0)
  return Math.max(0, roundMoney(payment.amount - refunded))
}

export function RefundPaymentDialog({
  payment: listed,
  schoolId,
  isPending,
  onConfirm,
  onCancel,
  approvalPolicy,
  onRequestApproval,
}: {
  payment: Payment
  schoolId: string
  isPending: boolean
  /** Records the refund; rejects with the API error when the server refuses. */
  onConfirm: (data: CreateRefundDto) => Promise<void>
  onCancel: () => void
  /** The tenant's refund approval setting; null or absent when unknown. */
  approvalPolicy?: RefundApprovalPolicy | null
  /** Sends a refund request; without it the dialog never offers one. */
  onRequestApproval?: (data: CreateRefundRequestDto) => Promise<void>
}) {
  const { t } = useTranslation('payments')
  const settings = useFinanceSettings()
  const { format } = useCurrency(settings)
  const fresh = usePayment(listed.id, schoolId)
  const payment = fresh.data ?? listed
  const totalRefunded = roundMoney(payment.amount - refundableOf(payment))
  const maxRefundable = refundableOf(payment)

  const [amount, setAmount] = useState(() => amountInputValue(refundableOf(listed)))
  const amountTouched = useRef(false)
  // The prefill follows what is left to refund, and says so when a fresh
  // read changes it, so an amount the cashier did not type never changes
  // silently under them.
  const prefilled = useRef(refundableOf(listed))
  const [amountNotice, setAmountNotice] = useState<string | null>(null)
  useEffect(() => {
    if (amountTouched.current || maxRefundable === prefilled.current) return
    prefilled.current = maxRefundable
    setAmount(amountInputValue(maxRefundable))
    setAmountNotice(t('paymentsList.refundAmountUpdated', { amount: format(maxRefundable) }))
  }, [maxRefundable, t, format])
  const [reason, setReason] = useState('')
  const adjustmentsOn = useChargeAdjustmentsEnabled()
  const singleInvoice = canReducePrice(payment)
  const approver = useIsConcessionApprover(schoolId)
  const [chosenMode, setMode] = useState<RefundMode>('return_money')
  const priceReducedBlock = !approver ? 'approverOnly' : !singleInvoice ? 'singleInvoiceOnly' : null
  const mode: RefundMode = adjustmentsOn && !priceReducedBlock ? chosenMode : 'return_money'
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [retryable, setRetryable] = useState(false)
  // A 403 REFUND_APPROVAL_REQUIRED is the server's word on the setting,
  // whatever this page read of it.
  const [serverPolicy, setServerPolicy] = useState<RefundApprovalPolicy | null>(null)
  const invoiceTargets = requestInvoiceTargets(payment)
  const [requestInvoiceId, setRequestInvoiceId] = useState<string>(() => requestInvoiceTargets(listed)[0]?.invoiceId ?? '')
  const chosenInvoiceId = invoiceTargets.some((i) => i.invoiceId === requestInvoiceId)
    ? requestInvoiceId
    : (invoiceTargets[0]?.invoiceId ?? '')
  const keyRef = useRef<{ signature: string; key: string } | null>(null)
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

  const parsedAmount = parseAmountInput(amount)
  const policy = serverPolicy ?? approvalPolicy ?? null
  const needsApproval = !!onRequestApproval && refundNeedsApproval(policy, parsedAmount)
  const blocker =
    maxRefundable <= 0
      ? t('paymentsList.refundBlocked.nothingLeft')
      : !amount.trim() || parsedAmount <= 0
        ? t('paymentsList.refundBlocked.amount')
        : parsedAmount > maxRefundable
          ? t('paymentsList.exceedsRefundable', { amount: format(maxRefundable) })
          : !reason.trim()
            ? t('paymentsList.refundBlocked.reason')
            : needsApproval && !chosenInvoiceId
              ? t('refundRequests.blocked.noInvoice')
              : null

  const requestApproval = async () => {
    if (!onRequestApproval) return
    try {
      await onRequestApproval({
        paymentId: payment.id,
        invoiceId: chosenInvoiceId,
        amount: parsedAmount,
        reason: reason.trim(),
      })
    } catch (err) {
      const code = extractApiErrorCode(err) ?? ''
      const refusal = REFUSAL_KEYS[code]
      setRetryable(!refusal)
      setSubmitError(refusal ? t(refusal) : (extractApiMessage(err) ?? t('refundRequests.createFailed')))
    }
  }

  const submit = async () => {
    if (blocker || isPending) return
    setSubmitError(null)
    setRetryable(false)
    if (needsApproval) return requestApproval()
    const request = { paymentId: payment.id, amount: parsedAmount, reason: reason.trim(), mode }
    const signature = JSON.stringify(request)
    if (keyRef.current?.signature !== signature) keyRef.current = { signature, key: crypto.randomUUID() }
    try {
      await onConfirm({
        amount: request.amount,
        reason: request.reason,
        idempotencyKey: keyRef.current.key,
        ...(mode === 'price_reduced' && { mode }),
      })
    } catch (err) {
      const code = extractApiErrorCode(err) ?? ''
      const refusal = REFUSAL_KEYS[code]
      const errParams = (extractApiErrorBody(err)?.params ?? {}) as Record<string, unknown>
      if (code === 'REFUND_APPROVAL_REQUIRED') {
        keyRef.current = null
        const threshold = typeof errParams.threshold === 'number' ? errParams.threshold : 0
        setServerPolicy({ enabled: true, threshold })
        setSubmitError(
          t(onRequestApproval ? 'refundRequests.approvalRequired' : 'refundRequests.approvalRequiredNoRequest', {
            threshold: format(threshold),
          }),
        )
        return
      }
      if (code === 'REFUND_APPROVAL_POLICY_UNAVAILABLE') {
        setRetryable(true)
        setSubmitError(t('refundRequests.policyUnavailable'))
        return
      }
      if (code === 'CHARGE_ADJUSTMENTS_DISABLED') {
        markChargeAdjustmentsDisabled()
        setMode('return_money')
      }
      // A refusal is the server's final answer for this request: a different
      // request (another amount) must not inherit its key.
      if (refusal) keyRef.current = null
      // The explanation uses the server's figures: the refusal's own
      // refundable amount, else the payment as read again now.
      let current: Payment = payment
      try {
        current = (await fresh.refetch())?.data ?? payment
      } catch {
        current = payment
      }
      const left = typeof errParams.refundableAmount === 'number' ? errParams.refundableAmount : refundableOf(current)
      const message = refusal
        ? t(refusal, {
            amount: format(left),
            status: t(`status.${current.status}`, { defaultValue: current.status.replace(/_/g, ' ') }),
          })
        : (extractApiMessage(err) ?? t('paymentsList.refundFailed'))
      setSubmitError(message)
    }
  }

  return (
    <div
      ref={backdropRef}
      onClick={(e) => {
        if (e.target === backdropRef.current && !isPending) onCancel()
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[rgb(var(--background-overlay)/0.40)]"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-[rgb(var(--background-primary))] rounded-xl shadow-xl w-full max-w-sm mx-4 p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="refund-payment-title"
      >
        <div className="flex items-center justify-between mb-4">
          <h3 id="refund-payment-title" className="text-lg font-semibold text-[rgb(var(--text-primary))]">
            {t('paymentsList.refundPayment')}
          </h3>
          <button
            onClick={onCancel}
            disabled={isPending}
            className="p-1 rounded-md hover:bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-tertiary))] disabled:opacity-50"
            aria-label={t('actions.close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-[rgb(var(--background-secondary))] rounded-lg p-3 mb-4 space-y-1.5">
          <div className="flex justify-between text-sm">
            <span className="text-[rgb(var(--text-secondary))]">{t('paymentsList.originalAmount')}</span>
            <span className="font-medium text-[rgb(var(--text-primary))]">{format(payment.amount)}</span>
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
                ? formatDate(payment.paidAt, settings)
                : payment.createdAt
                  ? formatDate(payment.createdAt, settings)
                  : '-'}
            </span>
          </div>
          {totalRefunded > 0 && (
            <div className="flex justify-between text-sm">
              <span className="text-[rgb(var(--text-secondary))]">{t('paymentsList.alreadyRefunded')}</span>
              <span className="font-medium text-[rgb(var(--state-warning-fg))]">{format(totalRefunded)}</span>
            </div>
          )}
          <div className="flex justify-between text-sm border-t border-[rgb(var(--border-primary))] pt-1.5 mt-1.5">
            <span className="text-[rgb(var(--text-secondary))]">{t('paymentsList.maxRefundable')}</span>
            <span className="font-semibold text-[rgb(var(--text-primary))]">{format(maxRefundable)}</span>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label htmlFor="refund-amount" className="block text-sm font-medium text-[rgb(var(--text-secondary))] mb-1">
              {t('paymentsList.refundAmount', { currency: settings.currency })}
            </label>
            <input
              id="refund-amount"
              type="text"
              inputMode="decimal"
              value={amount}
              onChange={(e) => {
                amountTouched.current = true
                setAmountNotice(null)
                setAmount(sanitizeAmountInput(e.target.value, amount))
              }}
              className="w-full px-3 py-2 text-sm border border-[rgb(var(--border-primary))] rounded-lg bg-[rgb(var(--background-primary))] text-[rgb(var(--text-primary))] focus:outline-none focus:ring-2 focus:ring-[rgb(var(--border-focus)/0.35)]"
              autoFocus
            />
            {amountNotice && (
              <p role="status" className="mt-1.5 text-xs text-[rgb(var(--state-info-fg))]">
                {amountNotice}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="refund-reason" className="block text-sm font-medium text-[rgb(var(--text-secondary))] mb-1">
              {t('paymentsList.reasonRequired')}
            </label>
            <textarea
              id="refund-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              placeholder={t('paymentsList.refundReasonPlaceholder')}
              className="w-full px-3 py-2 text-sm border border-[rgb(var(--border-primary))] rounded-lg bg-[rgb(var(--background-primary))] text-[rgb(var(--text-primary))] resize-none focus:outline-none focus:ring-2 focus:ring-[rgb(var(--border-focus)/0.35)]"
            />
          </div>

          {needsApproval ? (
            <div className="space-y-2">
              <p
                data-testid="refund-approval-notice"
                className="rounded-lg border border-[rgb(var(--state-info-border))] bg-[rgb(var(--state-info-bg))] px-3 py-2 text-xs text-[rgb(var(--state-info-fg))]"
              >
                {t('refundRequests.needsApproval', { threshold: format(policy?.threshold ?? 0) })}
              </p>
              {invoiceTargets.length > 1 && (
                <div>
                  <label htmlFor="refund-request-invoice" className="block text-sm font-medium text-[rgb(var(--text-secondary))] mb-1">
                    {t('refundRequests.invoiceLabel')}
                  </label>
                  <select
                    id="refund-request-invoice"
                    value={chosenInvoiceId}
                    onChange={(e) => setRequestInvoiceId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[rgb(var(--border-primary))] rounded-lg bg-[rgb(var(--background-primary))] text-[rgb(var(--text-primary))]"
                  >
                    {invoiceTargets.map((target, i) => (
                      <option key={target.invoiceId} value={target.invoiceId}>
                        {t('refundRequests.invoiceOption', {
                          n: i + 1,
                          amount: target.amount !== undefined ? format(target.amount) : '',
                        })}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          ) : adjustmentsOn ? (
            <div>
              <p id="refund-mode-label" className="block text-sm font-medium text-[rgb(var(--text-secondary))] mb-1">
                {t('paymentsList.refundMode.label')}
              </p>
              <RadioGroup
                aria-labelledby="refund-mode-label"
                name="refund-mode"
                variant="card"
                value={mode}
                onChange={(m) => setMode(m as RefundMode)}
                disabled={isPending}
                options={REFUND_MODES.map((m) => {
                  const unavailable = m === 'price_reduced' ? priceReducedBlock : null
                  return {
                    value: m,
                    label: t(`paymentsList.refundMode.${m}.title`),
                    description: unavailable
                      ? t(`paymentsList.refundMode.price_reduced.${unavailable}`)
                      : t(`paymentsList.refundMode.${m}.consequence`),
                    disabled: !!unavailable,
                  }
                })}
              />
            </div>
          ) : (
            <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('paymentsList.refundConsequence')}</p>
          )}

          {submitError && (
            <p
              role="alert"
              className="rounded-lg border border-[rgb(var(--state-danger-border))] bg-[rgb(var(--state-danger-bg))] px-3 py-2 text-sm text-[rgb(var(--state-danger-fg))]"
            >
              {submitError}
              {retryable && (
                <button
                  type="button"
                  onClick={() => void submit()}
                  disabled={isPending}
                  className="ml-2 font-medium underline underline-offset-2 disabled:opacity-50"
                >
                  {t('refundRequests.retry')}
                </button>
              )}
            </p>
          )}
        </div>

        <div className="flex gap-3 mt-6">
          <Button variant="outline" onClick={onCancel} disabled={isPending} className="flex-1">
            {t('actions.cancel')}
          </Button>
          <button
            type="button"
            onClick={() => void submit()}
            disabled={isPending || blocker !== null}
            aria-describedby={blocker ? 'refund-blocker' : undefined}
            className="flex-1 py-2 rounded-xl bg-[rgb(var(--state-warning-fg))] text-[rgb(var(--action-primary-fg))] text-sm font-semibold hover:brightness-95 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isPending ? <Loader2 className="w-4 h-4 animate-spin inline mr-1.5" /> : null}
            {needsApproval
              ? t('refundRequests.requestApproval')
              : parsedAmount > 0 && parsedAmount < payment.amount
                ? t('paymentsList.refundPartial')
                : t('paymentsList.refundPayment')}
          </button>
        </div>
        {blocker && (
          <p id="refund-blocker" className="mt-2 text-xs text-[rgb(var(--text-tertiary))]">
            {blocker}
          </p>
        )}
      </motion.div>
    </div>
  )
}
