/**
 * Record Payment drawer (invoice detail).
 *
 * Accessible right drawer (FinanceDrawerShell → ui Drawer → headlessui:
 * focus trap, Esc, portal). Form → optimistic "Recording…" → success panel
 * with the generated receipt number and a View-receipt CTA.
 *
 * Contract notes:
 *  - POST /finance/schools/:schoolId/payments/manual accepts
 *    cash | bank_transfer | cheque, and esewa | khalti | fonepay | connectips
 *    (`manualPaymentGatewayEnum`). The wallets are offered on PABSON schools
 *    only and are recorded only: no wallet API is called; the optional
 *    transaction id goes as `referenceNumber` (FIT-6).
 *  - Form state resets ONLY on the closed→open transition: recording
 *    invalidates the invoice query, which flips `invoice.amountDue` while
 *    the success panel is still showing — resetting on that change would
 *    wipe the panel.
 *  - A request whose answer never arrived (no response, 502/504) may have
 *    been recorded. The form locks, the invoice and its payments are read
 *    again, and a payment found there is shown as recorded. Otherwise only
 *    the SAME request can be sent again (same key, so recorded at most
 *    once); changing it needs an explicit confirm, because a changed request
 *    is a new payment. Closing the drawer or leaving the page does not drop
 *    it (lib/held-payment.ts): opening again checks the invoice first.
 */

import { schoolDayOf } from '@edforge/date-utils'
import { carryName } from '@edforge/config/carried-name'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import {
  Check,
  Info,
  Loader2,
  ReceiptText,
  Wallet,
} from 'lucide-react'
import { Button, DateInput, Input, Textarea, cn, useOnlineStatus } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { Invoice, Payment } from '@edforge/types'
import { useInvoicePayments, useRecordManualPayment, useRereadInvoice } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { useCurrentUserName } from '../../../hooks/useCurrentUserName'
import { formatDate } from '../../../utils/format-date'
import { FinanceDrawerShell } from '../../shared'
import { adSubOf } from './invoice-detail-utils'
import {
  MANUAL_PAYMENT_MAX,
  validateRecordPayment,
  type ManualPaymentGateway,
} from './record-payment-validation'
import { heldPayments, holdPayment, mayHaveRecorded, releasePayment, useHeldPayments } from '../../../lib/held-payment'
import { amountInputValue, parseAmountInput, roundMoney, sanitizeAmountInput } from '../../../utils/amount'
import {
  extractApiErrorCode,
  extractApiMessage,
  extractValidationErrors,
} from '../../../lib/api-validation-errors'
import { currencyRefusal, paidDateRefusal } from '../../../lib/finance-error-messages'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { useSchoolArchetype } from '../../../hooks/useSchoolArchetype'
import { useFinanceFlag } from '@edforge/abac'
import { isManualMethod, isWalletMethod, manualMethodsFor } from '../../../lib/finance/manual-methods'
import { methodName } from '../../../lib/finance-words'

export interface RecordPaymentDrawerProps {
  open: boolean
  onClose: () => void
  invoice: Invoice
  schoolId: string
}

interface RecordedResult {
  amount: number
  gateway: ManualPaymentGateway
  paidDate: string
  receiptNumber: string | null
  paymentId: string
  /** Still owing on the invoice, as the server reports it; null until known. */
  remainingAfter: number | null
  /** Found by re-reading the invoice after its answer was lost. */
  recovered: boolean
}

/** The outcome of a request whose answer never arrived. */
type Uncertain = 'checking' | 'not_found' | 'check_failed'

const isManualGateway = isManualMethod

/** The backend may add the invoice's remaining due to the payment response. */
const invoiceAmountDueOf = (payment: Payment): number | null => {
  const value = (payment as Payment & { invoiceAmountDue?: unknown }).invoiceAmountDue
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

export function RecordPaymentDrawer({
  open,
  onClose,
  invoice,
  schoolId,
}: RecordPaymentDrawerProps) {
  const { t } = useTranslation('payments')
  const navigate = useNavigate()
  const settings = useFinanceSettings()
  const { format } = useCurrency(settings)
  const currentUser = useCurrentUserName()
  const recordPayment = useRecordManualPayment(schoolId)
  const rereadInvoice = useRereadInvoice(schoolId)
  const { data: knownPayments } = useInvoicePayments(schoolId, invoice.id)

  const due = invoice.amountDue ?? 0

  const [amountText, setAmountText] = useState('')
  // FIT-6: the wallets only on PABSON schools.
  const gateways = manualMethodsFor(useSchoolArchetype(), useFinanceFlag('finCounterCard'))
  const [gateway, setGateway] = useState<ManualPaymentGateway>('cash')
  const wallet = isWalletMethod(gateway)
  const [reference, setReference] = useState('')
  const schoolToday = useSchoolToday()
  const [paidDate, setPaidDate] = useState(schoolToday)
  const paidDateTouched = useRef(false)
  const [note, setNote] = useState('')
  const [result, setResult] = useState<RecordedResult | null>(null)
  const [uncertain, setUncertain] = useState<Uncertain | null>(null)
  const [confirmingChange, setConfirmingChange] = useState(false)
  // Payments on the invoice before the request went out, and what it asked
  // for: a new payment matching it after a lost answer is that request.
  const paymentIdsBefore = useRef<Set<string> | null>(null)
  const attempted = useRef<{ amount: number; gateway: ManualPaymentGateway } | null>(null)

  // One key per REQUEST, reused across retries of that same request: a
  // submit retried after a timeout is the case idempotency exists for. A
  // changed request (the cashier edited the amount) gets a new key, so the
  // server never answers it with the first request's payment.
  const idempotencyRef = useRef<{ signature: string; key: string } | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)

  // An untouched date follows the school's day, except while a request is
  // held for retry: its body must not change under the cashier.
  useEffect(() => {
    if (!paidDateTouched.current && !idempotencyRef.current) setPaidDate(schoolToday)
  }, [schoolToday])

  // Reset ONLY when the drawer transitions closed→open (see file JSDoc).
  const wasOpen = useRef(false)
  useEffect(() => {
    if (open && !wasOpen.current) {
      setAmountText(amountInputValue(due))
      setGateway('cash')
      setReference('')
      paidDateTouched.current = false
      setPaidDate(schoolToday)
      setNote('')
      setResult(null)
      idempotencyRef.current = null
      setSubmitError(null)
      setUncertain(null)
      setConfirmingChange(false)
      paymentIdsBefore.current = null
      attempted.current = null

      const held = heldPayments(schoolId).find((h) => h.from === 'drawer' && h.dto.invoiceId === invoice.id)
      if (held) {
        const { dto } = held
        const method = dto.gateway as ManualPaymentGateway
        setAmountText(amountInputValue(dto.amount))
        setGateway(method)
        setReference(dto.referenceNumber ?? '')
        setNote(dto.notes ?? '')
        paidDateTouched.current = true
        setPaidDate(dto.paidDate ?? schoolToday)
        idempotencyRef.current = { signature: JSON.stringify(dto), key: held.key }
        attempted.current = { amount: dto.amount, gateway: method }
        paymentIdsBefore.current = held.paymentIdsBefore ? new Set(held.paymentIdsBefore) : null
        void checkLanded()
      }
    }
    wasOpen.current = open
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs on the closed→open transition only
  }, [open, due, schoolToday])

  const amount = useMemo(() => parseAmountInput(amountText), [amountText])

  const validationError = validateRecordPayment({ amount, amountDue: due, gateway, reference, paidDate, schoolToday })
  const over = validationError === 'overpayment' || validationError === 'over_cap'
  const valid = validationError === null
  const partial = valid && amount < due
  const locked = uncertain !== null
  // Money taken at the counter for this student may already be on this invoice.
  const atCounter = useHeldPayments(schoolId).some((h) => h.from === 'counter' && h.students.includes(invoice.studentId))
  const online = useOnlineStatus()
  const adHint = adSubOf(paidDate, settings)

  const resultFrom = (payment: Payment, remainingAfter: number | null, recovered: boolean): RecordedResult => ({
    amount: typeof payment.amount === 'number' ? payment.amount : attempted.current?.amount ?? amount,
    gateway: isManualGateway(payment.gateway) ? payment.gateway : gateway,
    paidDate: schoolDayOf(payment.paidAt) ?? paidDate,
    receiptNumber: payment.receiptNumber,
    paymentId: payment.id,
    remainingAfter,
    recovered,
  })

  /** The one new payment matching the request, if the re-read shows it. */
  const landedIn = (payments: Payment[]): Payment | undefined => {
    const before = paymentIdsBefore.current
    const asked = attempted.current
    if (!before || !asked) return undefined
    const matches = payments.filter(
      (p) =>
        !before.has(p.id) &&
        p.status === 'completed' &&
        p.gateway === asked.gateway &&
        roundMoney(p.amount) === roundMoney(asked.amount),
    )
    return matches.length === 1 ? matches[0] : undefined
  }

  const checkLanded = async () => {
    setUncertain('checking')
    try {
      const fresh = await rereadInvoice(invoice.id)
      const landed = landedIn(fresh.payments)
      if (landed) {
        if (idempotencyRef.current) releasePayment(schoolId, idempotencyRef.current.key)
        idempotencyRef.current = null
        setUncertain(null)
        setSubmitError(null)
        setResult(resultFrom(landed, fresh.invoice.amountDue ?? null, true))
        return
      }
      setUncertain('not_found')
    } catch {
      setUncertain('check_failed')
    }
  }

  const confirmChange = () => {
    if (idempotencyRef.current) releasePayment(schoolId, idempotencyRef.current.key)
    idempotencyRef.current = null
    setUncertain(null)
    setConfirmingChange(false)
    setSubmitError(null)
  }

  const submit = async () => {
    if (!valid || recordPayment.isPending || atCounter || !online) return
    if (uncertain === 'checking' || uncertain === 'check_failed') return
    if (!uncertain) {
      paymentIdsBefore.current = knownPayments ? new Set(knownPayments.map((p) => p.id)) : null
    }
    attempted.current = { amount, gateway }
    setSubmitError(null)
    const dto = {
      invoiceId: invoice.id,
      gateway,
      amount,
      referenceNumber: gateway === 'cash' ? undefined : reference.trim() || undefined,
      notes: note.trim() || undefined,
      paidDate,
    }
    const signature = JSON.stringify(dto)
    if (idempotencyRef.current?.signature !== signature) {
      idempotencyRef.current = { signature, key: crypto.randomUUID() }
    }
    // Held before it goes out: the page may be left while it is in flight.
    const { key } = idempotencyRef.current
    holdPayment(schoolId, {
      dto,
      key,
      from: 'drawer',
      students: [invoice.studentId],
      paymentIdsBefore: paymentIdsBefore.current ? [...paymentIdsBefore.current] : null,
    })
    try {
      const payment: Payment = await recordPayment.mutateAsync({ ...dto, idempotencyKey: key })
      releasePayment(schoolId, key)
      idempotencyRef.current = null
      setUncertain(null)
      // The panel reports what the SERVER recorded and what it says is still
      // owed; a figure worked out here from the form would be stale whenever
      // an earlier attempt also landed. No toast: the panel says it, and a
      // toast would sit over the footer buttons.
      const fromResponse = invoiceAmountDueOf(payment)
      const recorded = resultFrom(payment, fromResponse, false)
      setResult(recorded)
      if (fromResponse === null) {
        void rereadInvoice(invoice.id)
          .then(({ invoice: fresh }) =>
            setResult((current) =>
              current && current.paymentId === recorded.paymentId
                ? { ...current, remainingAfter: fresh.amountDue ?? null }
                : current,
            ),
          )
          .catch(() => undefined)
      }
    } catch (err) {
      const code = extractApiErrorCode(err) ?? ''
      // Either way the old key cannot record this request: drop it, so pressing
      // Record again sends this request under a new key.
      const keyDone = code === 'PAYMENT_IDEMPOTENCY_KEY_VOIDED' || code === 'IDEMPOTENCY_KEY_REUSED'
      if (keyDone) idempotencyRef.current = null
      const inFlight = code === 'IDEMPOTENCY_REQUEST_IN_FLIGHT'
      const unanswered = !keyDone && mayHaveRecorded(err, uncertain !== null)
      if (!unanswered) releasePayment(schoolId, key)
      if (unanswered) {
        setSubmitError(inFlight ? t('recordPayment.drawer.inFlight') : t('recordPayment.drawer.mayBeRecorded'))
        await checkLanded()
        return
      }
      const message =
        code === 'IDEMPOTENCY_REQUEST_IN_FLIGHT'
          ? t('recordPayment.drawer.inFlight')
          : extractValidationErrors(err)[0]?.message ?? currencyRefusal(err, t) ?? paidDateRefusal(err, t) ?? extractApiMessage(err) ?? t('recordPayment.recordFailed')
      // Said in the drawer, not in a toast: a toast sits over the footer and
      // hides the Record button the cashier needs next.
      setSubmitError(keyDone ? `${message} ${t('recordPayment.allocation.voidedKeyRetry')}` : message)
    }
  }

  const footer = result ? (
    <>
      <Button variant="ghost" onClick={onClose}>
        {t('recordPayment.drawer.done')}
      </Button>
      <Button
        onClick={() =>
          navigate({
            to: '/payments/$paymentId/receipt',
            params: { paymentId: result.paymentId },
            search: { invoiceId: invoice.id },
          })
        }
      >
        <ReceiptText className="mr-1.5 h-4 w-4" />
        {t('recordPayment.drawer.viewReceipt')}
      </Button>
    </>
  ) : confirmingChange ? (
    <>
      <Button variant="ghost" onClick={() => setConfirmingChange(false)}>
        {t('recordPayment.drawer.changeKeep')}
      </Button>
      <Button variant="danger" onClick={confirmChange}>
        {t('recordPayment.drawer.changeConfirm')}
      </Button>
    </>
  ) : uncertain === 'check_failed' ? (
    <>
      <Button variant="ghost" onClick={onClose}>
        {t('actions.cancel')}
      </Button>
      <Button onClick={() => void checkLanded()}>{t('recordPayment.drawer.checkAgain')}</Button>
    </>
  ) : uncertain ? (
    <>
      <Button
        variant="outline"
        onClick={() => setConfirmingChange(true)}
        disabled={recordPayment.isPending || uncertain === 'checking'}
      >
        {t('recordPayment.drawer.changePayment')}
      </Button>
      <Button
        onClick={() => void submit()}
        disabled={!valid || recordPayment.isPending || uncertain === 'checking' || !online}
      >
        {recordPayment.isPending || uncertain === 'checking' ? (
          <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
        ) : (
          <Wallet className="mr-1.5 h-4 w-4" />
        )}
        {uncertain === 'checking'
          ? t('recordPayment.drawer.checking')
          : t('recordPayment.drawer.recordAgain', { amount: format(amount) })}
      </Button>
    </>
  ) : (
    <>
      <Button variant="ghost" onClick={onClose} disabled={recordPayment.isPending}>
        {t('actions.cancel')}
      </Button>
      <Button onClick={() => void submit()} disabled={!valid || recordPayment.isPending || atCounter || !online}>
        {recordPayment.isPending ? (
          <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
        ) : (
          <Wallet className="mr-1.5 h-4 w-4" />
        )}
        {recordPayment.isPending
          ? t('recordPayment.drawer.recording')
          : amount > 0
            ? t('recordPayment.drawer.recordAmount', { amount: format(amount) })
            : t('recordPayment.title')}
      </Button>
    </>
  )

  return (
    <FinanceDrawerShell
      open={open}
      onClose={onClose}
      title={t('recordPayment.title')}
      subtitle={`${invoice.invoiceNumber} · ${invoice.studentName}`}
      icon={<Wallet className="h-5 w-5" />}
      footer={footer}
      closeDisabled={recordPayment.isPending || uncertain === 'checking'}
    >
      {result ? (
        <SuccessPanel result={result} format={format} settings={settings} t={t} />
      ) : (
        <div className="space-y-5">
          {submitError && (
            <p
              role="alert"
              className="rounded-xl border border-[rgb(var(--state-danger-border))] bg-[rgb(var(--state-danger-bg))] px-3 py-2 text-sm text-[rgb(var(--state-danger-fg))]"
            >
              {submitError}
            </p>
          )}
          {!online && (
            <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">
              {t('heldPayment.offline')}
            </p>
          )}
          {atCounter && (
            <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">
              {t('heldPayment.atCounter')}
            </p>
          )}
          {uncertain && (
            <p role="status" className="text-sm text-[rgb(var(--text-secondary))]">
              {uncertain === 'checking'
                ? t('recordPayment.drawer.checking')
                : uncertain === 'not_found'
                  ? t('recordPayment.drawer.notFoundYet')
                  : t('recordPayment.drawer.checkFailed')}
            </p>
          )}
          {confirmingChange && (
            <p
              role="alert"
              className="rounded-xl border border-[rgb(var(--state-warning-border))] bg-[rgb(var(--state-warning-bg))] px-3 py-2 text-sm text-[rgb(var(--state-warning-fg))]"
            >
              {t('recordPayment.drawer.changeWarning')}
            </p>
          )}
          {/* Amount */}
          <div>
            <div className="mb-1.5 flex items-baseline justify-between">
              <label
                htmlFor="record-payment-amount"
                className="text-sm font-medium text-[rgb(var(--text-secondary))]"
              >
                {t('recordPayment.drawer.amountLabel')}
              </label>
              <span className="text-xs text-[rgb(var(--text-tertiary))]">
                {t('recordPayment.drawer.dueHint', { amount: format(due) })}
              </span>
            </div>
            <Input
              id="record-payment-amount"
              inputMode="decimal"
              onFocus={(e) => e.currentTarget.select()}
              autoComplete="off"
              prefix={
                <span className="text-xs font-semibold text-[rgb(var(--text-tertiary))]">
                  {invoice.currency}
                </span>
              }
              invalid={over}
              disabled={locked}
              value={amountText}
              onChange={(e) => setAmountText(sanitizeAmountInput(e.target.value, amountText))}
              aria-label={t('recordPayment.drawer.amountLabel')}
            />
            {validationError === 'overpayment' && (
              <p className="mt-1.5 text-xs text-[rgb(var(--state-danger-fg))]">
                {t('recordPayment.drawer.overpayError', { max: format(due) })}
              </p>
            )}
            {validationError === 'over_cap' && (
              <p className="mt-1.5 text-xs text-[rgb(var(--state-danger-fg))]">
                {t('recordPayment.drawer.overCapError', { max: format(MANUAL_PAYMENT_MAX) })}
              </p>
            )}
            {partial && (
              <p className="mt-1.5 text-xs text-[rgb(var(--text-tertiary))]">
                {t('recordPayment.drawer.partialHint', { amount: format(due - amount) })}
              </p>
            )}
            {/* This drawer pays one invoice. Other invoices and a previous
                balance are collected together on the Record Payment page. */}
            {!locked && (
              <button
                type="button"
                onClick={() =>
                  navigate({
                    to: '/counter',
                    search: { studentId: invoice.studentId },
                    state: carryName(invoice.studentName),
                  })
                }
                className="mt-2 text-xs font-medium text-[rgb(var(--state-info-fg))] underline-offset-4 hover:underline"
              >
                {t('recordPayment.drawer.payEverything')}
              </button>
            )}
            <div className="mt-2 flex gap-1.5">
              <AmountChip
                label={t('recordPayment.drawer.chipFull')}
                disabled={locked}
                onClick={() => setAmountText(amountInputValue(due))}
              />
              <AmountChip
                label={t('recordPayment.drawer.chipHalf')}
                disabled={locked}
                onClick={() => setAmountText(String(Math.floor(due / 2)))}
              />
            </div>
          </div>

          {/* Method */}
          <div>
            <p className="mb-1.5 text-sm font-medium text-[rgb(var(--text-secondary))]">
              {t('recordPayment.drawer.methodLabel')}
            </p>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('recordPayment.drawer.methodLabel')}>
              {gateways.map((key) => {
                const on = gateway === key
                return (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    disabled={locked}
                    onClick={() => setGateway(key)}
                    className={cn(
                      'flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-sm font-medium transition-colors',
                      on
                        ? 'border-[rgb(var(--state-success-border))] bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]'
                        : 'border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary))] text-[rgb(var(--text-primary))] hover:border-[rgb(var(--border-strong))]'
                    )}
                  >
                    {methodName(key, t)}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Reference (non-cash) */}
          {gateway !== 'cash' && (
            <div>
              <div className="mb-1.5 flex items-baseline justify-between">
                <label
                  htmlFor="record-payment-reference"
                  className="text-sm font-medium text-[rgb(var(--text-secondary))]"
                >
                  {t(wallet ? 'recordPayment.drawer.walletReferenceLabel' : 'recordPayment.drawer.referenceLabel')}
                </label>
                <span id="record-payment-reference-hint" className="text-xs text-[rgb(var(--text-tertiary))]">
                  {wallet
                    ? t('recordPayment.drawer.walletHint')
                    : t('recordPayment.drawer.referenceHint', {
                        method: methodName(gateway, t),
                      })}
                </span>
              </div>
              <Input
                id="record-payment-reference"
                className="font-mono"
                disabled={locked}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                aria-describedby="record-payment-reference-hint"
                placeholder={
                  wallet
                    ? t('recordPayment.walletReferencePlaceholder')
                    : gateway === 'bank_transfer'
                      ? t('recordPayment.bankReferencePlaceholder')
                      : t('recordPayment.chequeReferencePlaceholder')
                }
              />
            </div>
          )}

          {/* Date + received by */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="record-payment-date"
                className="mb-1.5 block text-sm font-medium text-[rgb(var(--text-secondary))]"
              >
                {t('recordPayment.drawer.dateLabel')}
              </label>
              <DateInput
                id="record-payment-date"
                calendarSystem={settings.calendarSystem}
                value={paidDate}
                max={schoolToday}
                today={schoolToday}
                disabled={locked}
                onChange={(iso) => {
                  paidDateTouched.current = true
                  setPaidDate(iso)
                }}
              />
              {paidDate && (
                <p className="mt-1 text-xs text-[rgb(var(--text-tertiary))]" data-testid="record-payment-date-tenant">
                  {formatDate(paidDate, settings)}
                  {adHint && ` · ${adHint}`}
                </p>
              )}
              {validationError === 'paid_date_required' && (
                <p role="alert" className="mt-1.5 text-xs text-[rgb(var(--state-danger-fg))]">
                  {t('recordPayment.paidDateRequired')}
                </p>
              )}
              {validationError === 'paid_date_future' && (
                <p role="alert" className="mt-1.5 text-xs text-[rgb(var(--state-danger-fg))]">
                  {t('recordPayment.paidDateFuture')}
                </p>
              )}
            </div>
            {currentUser && (
              <div>
                <label
                  htmlFor="record-payment-received-by"
                  className="mb-1.5 block text-sm font-medium text-[rgb(var(--text-secondary))]"
                >
                  {t('recordPayment.drawer.receivedBy')}
                </label>
                <Input id="record-payment-received-by" value={currentUser} readOnly />
              </div>
            )}
          </div>

          {/* Note */}
          <div>
            <div className="mb-1.5 flex items-baseline justify-between">
              <label
                htmlFor="record-payment-note"
                className="text-sm font-medium text-[rgb(var(--text-secondary))]"
              >
                {t('recordPayment.drawer.noteLabel')}
              </label>
              <span className="text-xs text-[rgb(var(--text-tertiary))]">
                {t('recordPayment.drawer.noteHint')}
              </span>
            </div>
            <Textarea
              id="record-payment-note"
              rows={3}
              disabled={locked}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('recordPayment.drawer.notePlaceholder')}
            />
          </div>

          <div className="flex items-start gap-2.5 rounded-lg border border-[rgb(var(--state-info-border)/0.35)] bg-[rgb(var(--state-info-bg)/0.55)] px-3 py-2.5 text-xs leading-relaxed text-[rgb(var(--text-secondary))]">
            <Info className="mt-0.5 h-3.5 w-3.5 flex-none text-[rgb(var(--state-info-fg))]" />
            <span>{t('recordPayment.drawer.infoNote')}</span>
          </div>
        </div>
      )}
    </FinanceDrawerShell>
  )
}

function AmountChip({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="rounded-full disabled:opacity-50 border border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-secondary))] px-2.5 py-1 text-xs text-[rgb(var(--text-secondary))] transition-colors hover:border-[rgb(var(--state-success-border))] hover:text-[rgb(var(--state-success-fg))]"
    >
      {label}
    </button>
  )
}

function SuccessPanel({
  result,
  format,
  settings,
  t,
}: {
  result: RecordedResult
  format: (n: number) => string
  settings: ReturnType<typeof useFinanceSettings>
  t: (key: string, options?: Record<string, unknown>) => string
}) {
  return (
    <div className="px-2 pb-1 pt-6 text-center">
      <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full border border-[rgb(var(--state-success-border)/0.4)] bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))] motion-safe:animate-fade-in">
        <Check className="h-6 w-6" strokeWidth={2.4} />
      </div>
      <p className="figure tabular-nums text-[rgb(var(--text-primary))]">
        {format(result.amount)}
      </p>
      <p className="mt-1.5 text-sm leading-relaxed text-[rgb(var(--text-secondary))]">
        {t('recordPayment.drawer.doneVia', {
          method: methodName(result.gateway, t),
          date: formatDate(result.paidDate, settings),
        })}
        <br />
        {result.remainingAfter === null
          ? null
          : result.remainingAfter <= 0
            ? t('recordPayment.drawer.donePaidInFull')
            : t('recordPayment.drawer.doneRemains', { amount: format(result.remainingAfter) })}
      </p>
      {result.recovered && (
        <p className="mt-2 text-xs text-[rgb(var(--text-tertiary))]">
          {t('recordPayment.drawer.recoveredNote')}
        </p>
      )}
      {result.receiptNumber && (
        <span className="mt-4 inline-flex items-center gap-2 rounded-full border border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-secondary))] px-3.5 py-1.5 text-xs text-[rgb(var(--text-primary))]">
          <ReceiptText className="h-3.5 w-3.5" />
          {result.receiptNumber}
        </span>
      )}
    </div>
  )
}
