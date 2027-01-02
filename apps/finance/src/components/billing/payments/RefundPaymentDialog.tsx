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
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button, ConfirmSheet, RadioGroup, Sheet, useOnlineStatus } from '@edforge/ui'
import { Field, Input } from '@edforge/ui/forms'
import { useTranslation } from '@edforge/i18n'
import type { CreateRefundDto, Payment, RefundMode } from '@edforge/types'
import { usePayment } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { amountInputValue, parseAmountInput, roundMoney, sanitizeAmountInput } from '../../../utils/amount'
import { extractApiErrorBody, extractApiErrorCode, extractApiMessage } from '../../../lib/api-validation-errors'
import { formatPaymentGateway } from '../invoice-detail/gateway-label'
import { markChargeAdjustmentsDisabled, useChargeAdjustmentsEnabled } from '../../../lib/charge-adjustments'
import { useIsConcessionApprover } from '@edforge/abac'
import { canReducePrice } from './refund-mode'
import { keepSentRefunds, sentRefunds } from './refund-sent'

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
}


const REFUND_MODES: readonly RefundMode[] = ['return_money', 'price_reduced']

// The drawn sheet's field: filled, with no line until it has the focus.
const FILLED_FIELD = 'min-h-11 border-transparent bg-[rgb(var(--background-tertiary))] rounded-[var(--radius-md)]'

const completedIds = (payment: Pick<Payment, 'refunds'>) =>
  (payment.refunds ?? []).filter((r) => r.status === 'completed').map((r) => r.id)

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
  ask,
  offline,
  onConfirm,
  onCancel,
}: {
  payment: Payment
  schoolId: string
  isPending: boolean
  /** Sends the refund to the principal instead of paying it. */
  ask?: boolean
  /** Why it can't be sent, when the connection went while this was open. */
  offline?: string
  /** Records the refund; rejects with the API error when the server refuses. */
  onConfirm: (data: CreateRefundDto) => Promise<void>
  onCancel: () => void
}) {
  const { t } = useTranslation('payments')
  const settings = useFinanceSettings()
  const money = useCurrency(settings)
  // Whole amounts read without cents, as the drawing has them.
  const format = useCallback((n: number) => (Number.isInteger(n) ? money.formatWhole(n) : money.format(n)), [money.format, money.formatWhole]) // eslint-disable-line react-hooks/exhaustive-deps
  const currencySign = money.formatWhole(0).replace(/\s*[0-9०-९].*$/, '')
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
  // After a lost answer the receipt is read before anything can be sent, to learn whether that refund went in.
  const [checking, setChecking] = useState<'reading' | 'failed' | null>(() => (sentRefunds(listed.id).length ? 'reading' : null))
  const [landed, setLanded] = useState<number | null>(null)
  useEffect(() => {
    if (checking !== 'reading') return
    let open = true
    void (async () => {
      const read = await fresh.refetch?.().catch(() => ({ isError: true, data: undefined }))
      if (!open) return
      if (read?.isError) return setChecking('failed')
      const now = read?.data ?? payment
      const sent = sentRefunds(listed.id)
      const went = sent.filter((entry) =>
        (now.refunds ?? []).some((r) => r.status === 'completed' && r.amount === entry.amount && !entry.before.includes(r.id)),
      )
      if (went.length) {
        keepSentRefunds(listed.id, sent.filter((entry) => !went.includes(entry)))
        setLanded(went[went.length - 1]!.amount)
      }
      setChecking(null)
    })()
    return () => {
      open = false
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const online = useOnlineStatus()
  const [confirming, setConfirming] = useState(false)
  // 'refused': the server said no. 'unknown': no answer to trust, so nothing is claimed either way.
  // 'recorded': the server refused the key as already used, so that refund is in.
  const [failure, setFailure] = useState<'refused' | 'unknown' | 'recorded' | null>(null)

  const parsedAmount = parseAmountInput(amount)
  const blocker = offline
    ? offline
    : failure === 'recorded'
      ? t('paymentsList.refundSheet.closeFirst')
      : checking
        ? t(checking === 'reading' ? 'paymentsList.refundSheet.checking' : 'paymentsList.refundSheet.unread')
        : maxRefundable <= 0
          ? t('paymentsList.refundBlocked.nothingLeft')
          : !amount.trim() || parsedAmount <= 0
            ? t('paymentsList.refundBlocked.amount')
            : parsedAmount > maxRefundable
              ? t('paymentsList.exceedsRefundable', { amount: format(maxRefundable) })
              : !reason.trim()
                ? t('paymentsList.refundBlocked.reason')
                : null

  const submit = async () => {
    if (blocker || isPending || !online) return
    setConfirming(false)
    setSubmitError(null)
    setFailure(null)
    const request = { paymentId: payment.id, amount: parsedAmount, reason: reason.trim(), mode }
    // The reason is left out of the match: the server refuses a used key with other words, rather than paying twice.
    const same = (entry: { amount: number; mode: string }) => entry.amount === request.amount && entry.mode === mode
    const entry = sentRefunds(payment.id).find(same) ?? { amount: request.amount, mode, key: crypto.randomUUID(), before: completedIds(payment) }
    const settle = () => keepSentRefunds(payment.id, sentRefunds(payment.id).filter((other) => other.key !== entry.key))
    // Asking moves no money and has its own keys.
    if (!ask) keepSentRefunds(payment.id, [...sentRefunds(payment.id).filter((other) => !same(other)), entry])
    try {
      await onConfirm({
        amount: request.amount,
        reason: request.reason,
        idempotencyKey: entry.key,
        ...(mode === 'price_reduced' && { mode }),
      })
      settle()
    } catch (err) {
      const code = extractApiErrorCode(err) ?? ''
      const refusal = REFUSAL_KEYS[code]
      if (code === 'CHARGE_ADJUSTMENTS_DISABLED') {
        markChargeAdjustmentsDisabled()
        setMode('return_money')
      }
      // A refusal is the server's final answer for this request: a different
      // request (another amount) must not inherit its key.
      const used = code === 'IDEMPOTENCY_KEY_REUSED'
      if (refusal || used) settle()
      // The explanation uses the server's figures: the refusal's own
      // refundable amount, else the payment as read again now.
      let current: Payment = payment
      try {
        current = (await fresh.refetch())?.data ?? payment
      } catch {
        current = payment
      }
      const params = (extractApiErrorBody(err)?.params ?? {}) as { refundableAmount?: unknown }
      const left = typeof params.refundableAmount === 'number' ? params.refundableAmount : refundableOf(current)
      const message = used
        ? t('paymentsList.refundSheet.alreadyRecorded')
        : refusal
          ? t(refusal, {
              amount: format(left),
              status: t(`status.${current.status}`, { defaultValue: current.status.replace(/_/g, ' ') }),
            })
          : (extractApiMessage(err) ?? t('paymentsList.refundFailed'))
      const status = (err as { response?: { status?: number } } | null)?.response?.status
      setFailure(used ? 'recorded' : refusal || (status && status >= 400 && status < 500) ? 'refused' : 'unknown')
      setSubmitError(message)
    }
  }

  const method = formatPaymentGateway(payment.gateway, t).toLocaleLowerCase()
  const named = payment.payerName
  const amountText = format(parsedAmount > 0 ? parsedAmount : maxRefundable)
  const title = t(ask ? 'receiptPage.askRefund' : 'paymentsList.refundPayment')
  const actionLabel =
    failure === 'unknown'
      ? t('paymentsList.refundSheet.tryAgain')
      : t(ask ? 'paymentsList.refundSheet.ask' : 'paymentsList.refundSheet.refund', { amount: amountText })
  const consequence =
    adjustmentsOn && !ask ? t(`paymentsList.refundMode.${mode}.consequence`) : t(ask ? 'receiptPage.askRefundNote' : 'paymentsList.refundConsequence')
  // Asking moves no money, so it is sent at once; paying back is confirmed first.
  const press = () => {
    if (blocker || isPending || !online) return
    if (ask) void submit()
    else setConfirming(true)
  }

  return (
    <Sheet
      open
      onClose={onCancel}
      closeDisabled={isPending}
      className="ef-sheet--card"
      title={title}
      description={[
        payment.receiptNumber,
        t(named ? 'paymentsList.refundSheet.takenFrom' : 'paymentsList.refundSheet.taken', {
          amount: format(payment.amount),
          method,
          payer: named,
        }),
      ]
        .filter(Boolean)
        .join(' · ')}
    >
      <div>
        <div className="space-y-4">
          <div>
            <Field
              controlId="refund-amount"
              optionalText={null}
              label={t('paymentsList.refundSheet.amount')}
              helperText={[
                t('paymentsList.refundSheet.upTo', { amount: format(maxRefundable) }),
                totalRefunded > 0 ? t('paymentsList.refundSheet.already', { amount: format(totalRefunded) }) : null,
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <Input
                type="text"
                inputMode="decimal"
                prefix={currencySign}
                className={FILLED_FIELD}
                value={amount}
                onChange={(e) => {
                  amountTouched.current = true
                  setAmountNotice(null)
                  setAmount(sanitizeAmountInput(e.target.value, amount))
                }}
                autoFocus
              />
            </Field>
            {amountNotice && (
              <p role="status" className="mt-1.5 text-xs text-[rgb(var(--state-info-fg))]">
                {amountNotice}
              </p>
            )}
          </div>

          <Field controlId="refund-reason" optionalText={null} label={t('paymentsList.refundSheet.why')}>
            <Input
              className={FILLED_FIELD}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('paymentsList.refundReasonPlaceholder')}
            />
          </Field>

          {adjustmentsOn && !ask ? (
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
            <p className="text-xs text-[rgb(var(--text-tertiary))]">{t(ask ? 'receiptPage.askRefundNote' : 'paymentsList.refundConsequence')}</p>
          )}

          {!online && (
            <p role="status" className="text-sm text-[rgb(var(--text-secondary))]">
              {t('paymentsList.refundSheet.offline')}
            </p>
          )}

          {landed !== null && (
            <p role="status" className="text-sm text-[rgb(var(--text-secondary))]">
              {t('paymentsList.refundSheet.lastRecorded', { amount: format(landed) })}
            </p>
          )}

          {submitError && (
            <div className="rounded-lg border border-[rgb(var(--state-danger-border))] bg-[rgb(var(--state-danger-bg))] px-3 py-2 text-sm text-[rgb(var(--state-danger-fg))]">
              <p role="alert">{submitError}</p>
              {failure !== 'recorded' && <p>{t(failure === 'refused' ? 'paymentsList.refundSheet.nothing' : 'paymentsList.refundSheet.unknown')}</p>}
            </div>
          )}
        </div>

        <Button
          variant="secondary"
          onClick={press}
          disabled={isPending || blocker !== null || !online}
          aria-describedby={blocker ? 'refund-blocker' : undefined}
          className="mt-5 w-full text-[rgb(var(--state-danger-fg))]"
          data-testid="refund-submit"
        >
          {isPending ? <Loader2 className="w-4 h-4 animate-spin inline mr-1.5" /> : null}
          {actionLabel}
        </Button>
        {blocker && (
          <p id="refund-blocker" className="mt-2 text-xs text-[rgb(var(--text-tertiary))]">
            {blocker}
          </p>
        )}
        <ConfirmSheet
          open={confirming}
          presentation="auto"
          tone="danger"
          title={
            named
              ? t('paymentsList.refundSheet.confirmTo', { amount: amountText, payer: named })
              : t('paymentsList.refundSheet.confirm', { amount: amountText })
          }
          body={`${consequence} ${t('paymentsList.refundSheet.final')}`}
          cancelLabel={t('paymentsList.refundSheet.dont')}
          confirmLabel={t('paymentsList.refundSheet.refund', { amount: amountText })}
          onCancel={() => setConfirming(false)}
          onConfirm={() => void submit()}
        />
      </div>
    </Sheet>
  )
}
