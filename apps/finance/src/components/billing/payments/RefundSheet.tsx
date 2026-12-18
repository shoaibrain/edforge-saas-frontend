/**
 * Give money back without leaving the account wrong (review screen "Refund a
 * payment"): a sheet over the receipt on a phone, a centred dialog wider.
 *
 * Two people (Shoaib, 17 Dec): an accountant asks, and nothing moves until
 * the principal or an admin approves (POST /refunds, the governed request).
 * The principal and an admin refund directly. The button is danger words
 * with the amount (C-7); the confirm repeats the consequence and offers two
 * equal choices.
 */
import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, Field, Input, Modal, Textarea, cn, useOnlineStatus } from '@edforge/ui'
import type { CreateRefundDto, Payment } from '@edforge/types'
import { findWaitingRefundRequest, useCreateRefund, useCreateRefundRequest } from '@edforge/finance-services'
import { extractApiErrorBody, extractApiErrorCode } from '../../../lib/api-validation-errors'
import { amountInputValue, parseAmountInput, sanitizeAmountInput } from '../../../utils/amount'
import { methodName } from '../../../lib/finance-words'
import { REFUSAL_KEYS, refundableOf, refusalAmountOf } from './refund-rules'

export interface RefundTarget {
  invoiceId: string
  label: string
  amount: number
}

export interface RefundSheetProps {
  payment: Payment
  schoolId: string
  receiptNumber: string
  studentName: string
  /**
   * The guardian or other person who paid (`payerName`), blank when no one was entered: the sheet then says
   * "the payer". Never the staff member who recorded the payment (`paidBy`), nor the student.
   */
  payer: string
  /** The invoices the payment paid, with what it paid to each. */
  targets: readonly RefundTarget[]
  proposes: boolean
  money: (n: number) => string
  onDone: (message: string) => void
  onClose: () => void
}

const DANGER_WORDS = 'text-[rgb(var(--state-danger-fg))]'

/**
 * What a sheet whose answer was lost still has to remember once it is closed
 * and opened again, by payment: the refund's idempotency key (the same refund
 * sent again is recorded once) and the ask that may already be waiting.
 */
const UNSURE = new Map<string, { refund?: { signature: string; key: string }; ask?: string }>()

/** The values of the try whose answer was lost, to fill the sheet with again. */
function lostTry(entry: { refund?: { signature: string }; ask?: string } | undefined): { ask: boolean; invoiceId?: string; amount: number; reason: string } | null {
  try {
    if (entry?.ask) {
      const a = JSON.parse(entry.ask) as { invoiceId: string; amount: number; reason: string }
      return { ask: true, invoiceId: a.invoiceId, amount: a.amount, reason: a.reason }
    }
    if (entry?.refund) {
      const [, amount, reason] = JSON.parse(entry.refund.signature) as [string, number, string]
      return { ask: false, amount, reason }
    }
  } catch {
    return null
  }
  return null
}

export function RefundSheet({ payment, schoolId, receiptNumber, studentName, payer: payerName, targets, proposes, money, onDone, onClose }: RefundSheetProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`refundSheet.${key}`, o)
  const payer = payerName.trim() || k('thePayer')
  const online = useOnlineStatus()
  const refund = useCreateRefund(schoolId)
  const request = useCreateRefundRequest(schoolId)
  const pending = refund.isPending || request.isPending

  const refundable = refundableOf(payment)
  const unsureId = `${schoolId}:${payment.id}`
  // Opened again after a lost answer: the sheet comes back with what was sent, and says it isn't sure it went through.
  const [left] = useState(() => lostTry(UNSURE.get(unsureId)))
  const [invoiceId, setInvoiceId] = useState(left?.invoiceId ?? targets[0]?.invoiceId ?? '')
  const target = targets.find((x) => x.invoiceId === invoiceId)
  const most = proposes && target ? Math.min(refundable, target.amount) : refundable
  // A payment that paid several bills is refunded in full or not at all (the server refuses a part).
  const wholeOnly = !proposes && targets.length > 1
  const [amount, setAmount] = useState(() => amountInputValue(left?.amount ?? most))
  const [reason, setReason] = useState(left?.reason ?? '')
  const [step, setStep] = useState<'form' | 'confirm'>('form')
  const [error, setError] = useState<string | null>(() => (left ? k(left.ask ? 'unsureAsk' : 'unsureRefund') : null))
  const unsure = () => UNSURE.get(unsureId) ?? {}
  const remember = (next: { refund?: { signature: string; key: string }; ask?: string }) => {
    const merged = { ...unsure(), ...next }
    if (merged.refund || merged.ask) UNSURE.set(unsureId, merged)
    else UNSURE.delete(unsureId)
  }

  const value = parseAmountInput(amount)
  const blocker =
    refundable <= 0
      ? t('paymentsList.refundBlocked.nothingLeft')
      : proposes && !target
        ? k('noInvoice')
        : !amount.trim() || value <= 0
          ? t('paymentsList.refundBlocked.amount')
          : value > most
            ? k('tooMuch', { amount: money(most) })
            : wholeOnly && value !== refundable
              ? k('wholeOnly', { amount: money(refundable) })
            : !reason.trim()
              ? t('paymentsList.refundBlocked.reason')
              : null

  const send = async () => {
    if (blocker || pending || !online) return
    setError(null)
    try {
      if (proposes) {
        const ask = { paymentId: payment.id, invoiceId, amount: value, reason: reason.trim() }
        const signature = JSON.stringify(ask)
        // An ask whose answer was lost is sent again only once the waiting requests show it isn't there.
        if (unsure().ask === signature && (await findWaitingRefundRequest(schoolId, ask))) {
          remember({ ask: undefined })
          onDone(k('sent'))
          return
        }
        remember({ ask: signature })
        await request.mutateAsync(ask)
        remember({ ask: undefined })
        onDone(k('sent'))
        return
      }
      const signature = JSON.stringify([payment.id, value, reason.trim()])
      const kept = unsure().refund
      const key = kept?.signature === signature ? kept : { signature, key: crypto.randomUUID() }
      remember({ refund: key })
      const data: CreateRefundDto = { amount: value, reason: reason.trim(), idempotencyKey: key.key }
      await refund.mutateAsync({ paymentId: payment.id, data })
      remember({ refund: undefined })
      onDone(k('done', { number: receiptNumber }))
    } catch (err) {
      const code = extractApiErrorCode(err) ?? ''
      const refusal = REFUSAL_KEYS[code]
      if (refusal) remember({ refund: undefined, ask: undefined })
      const left = refusalAmountOf(extractApiErrorBody(err)?.params) ?? refundable
      // Server words never reach the screen. A known refusal gets its own sentence; anything else may have
      // gone through, so the sheet says it isn't sure rather than that nothing changed.
      setError(refusal ? t(refusal, { amount: money(left), status: payment.status }) : proposes ? k('unsureAsk') : k('unsureRefund'))
      setStep('form')
    }
  }

  const sum = money(value || 0)
  const title = step === 'confirm' ? (proposes ? k('confirmAskTitle', { amount: sum }) : k('confirmTitle', { amount: sum, name: payer })) : proposes ? k('askTitle') : k('title')

  return (
    <Modal open presentation="auto" size="md" onClose={() => !pending && onClose()} closeDisabled={pending} title={title}>
      {step === 'form' ? (
        <div className="flex flex-col gap-4">
          {!online && (
            <p role="status" className="m-0 rounded-xl bg-[rgb(var(--background-tertiary))] px-3 py-2 text-sm text-[rgb(var(--text-secondary))]">
              <b className="text-[rgb(var(--text-primary))]">{k('offlineLead')}</b> {k('offline')}
            </p>
          )}
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">
            {k('line', { number: receiptNumber, amount: money(payment.amount), method: methodName(payment.gateway, t), name: payer })}
          </p>
          {!proposes && targets.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <p className="m-0 text-sm font-medium text-[rgb(var(--text-secondary))]">{k('paidToward')}</p>
              <ul className="m-0 list-none overflow-hidden rounded-xl bg-[rgb(var(--background-tertiary))] p-0">
                {targets.map((x) => (
                  <li key={x.invoiceId} className="flex min-h-11 items-center gap-3 border-b border-[rgb(var(--separator))] px-3 last:border-b-0">
                    <span className="flex-1 text-[rgb(var(--text-primary))]">{x.label}</span>
                    <span className="tabular-nums text-[rgb(var(--text-secondary))]">{money(x.amount)}</span>
                  </li>
                ))}
              </ul>
              {wholeOnly && <p className="m-0 text-xs text-[rgb(var(--text-tertiary))]">{k('wholeOnlyNote')}</p>}
            </div>
          )}
          {proposes && targets.length > 0 && (
            <fieldset className="m-0 border-0 p-0">
              <legend className="mb-1.5 text-sm font-medium text-[rgb(var(--text-secondary))]">{k('refundFor')}</legend>
              <div role="radiogroup" className="overflow-hidden rounded-xl bg-[rgb(var(--background-tertiary))]">
                {targets.map((x) => (
                  <label key={x.invoiceId} className="flex min-h-12 cursor-pointer items-center gap-3 border-b border-[rgb(var(--separator))] px-3 last:border-b-0">
                    <input
                      type="radio"
                      name="refund-for"
                      aria-label={x.label}
                      checked={x.invoiceId === invoiceId}
                      onChange={() => {
                        setInvoiceId(x.invoiceId)
                        setAmount(amountInputValue(Math.min(refundable, x.amount)))
                      }}
                    />
                    <span className="flex-1 text-[rgb(var(--text-primary))]">{x.label}</span>
                    <span className="tabular-nums text-[rgb(var(--text-secondary))]">{money(x.amount)}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <Field controlId="refund-amount" label={k('amount')} helperText={k('upTo', { amount: money(most) })} required>
            <Input id="refund-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(sanitizeAmountInput(e.target.value, amount))} className="text-lg font-semibold tabular-nums" />
          </Field>
          <Field controlId="refund-why" label={k('why')} required>
            <Textarea id="refund-why" rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('paymentsList.refundReasonPlaceholder')} />
          </Field>
          {error && (
            <p role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">
              {error}
            </p>
          )}
          <Button
            variant="secondary"
            className={cn('w-full', !proposes && DANGER_WORDS)}
            disabled={!!blocker || !online || pending}
            aria-describedby={blocker ? 'refund-blocker' : undefined}
            onClick={() => setStep('confirm')}
          >
            {proposes ? k('askButton', { amount: sum }) : k('button', { amount: sum })}
          </Button>
          {blocker && (
            <p id="refund-blocker" className="m-0 -mt-2 text-xs text-[rgb(var(--text-tertiary))]">
              {blocker}
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="m-0 text-[rgb(var(--text-secondary))]">
            {proposes ? k('confirmAskBody', { amount: sum, number: receiptNumber, name: studentName }) : k('confirmBody', { amount: sum, name: studentName })}
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" disabled={pending} onClick={() => setStep('form')}>
              {proposes ? k('goBack') : k('dontRefund')}
            </Button>
            <Button variant="secondary" className={cn('flex-1', !proposes && DANGER_WORDS)} disabled={pending || !online} onClick={() => void send()}>
              {pending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />}
              {proposes ? k('send') : k('confirm', { amount: sum })}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  )
}
