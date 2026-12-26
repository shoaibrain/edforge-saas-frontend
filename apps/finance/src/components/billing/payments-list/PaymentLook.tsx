/**
 * One payment beside the Payments table, in the three shapes the list holds:
 * a payment received (its receipt, and refund and void as red words for who
 * may reverse money), one taken back (who, why, where the money went), and
 * one that waits for the principal (Approve and Decline, or Withdraw).
 */
import type { MouseEvent, ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Check, FileText, Printer, Share } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Button, QuickLookCard, QuickLookFacts, cn, focusRing } from '@edforge/ui'
import { useFamilySummary, useLedgerAudit, usePaymentReceipt, useRefundRequests, useUserDisplayNames, type PaperDelivery } from '@edforge/finance-services'
import type { Payment } from '@edforge/types'
import { takenBack, type PaymentRow, type TakenBack, type WaitingMoney } from '../../../lib/finance'
import { billedFor } from '../../../lib/billed-for'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'
import { paymentShareRows } from '../receipt/receipt-shares'

const LINK = cn('rounded font-medium text-tint no-underline hover:underline', focusRing)

/** The words every shape needs, made once by the page. */
export interface LookWords {
  name: string
  grade?: string
  money: (amount: number) => string
  /** A method by its name, and as the end of "by …". */
  methodOf: (gateway: string | undefined) => string
  byMethod: (gateway: string | undefined) => string
  dayOf: (iso: string) => string
  timeOf: (iso: string) => string
  /** The school's day a moment falls on. */
  dateOf: (iso: string) => string
  staffName: (userId: string) => string
}

interface CardProps {
  schoolId: string
  payment?: Payment
  words: LookWords
  onClose: () => void
}

function useLink() {
  const navigate = useNavigate()
  /** A plain press stays in the page; a new tab opens the address. */
  return (to: string, params: Record<string, string>) => (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    void navigate({ to, params: params as never, search: {} as never })
  }
}

function ReceiptLink({ payment, whole }: { payment: Payment; whole?: boolean }) {
  const { t } = useTranslation('payments')
  const link = useLink()
  if (!payment.receiptNumber) return whole ? null : <>—</>
  return (
    <a href={`/finance/payments/${payment.id}/receipt`} className={cn(LINK, whole && 'text-sm leading-5.5 touch:inline-flex touch:min-h-11 touch:items-center')} onClick={link('/payments/$paymentId/receipt', { paymentId: payment.id })}>
      {whole ? t('paymentsPage.look.open') : payment.receiptNumber}
    </a>
  )
}

/** Why the buttons above it are off. */
function WhyOff({ children }: { children: ReactNode }) {
  return <p role="status" className="m-0 basis-full text-phone-footnote leading-5.5 text-text-secondary">{children}</p>
}

function Card({ id, words, sub, lead, amount, under, facts, onClose, children }: { id: string; words: LookWords; sub?: string; lead: string; amount: number; under?: string; facts: readonly { term: string; value: ReactNode }[]; onClose: () => void; children?: ReactNode }) {
  const { t } = useTranslation('payments')
  const figure = words.money(amount)
  const symbol = /^\D+/.exec(figure)?.[0] ?? ''
  return (
    <QuickLookCard
      recordId={id}
      label={t('paymentsPage.look.label')}
      closeLabel={t('paymentsPage.look.close')}
      face={<Avatar name={words.name} personKind="student" decorative className="h-11 w-11" />}
      title={words.name}
      sub={sub}
      onClose={onClose}
      roomyClose
      actions={children}
    >
      <p className="rcp-sub m-0">{lead}</p>
      <p
        className={
          /* allow-arbitrary-spacing: the design's money figure, 40px on 44px */
          'm-0 mt-0.5 text-[40px] font-[650] leading-11 tracking-[-0.01em] tabular-nums text-text-primary'
        }
      >
        <small className="me-1 text-lg font-semibold leading-11 tracking-normal text-text-secondary">{symbol}</small>
        {figure.slice(symbol.length)}
      </p>
      {under && <p className="rcp-sub m-0 mt-1.5">{under}</p>}
      <div className="mt-3">
        <QuickLookFacts facts={facts} />
      </div>
    </QuickLookCard>
  )
}

export interface ReceivedJobs {
  onPrint: () => void
  onShare: () => void
  refund: { asks: boolean; onPress: () => void } | null
  undo: { asks: boolean; onPress: () => void } | null
}

/** How far the receipt got, in words; nothing when messaging didn't answer about it. */
function sentWords(delivery: PaperDelivery | undefined, k: (key: string) => string): string | undefined {
  if (!delivery) return undefined
  if (delivery.state === 'not_sent') return k('look.notYet')
  return delivery.deliveryKnown ? k(`look.delivery.${delivery.state}`) : k('look.sentUnknown')
}

export function ReceivedLook({ schoolId, payment, words, delivery, me, jobs, online, onClose }: CardProps & { payment: Payment; delivery?: PaperDelivery; me?: string; jobs: ReceivedJobs; online: boolean }) {
  const { t, i18n } = useTranslation('payments')
  const { num } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`paymentsPage.${key}`, o)
  const link = useLink()
  const receipt = usePaymentReceipt(payment.id, schoolId).data
  const family = useFamilySummary(schoolId, payment.familyId).data
  const shares = paymentShareRows(payment)
  const only = shares.length === 1 ? shares[0] : undefined
  const number = only?.invoiceNumber ?? payment.invoiceNumber ?? receipt?.invoiceNumber
  const what = only && receipt ? billedFor(receipt.lineItems.map((l) => l.description), i18n.language) : ''
  const paid =
    only?.kind === 'previous' ? (
      k('look.previousDues')
    ) : only?.invoiceId && number ? (
      <>
        <a href={`/finance/invoices/${only.invoiceId}`} className={LINK} onClick={link('/invoices/$invoiceId', { invoiceId: only.invoiceId })}>{number}</a>
        {what && ` · ${what}`}
      </>
    ) : shares.length > 1 ? (
      k('look.bills', { count: shares.length, n: num(shares.length) })
    ) : null
  const sent = sentWords(delivery, k)
  const at = payment.paidAt?.includes('T') ? payment.paidAt : payment.createdAt
  return (
    <Card
      id={payment.id}
      words={words}
      sub={payment.receiptNumber ? (words.grade ? k('look.class', { grade: words.grade, number: payment.receiptNumber }) : k('look.receiptOnly', { number: payment.receiptNumber })) : words.grade}
      lead={[k('look.received'), words.timeOf(at), words.methodOf(payment.gateway)].filter(Boolean).join(' · ')}
      amount={payment.amount}
      under={payment.payerName ? k('look.from', { name: payment.payerName }) : undefined}
      facts={[
        ...(paid ? [{ term: k('look.paid'), value: paid }] : []),
        ...(family ? [{ term: k('look.familyOwes'), value: family.totals.balance > 0 ? words.money(family.totals.balance) : k('look.nothing') }] : []),
        ...(sent ? [{ term: k('look.receiptSent'), value: sent }] : []),
        ...(payment.createdByName ? [{ term: k('look.receivedBy'), value: payment.paidBy === me ? k('look.you') : payment.createdByName }] : []),
      ]}
      onClose={onClose}
    >
      {payment.receiptNumber && (
        <>
          <Button variant="gray" disabled={!online} onClick={jobs.onPrint}><Printer aria-hidden="true" />{k('look.printAgain')}</Button>
          <Button variant="plain" disabled={!online} onClick={jobs.onShare}><Share aria-hidden="true" />{k('look.share')}</Button>
        </>
      )}
      {(jobs.refund || jobs.undo) && (
        <span className="flex basis-full flex-wrap gap-2">
          {jobs.refund && <Button variant="danger-text" disabled={!online} onClick={jobs.refund.onPress}>{k(jobs.refund.asks ? 'look.askRefund' : 'look.refund')}</Button>}
          {jobs.undo && <Button variant="danger-text" disabled={!online} onClick={jobs.undo.onPress}>{k(jobs.undo.asks ? 'look.askVoid' : 'look.void')}</Button>}
        </span>
      )}
      {!online && (payment.receiptNumber || jobs.refund || jobs.undo) && (
        <WhyOff>{[payment.receiptNumber && k('offline.paper'), (jobs.refund || jobs.undo) && k('offline.reverse')].filter(Boolean).join(' ')}</WhyOff>
      )}
      <span className="basis-full pt-1"><ReceiptLink payment={payment} whole /></span>
    </Card>
  )
}

/** Who took the payment back: a void's author from the audit trail, a refund's approver from its request. */
function useTakenBackBy(schoolId: string, payment: Payment, back: TakenBack): { id: string; at: string } | undefined {
  const voided = back.what === 'voided'
  const trail = useLedgerAudit(schoolId, 'PAYMENT', payment.id, { enabled: voided })
  const refunds = useRefundRequests(voided ? undefined : schoolId, { status: 'completed' })
  if (voided) {
    const entry = trail.items.find((e) => e.action === 'payment.voided')
    return entry && { id: entry.actorId, at: entry.occurredAt }
  }
  const request = refunds.rows.find((r) => r.paymentId === payment.id && r.approvedBy)
  return request?.approvedBy ? { id: request.approvedBy, at: request.approvedAt ?? back.at } : undefined
}

export function ReversedLook({ schoolId, payment, words, onClose }: CardProps & { payment: Payment }) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`paymentsPage.${key}`, o)
  const navigate = useNavigate()
  const back = takenBack(payment)!
  const voided = back.what === 'voided'
  const by = useTakenBackBy(schoolId, payment, back)
  const name = useUserDisplayNames(by ? [by.id] : [])[by?.id ?? '']
  const taken = words.dateOf(payment.paidAt ?? payment.createdAt)
  return (
    <Card
      id={payment.id}
      words={words}
      sub={[words.grade, payment.payerName].filter(Boolean).join(' · ')}
      lead={`${k(back.what)} · ${words.dayOf(back.at)}`}
      amount={back.amount}
      under={back.reason}
      facts={[
        { term: k('look.receipt'), value: <><ReceiptLink payment={payment} /> · {words.methodOf(payment.gateway)}</> },
        ...(payment.createdByName ? [{ term: k('look.takenBy'), value: payment.createdByName }] : []),
        ...(by && name
          ? [{ term: k(voided ? 'look.voidedBy' : 'look.approvedBy'), value: !voided ? name : words.dateOf(by.at) === taken ? k('look.sameDay', { name }) : k('look.onDay', { name, date: words.dayOf(by.at) }) }]
          : []),
        { term: k('look.moneyBack'), value: voided ? k('look.nothingLeft') : by && words.dateOf(by.at) === words.dateOf(back.at) ? k('look.backSameDay', { method: words.byMethod(payment.gateway) }) : k('look.backOn', { method: words.byMethod(payment.gateway), date: words.dayOf(back.at) }) },
      ]}
      onClose={onClose}
    >
      {payment.studentId && (
        <Button variant="gray" onClick={() => void navigate({ to: '/accounts/$studentId', params: { studentId: payment.studentId! }, search: {} as never })}><FileText aria-hidden="true" />{k('look.statement')}</Button>
      )}
    </Card>
  )
}

export interface WaitingJobs {
  mine: boolean
  approve?: () => void
  decline?: () => void
  withdraw?: () => void
}

export function WaitingLook({ row, words, approver, jobs, busy, online, onClose }: Omit<CardProps, 'schoolId'> & { row: PaymentRow & { waiting: WaitingMoney }; approver: string; jobs: WaitingJobs; busy: boolean; online: boolean }) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`paymentsPage.${key}`, o)
  const { waiting: w, payment } = row
  const method = words.byMethod(payment?.gateway)
  const asker = jobs.mine ? k('look.you') : words.staffName(w.askedBy)
  return (
    <Card
      id={row.id}
      words={words}
      sub={words.grade}
      lead={k(w.what)}
      amount={w.amount}
      under={w.reason}
      facts={[
        ...(w.what === 'refund' && payment ? [{ term: k('look.goesBackTo'), value: payment.payerName ? k('look.goesBackBy', { name: payment.payerName, method }) : method }] : []),
        { term: k('look.askedBy'), value: words.timeOf(w.askedAt) ? k('look.askedWhen', { name: asker, date: words.dayOf(w.askedAt), time: words.timeOf(w.askedAt) }) : [asker, words.dayOf(w.askedAt)].join(' · ') },
        ...(payment ? [{ term: k('look.receipt'), value: <ReceiptLink payment={payment} /> }] : []),
      ]}
      onClose={onClose}
    >
      {jobs.approve ? (
        <>
          <Button variant="filled" disabled={busy || !online} onClick={jobs.approve}><Check aria-hidden="true" />{t('receiptPage.approveAmount', { amount: words.money(w.amount) })}</Button>
          <Button variant="plain" disabled={busy || !online} onClick={jobs.decline}>{t('receiptPage.decline')}</Button>
        </>
      ) : (
        <p className="m-0 basis-full text-phone-footnote leading-5.5 text-text-secondary">{k('look.hint', { name: approver })}</p>
      )}
      {jobs.withdraw && <Button variant="plain" disabled={busy || !online} onClick={jobs.withdraw}>{t('receiptPage.withdraw')}</Button>}
      {!online && (jobs.approve || jobs.withdraw) && <WhyOff>{k(jobs.approve ? 'offline.decide' : 'offline.withdraw')}</WhyOff>}
      {payment && <span className="basis-full pt-1"><ReceiptLink payment={payment} whole /></span>}
    </Card>
  )
}
