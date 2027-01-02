/**
 * Refund a completed payment (FIN-3.7).
 *
 * - Prefills what is left to refund (amount less completed refunds), from a
 *   fresh read of the payment, and says why Refund is disabled.
 * - Sends an idempotency key bound to the request (payment, amount, reason):
 *   a retry after a lost answer reuses it, an edited request gets a new one.
 * - Maps the server's refund refusals to plain language and re-reads the
 *   payment, so the figures on screen are the server's.
 * - Names the bills the money goes back from. Where the school's money rules are
 *   on, asks which of them and how it goes back.
 * - Two modes (FIN-5.8), each with its consequence spelled out:
 *   `return_money` (default): the amount becomes due again on the invoice;
 *   `price_reduced`: the charge comes down and nothing becomes due. The
 *   second is offered only while charge adjustments are on, only for a
 *   payment made against a single invoice, and only to a Principal at the
 *   school or a TenantAdmin (a concession).
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import type { CreateRefundWithModeDto, RefundBill, RefundReturnMethod } from '@aibrains/shared-types'
import { Check, WifiOff } from 'lucide-react'
import { RadioGroup, Segmented, Skeleton, cn, useOnlineStatus } from '@edforge/ui'
import { Input } from '@edforge/ui/forms'
import { useTranslation } from '@edforge/i18n'
import { billedFor } from '../../../lib/billed-for'
import type { CreateRefundDto, Payment, RefundMode } from '@edforge/types'
import { useInvoice, usePayment, usePaymentReceipt } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { amountInputValue, parseAmountInput, roundMoney, sanitizeAmountInput } from '../../../utils/amount'
import { extractApiErrorBody, extractApiErrorCode, extractApiMessage } from '../../../lib/api-validation-errors'
import { formatPaymentGateway } from '../invoice-detail/gateway-label'
import { markChargeAdjustmentsDisabled, useChargeAdjustmentsEnabled } from '../../../lib/charge-adjustments'
import { useIsConcessionApprover } from '@edforge/abac'
import { canReducePrice } from './refund-mode'
import { paymentShareRows } from '../receipt/receipt-shares'
import { FinanceSheet } from '../../shared/FinanceSheet'
import { ReadFailed } from '../../shared/ReadFailed'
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

const LABEL = 'text-phone-footnote font-semibold leading-[1.4]'
const LIST = 'overflow-hidden rounded-xl bg-[rgb(var(--background-tertiary))] text-sm leading-[1.55] text-text-primary'
const ROW = 'flex min-h-12 items-center justify-between gap-3 px-4'
const ROW_VALUE = 'flex-none text-phone-footnote leading-[1.4] text-text-secondary tabular-nums'

/** A refund as sent: with the money rules on it also names the bills and how it goes back. */
export type RefundSend = CreateRefundDto & Pick<CreateRefundWithModeDto, 'bills' | 'returnMethod'>

/**
 * The ways the server can give money back. `original_method` is the only one
 * that covers a check or a card, so each is offered only for such a payment.
 */
function returnWays(gateway: Payment['gateway']): { value: RefundReturnMethod; key: string }[] {
  const cash = { value: 'cash' as const, key: 'cash' }
  const bank = { value: 'bank_transfer' as const, key: 'bank' }
  if (gateway === 'cash' || gateway === 'bank_transfer') return [cash, bank]
  return gateway === 'cheque'
    ? [cash, { value: 'original_method', key: 'check' }, bank]
    : [cash, bank, { value: 'original_method', key: 'same' }]
}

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
  rules,
  approver,
  offline,
  onConfirm,
  onCancel,
}: {
  payment: Payment
  schoolId: string
  isPending: boolean
  /** Sends the refund to the principal instead of paying it. */
  ask?: boolean
  /** The school's money rules are on, so the server takes how the money goes back and which bills. */
  rules?: boolean
  /** Who decides an asked refund. */
  approver: string
  /** Why it can't be sent, when the connection went while this was open. */
  offline?: string
  /** Records the refund; rejects with the API error when the server refuses. */
  onConfirm: (data: RefundSend) => Promise<void>
  onCancel: () => void
}) {
  const { t, i18n } = useTranslation('payments')
  const settings = useFinanceSettings()
  const money = useCurrency(settings)
  // Whole amounts read without cents, as the drawing has them.
  const format = useCallback((n: number) => (Number.isInteger(n) ? money.formatWhole(n) : money.format(n)), [money.format, money.formatWhole]) // eslint-disable-line react-hooks/exhaustive-deps
  const currencySign = money.formatWhole(0).replace(/\s*[0-9०-९].*$/, '')
  const fresh = usePayment(listed.id, schoolId)
  const payment = fresh.data ?? listed
  // For the number of the one bill a payment paid, which the payment itself may not carry.
  const paid = usePaymentReceipt(listed.id, schoolId)
  // The money is read again as the sheet opens; until it answers, no figure is offered.
  const reread = fresh.refetch
  useEffect(() => {
    void reread?.()
  }, [reread])
  const reading = !!fresh.isFetching && !fresh.isFetchedAfterMount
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
  const concession = useIsConcessionApprover(schoolId)
  const [chosenMode, setMode] = useState<RefundMode>('return_money')
  const priceReducedBlock = !concession ? 'approverOnly' : !singleInvoice ? 'singleInvoiceOnly' : null
  const mode: RefundMode = adjustmentsOn && !priceReducedBlock ? chosenMode : 'return_money'
  const [submitError, setSubmitError] = useState<string | null>(null)
  // After a lost answer the receipt is read before anything can be sent, to learn whether that refund went in.
  const [checking, setChecking] = useState<'reading' | 'failed' | null>(() => (sentRefunds(listed.id).length ? 'reading' : null))
  const [landed, setLanded] = useState<number | null>(null)
  useEffect(() => {
    if (checking !== 'reading') return
    let open = true
    void (async () => {
      const read = await Promise.resolve(fresh.refetch?.()).catch(() => ({ isError: true, data: undefined }))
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

  const shares = paymentShareRows(payment)
  const billName = (share: (typeof shares)[number], i: number) =>
    share.kind === 'previous'
      ? t('receiptPage.previousDues')
      : [share.invoiceNumber ?? (shares.length === 1 ? paid.data?.invoiceNumber : undefined) ?? t('paymentsList.refundSheet.bill', { number: i + 1 }), shares.length > 1 ? share.studentName : undefined]
          .filter(Boolean)
          .join(' · ')
  // With several bills, a choice needs each one's own figure: once part of the payment has gone back, it no longer says what is left on each.
  // The one bill a payment paid says what it was for, as the receipt behind does.
  const one = shares.length === 1 && shares[0]!.kind === 'invoice' ? shares[0]! : undefined
  const billRead = useInvoice(schoolId, one?.invoiceId ?? '')
  const bill = billRead.data
  // The money waits for the bill it paid: its state is what the person giving money back has to see.
  const billUnread = !!one?.invoiceId && !bill && billRead.isError
  const billReading = !!one?.invoiceId && !bill && !billRead.isError
  const billFor = one
    ? [
        billedFor((paid.data?.lineItems ?? []).map((line) => line.description), i18n?.language?.startsWith('ne') ? 'ne' : 'en'),
        bill?.amountDue === 0 && bill.status !== 'cancelled' && bill.status !== 'written_off' ? t('receiptPage.nowPaid') : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : ''
  const billChoice =
    rules && mode === 'return_money' && (shares.length === 1 || totalRefunded === 0) && shares.every((share) => share.kind === 'invoice' && share.invoiceId)
      ? shares
      : []
  const [unpicked, setUnpicked] = useState<string[]>([])
  const picked = billChoice.filter((share) => !unpicked.includes(share.invoiceId!))
  const pickedTotal = (rows: typeof picked) => roundMoney(rows.reduce((sum, share) => sum + share.amount, 0))
  const limit = billChoice.length ? Math.min(pickedTotal(picked), maxRefundable) : maxRefundable
  const toggle = (invoiceId: string) => {
    const next = unpicked.includes(invoiceId) ? unpicked.filter((id) => id !== invoiceId) : [...unpicked, invoiceId]
    setUnpicked(next)
    amountTouched.current = true
    setAmountNotice(null)
    setAmount(amountInputValue(pickedTotal(billChoice.filter((share) => !next.includes(share.invoiceId!)))))
  }
  const ways = rules ? returnWays(payment.gateway) : []
  const [chosenWay, setWay] = useState<RefundReturnMethod | null>(null)
  const wayDefault = payment.gateway === 'cash' || payment.gateway === 'bank_transfer' ? payment.gateway : 'original_method'
  const way = ways.find((w) => w.value === (chosenWay ?? wayDefault))
  const how = way ? t(`paymentsList.refundSheet.how.${way.key}`) : ''

  const parsedAmount = parseAmountInput(amount)
  const blocker = offline
    ? offline
    : failure === 'recorded'
      ? t('paymentsList.refundSheet.closeFirst')
      : checking
        ? t(checking === 'reading' ? 'paymentsList.refundSheet.checking' : 'paymentsList.refundSheet.unread')
        : fresh.isError
          ? t('paymentsList.refundSheet.unread')
          : billUnread || billReading
            ? t(billUnread ? 'paymentsList.refundSheet.billUnread' : 'paymentsList.refundSheet.billReading')
          : maxRefundable <= 0
            ? t('paymentsList.refundBlocked.nothingLeft')
            : billChoice.length && !picked.length
              ? t('paymentsList.refundBlocked.bill')
              : !amount.trim() || parsedAmount <= 0
                ? t('paymentsList.refundBlocked.amount')
                : parsedAmount > limit
                  ? t('paymentsList.exceedsRefundable', { amount: format(limit) })
                  : !reason.trim()
                    ? t('paymentsList.refundBlocked.reason')
                    : null

  const submit = async () => {
    if (blocker || isPending || !online) return
    setConfirming(false)
    setSubmitError(null)
    setFailure(null)
    const bills: RefundBill[] | undefined = billChoice.length
      ? picked.map((share) => ({ invoiceId: share.invoiceId!, amount: picked.length > 1 ? share.amount : parsedAmount }))
      : undefined
    const returnMethod = way?.value
    const request = { paymentId: payment.id, amount: parsedAmount, reason: reason.trim(), mode }
    const billsSent = bills && JSON.stringify(bills)
    // The reason and the way back are left out of the match: the server refuses a used key with other words, rather than paying twice.
    const same = (entry: { amount: number; mode: string; bills?: string }) => entry.amount === request.amount && entry.mode === mode && entry.bills === billsSent
    const entry = sentRefunds(payment.id).find(same) ?? { amount: request.amount, mode, ...(billsSent && { bills: billsSent }), key: crypto.randomUUID(), before: completedIds(payment) }
    const settle = () => keepSentRefunds(payment.id, sentRefunds(payment.id).filter((other) => other.key !== entry.key))
    // Asking moves no money and has its own keys.
    if (!ask) keepSentRefunds(payment.id, [...sentRefunds(payment.id).filter((other) => !same(other)), entry])
    try {
      await onConfirm({
        amount: request.amount,
        reason: request.reason,
        idempotencyKey: entry.key,
        ...(mode === 'price_reduced' && { mode }),
        ...(bills && { bills }),
        ...(returnMethod && { returnMethod }),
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

  const actionLabel = () =>
    failure && failure !== 'recorded'
      ? t('paymentsList.refundSheet.tryAgain')
      : t(ask ? 'paymentsList.refundSheet.ask' : 'paymentsList.refundSheet.refund', { amount: format(parsedAmount > 0 ? parsedAmount : maxRefundable) })
  const failed = () => ({
    what: t(ask ? 'paymentsList.refundSheet.failedAsk' : 'paymentsList.refundSheet.failed'),
    rest: [
      submitError,
      failure === 'refused'
        ? t(ask ? 'paymentsList.refundSheet.nothingAsk' : 'paymentsList.refundSheet.nothing', { name: approver })
        : t(ask ? 'paymentsList.refundSheet.unknownAsk' : 'paymentsList.refundSheet.unknown', { name: approver }),
    ]
      .filter(Boolean)
      .map((part) => part!.replace(/([^.!?।])$/, '$1.'))
      .join(' '),
  })
  const method = formatPaymentGateway(payment.gateway, t).toLocaleLowerCase()
  const named = payment.payerName
  const amountText = format(parsedAmount > 0 ? parsedAmount : maxRefundable)
  const title = t(ask ? 'receiptPage.askRefund' : 'paymentsList.refundPayment')
  // Paying back and asking are both said back before anything is sent.
  const press = () => {
    if (blocker || isPending || reading || !online) return
    setConfirming(true)
  }
  const consequence =
    adjustmentsOn && !ask ? t(`paymentsList.refundMode.${mode}.consequence`) : t(ask ? 'receiptPage.askRefundNote' : 'paymentsList.refundConsequence')

  if (confirming) {
    const back = () => setConfirming(false)
    return ask ? (
      <FinanceSheet
        key="confirm"
        title={t('paymentsList.refundSheet.askTitle', { name: approver, amount: amountText })}
        cancelLabel={t('paymentsList.refundSheet.goBack')}
        confirmLabel={t('paymentsList.refundSheet.send', { name: approver })}
        tone="plain"
        busy={isPending}
        confirmDisabled={!online}
        onClose={back}
        onConfirm={() => void submit()}
      >
        <p className="mb-1.5">
          {t('paymentsList.refundSheet.askBody', { number: payment.receiptNumber ?? '', name: approver })}
          {how && ` ${t('paymentsList.refundSheet.askHow', { amount: amountText, how })}`}
        </p>
        {!online && <p role="status">{t('paymentsList.refundSheet.offline')}</p>}
      </FinanceSheet>
    ) : (
      <FinanceSheet
        key="confirm"
        title={
          named
            ? t('paymentsList.refundSheet.confirmTo', { amount: amountText, payer: named })
            : t('paymentsList.refundSheet.confirm', { amount: amountText })
        }
        cancelLabel={t('paymentsList.refundSheet.dont')}
        confirmLabel={t('paymentsList.refundSheet.refund', { amount: amountText })}
        tone="danger"
        busy={isPending}
        confirmDisabled={!online}
        onClose={back}
        onConfirm={() => void submit()}
      >
        <p className="mb-1.5">
          {how
            ? t(named ? 'paymentsList.refundSheet.goesToBy' : 'paymentsList.refundSheet.goesBackBy', { amount: amountText, payer: named, how })
            : t(named ? 'paymentsList.refundSheet.goesTo' : 'paymentsList.refundSheet.goesBack', { amount: amountText, payer: named })}{' '}
          {consequence} {t('paymentsList.refundSheet.final')}
        </p>
        {!online && <p role="status">{t('paymentsList.refundSheet.offline')}</p>}
      </FinanceSheet>
    )
  }

  return (
    <FinanceSheet
      key="form"
      title={title}
      onClose={onCancel}
      onConfirm={press}
      confirmLabel={actionLabel()}
      confirmTestId="refund-submit"
      confirmDisabled={reading || blocker !== null || !online}
      tone={failure && failure !== 'recorded' ? 'filled' : ask ? 'plain' : 'danger'}
      busy={isPending}
      failed={failure && failure !== 'recorded' ? failed() : undefined}
    >
      {reading ? (
        <div aria-busy="true" aria-label={t('paymentsList.refundSheet.reading')}>
          <Skeleton className="h-3.5 w-3/5" />
          <Skeleton className="mt-3 h-13 w-full rounded-xl" />
          <Skeleton className="mt-4.5 h-14 w-full rounded-xl" />
          <div className="h-3.5" />
        </div>
      ) : (
        <>
          {!online && (
            <div className="rcp-note" role="status">
              <WifiOff aria-hidden="true" size={18} strokeWidth={1.75} />
              <span>
                <b>{t('paymentsList.refundSheet.noInternet')}</b> {t('paymentsList.refundSheet.offline')}
              </span>
            </div>
          )}
          <p className="mb-3.5">
            {[
              payment.receiptNumber,
              t(named ? 'paymentsList.refundSheet.takenFrom' : 'paymentsList.refundSheet.taken', { amount: format(payment.amount), method, payer: named }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {billUnread && <ReadFailed title={t('paymentsList.refundSheet.billUnread')} reads={[billRead]} />}
          {paid.isError && !paid.data && (
            <p role="status" className="mb-3.5 text-phone-footnote text-text-tertiary">
              {t('paymentsList.refundSheet.paidUnread')}
            </p>
          )}
          {billChoice.length > 0 ? (
            <div className="mb-3.5 flex flex-col gap-1.5">
              <span id="refund-bills-label" className={LABEL}>
                {t('paymentsList.refundSheet.refundFor')}
              </span>
              <div role="group" aria-labelledby="refund-bills-label" className={LIST}>
                {billChoice.map((share, i) => (
                  <label key={share.invoiceId} className={ROW}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={!unpicked.includes(share.invoiceId!)}
                      aria-label={billName(share, i)}
                      onClick={() => toggle(share.invoiceId!)}
                      className={cn(
                        'grid size-[22px] touch:size-[26px] flex-none place-items-center rounded-[var(--radius-xs)] border-[1.5px]',
                        unpicked.includes(share.invoiceId!)
                          ? 'border-[rgb(var(--border-primary))] text-transparent'
                          : 'border-[rgb(var(--action-primary-bg))] bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))]',
                      )}
                    >
                      <Check aria-hidden="true" size={15} strokeWidth={2.6} />
                    </button>
                    <span className="min-w-0 flex-1">
                      <span className={billFor ? 'block text-base font-medium leading-[1.4]' : undefined}>{billName(share, i)}</span>
                      {billFor && <span className="block text-phone-footnote leading-[1.4] text-text-secondary">{billFor}</span>}
                    </span>
                    <span className={ROW_VALUE}>{format(share.amount).replace(/^\D+/, '')}</span>
                  </label>
                ))}
              </div>
            </div>
          ) : (
            shares.length > 0 && <p className="mb-3.5">{t('paymentsList.refundSheet.forBills', { bills: shares.map(billName).join(', ') })}</p>
          )}
          <div className="mb-3.5 flex flex-col gap-1.5">
            <span className={LABEL} aria-hidden="true">
              {t('paymentsList.refundSheet.amount')}
            </span>
            <Input
              id="refund-amount"
              type="text"
              inputMode="decimal"
              aria-label={t('paymentsList.refundSheet.amount')}
              prefix={
                <label htmlFor="refund-amount" className="text-base font-medium leading-[1.4] text-text-secondary">
                  {currencySign}
                </label>
              }
              className="min-h-11 text-lg font-semibold"
              value={amount}
              // Several bills go back whole: the server needs each one's share, and only the ticks say them.
              readOnly={picked.length > 1}
              onChange={(e) => {
                amountTouched.current = true
                setAmountNotice(null)
                setAmount(sanitizeAmountInput(e.target.value, amount))
              }}
            />
            <p className="text-phone-footnote leading-5.5">
              {totalRefunded > 0
                ? `${t('paymentsList.refundSheet.upTo', { amount: format(maxRefundable) })} ${t('paymentsList.refundSheet.already', { amount: format(totalRefunded) })}`
                : t('paymentsList.refundSheet.upToAll', { amount: format(maxRefundable) })}
            </p>
            {amountNotice && (
              <p role="status" className="text-phone-footnote text-state-info-fg">
                {amountNotice}
              </p>
            )}
          </div>
          {way && (
            <div className="mb-3.5 flex flex-col gap-1.5">
              <span className={LABEL} aria-hidden="true">
                {t('paymentsList.refundSheet.giveBy')}
              </span>
              <Segmented
                aria-label={t('paymentsList.refundSheet.giveBy')}
                className="flex w-full [&>button]:flex-auto [&>button]:whitespace-nowrap"
                options={ways.map((w) => ({ value: w.value, label: t(`paymentsList.refundSheet.ways.${w.key}`) }))}
                value={way.value}
                onChange={setWay}
              />
            </div>
          )}
          <div className="mb-3.5 flex flex-col gap-1.5">
            <span className={LABEL} aria-hidden="true">
              {t('paymentsList.refundSheet.why')}
            </span>
            <Input
              id="refund-reason"
              aria-label={t('paymentsList.refundSheet.why')}
              className="min-h-11 text-base"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('paymentsList.refundReasonPlaceholder')}
            />
          </div>
          {adjustmentsOn && !ask && (
            <div className="mb-3.5">
              <p id="refund-mode-label" className={cn(LABEL, 'mb-1.5')}>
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
          )}
          {failure === 'recorded' && (
            <p role="alert" className="mb-3.5 text-state-danger-fg">
              {submitError}
            </p>
          )}
          {landed !== null && (
            <p role="status" className="mb-3.5">
              {t('paymentsList.refundSheet.lastRecorded', { amount: format(landed) })}
            </p>
          )}
          {blocker && online && !billUnread && <p className="text-phone-footnote text-text-tertiary">{blocker}</p>}
        </>
      )}
    </FinanceSheet>
  )
}
