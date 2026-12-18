/**
 * A receipt's one home (review screen "A receipt"): the amount at hero size,
 * who paid for whom, exactly which bills it settled (each a link), and the
 * receipt itself as the family received it. Share and Print are the everyday
 * actions (the dock on a phone, the head elsewhere). Refund and Void sit
 * apart under "Something wrong?" as danger words, only for roles that may
 * reverse money (C-7).
 */
import type { ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Printer, Share } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Button, GroupedList, ListRow, MobilePageFrame, StickySaveBar, useOnlineStatus, usePageActions, type MobilePageBack } from '@edforge/ui'
import { avatarUrl } from '@edforge/ui/avatar'
import { useDownloadReceiptPdf } from '@edforge/finance-services'
import type { Invoice, Payment, Receipt } from '@edforge/types'
import type { RefundRequest } from '@aibrains/shared-types'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { calendarKind, dayLabel } from '../../../lib/finance'
import { methodName, receiptWord } from '../../../lib/finance-words'
import { useShareReceipt } from '../../../lib/share-receipt'
import { amountInWords } from '../../../utils/amount-in-words'
import { timeOf } from '../payments-month/payments-list-spec'
import { FinanceWordMark } from '../../shared'
import { RecordHero, RecordPaper } from '../records'
import type { ReceiptShape } from './receipt-shape'

interface ReceiptReverse {
  /** An accountant asks; the principal or an admin refunds. */
  proposes: boolean
  onRefund?: () => void
  onVoid?: () => void
}

interface ReceiptRecordProps {
  receipt: Receipt
  payment?: Payment
  shape: ReceiptShape
  invoice?: Invoice
  status: Payment['status']
  schoolId: string
  phone: boolean
  back: MobilePageBack
  money: (n: number) => string
  reverse: ReceiptReverse | null
  waiting: readonly RefundRequest[]
  banner?: ReactNode
}

export function ReceiptRecord({ receipt, payment, shape, invoice, status, schoolId, phone, back, money, reverse, waiting, banner }: ReceiptRecordProps) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`receiptDetail.record.${key}`, o)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const navigate = useNavigate()
  const settings = useFinanceSettings()
  const online = useOnlineStatus()
  const share = useShareReceipt()
  const download = useDownloadReceiptPdf()
  const calendar = calendarKind(settings.calendarSystem)

  const refunded = status === 'refunded' || status === 'partially_refunded'
  const voided = status === 'cancelled'
  const method = methodName(receipt.gateway, t)
  const time = payment?.paidAt?.includes('T') ? timeOf(payment.paidAt, settings.timezone) : null
  const day = dayLabel(receipt.paidDate, calendar, lang)
  const adDay = calendar === 'bs' ? dayLabel(receipt.paidDate, 'ad', lang) : null
  // Who handed the money over, as the counter entered it. receipt.paidBy is the staff member who recorded the payment, never the payer.
  const payer = payment?.payerName?.trim() || null
  const grade = payment?.gradeLevel ? k('grade', { grade: payment.gradeLevel }) : null
  const reference = receipt.transactionId && receipt.transactionId !== receipt.paymentId ? receipt.transactionId : null
  const lastRefund = [...(payment?.refunds ?? [])].filter((r) => r.status === 'completed').pop()
  const refundDay = lastRefund?.refundedAt ?? lastRefund?.createdAt

  const doShare = () =>
    share.mutate(
      { paymentId: receipt.paymentId, schoolId, receiptNumber: receipt.receiptNumber, title: k('shareTitle', { name: receipt.studentName, number: receipt.receiptNumber }) },
      { onSuccess: (outcome) => outcome === 'downloaded' && toast.success(k('downloaded')) },
    )
  const doPrint = () => download.mutate({ schoolId, paymentId: receipt.paymentId, receiptNumber: receipt.receiptNumber })

  const inBar = usePageActions(
    phone
      ? null
      : [
          { label: k('print'), icon: Printer, onPress: doPrint },
          { label: k('share'), icon: Share, kind: 'filled', onPress: doShare },
        ],
  )

  const sub = voided
    ? k('voidedLine')
    : refunded && refundDay
      ? k(status === 'refunded' ? 'refundedLine' : 'partRefundedLine', { amount: money(lastRefund!.amount), date: dayLabel(refundDay, calendar, lang) })
      : k('receivedBy', { method })

  const stamp = voided
    ? { label: k('stampVoid'), tone: 'danger' as const }
    : refunded
      ? { label: k('stampRefunded'), tone: 'neutral' as const }
      : status === 'completed'
        ? { label: k('stampPaid'), tone: 'success' as const }
        : undefined

  const openStudent = () => void navigate({ to: '/accounts/$studentId', params: { studentId: receipt.studentId }, search: {} as never })
  const openInvoice = (invoiceId: string) => () => void navigate({ to: '/invoices/$invoiceId', params: { invoiceId } })

  const paidRows =
    shape.kind === 'invoice'
      ? [
          {
            key: shape.invoiceId ?? receipt.invoiceNumber,
            title: invoice?.invoiceNumber ?? receipt.invoiceNumber,
            sub: [receipt.lineItems.map((l) => l.description).join(', '), invoice ? (invoice.amountDue <= 0 ? k('nowPaid') : k('left', { amount: money(invoice.amountDue) })) : null]
              .filter(Boolean)
              .join(' · '),
            amount: receipt.amount,
            invoiceId: shape.invoiceId,
          },
        ]
      : shape.rows.map((r, i) => ({
          key: `${r.kind}-${r.invoiceId ?? r.studentId ?? i}`,
          title: r.kind === 'previous' ? k('previous') : (r.invoiceNumber ?? k('invoice')),
          sub: r.studentName ?? '',
          amount: r.amount,
          invoiceId: r.invoiceId ?? null,
        }))

  const canReverse = !!reverse && status === 'completed' && (reverse.onRefund || reverse.onVoid)

  const main = (
    <div className="flex min-w-0 flex-col">
      <div className="mt-1 flex items-center gap-2.5" data-title>
        <FinanceWordMark record word={receiptWord({ status, gateway: receipt.gateway, clearance: payment?.clearance }, t)} />
        <span className="text-sm text-[rgb(var(--text-secondary))] tabular-nums">{[receipt.receiptNumber, day, time].filter(Boolean).join(' · ')}</span>
      </div>
      <p className="m-0 mt-2.5 text-sm text-[rgb(var(--text-secondary))]">{sub}</p>
      <RecordHero money={money(receipt.amount)} />
      {!online && <p role="status" className="m-0 mt-3 rounded-xl bg-[rgb(var(--background-tertiary))] px-3 py-2 text-sm text-[rgb(var(--text-secondary))]"><b className="text-[rgb(var(--text-primary))]">{k('offlineLead')}</b> {k('offline')}</p>}
      {banner}
      {waiting.map((w) => (
        <p key={w.id} role="status" className="m-0 mt-3 rounded-xl bg-[rgb(var(--state-warning-bg))] px-3 py-2 text-sm text-[rgb(var(--state-warning-fg))]">
          {k('waiting', { amount: money(w.amount) })}
        </p>
      ))}

      <GroupedList header={k('from')} className="mt-6">
        <ListRow
          leading={<Avatar name={receipt.studentName} src={avatarUrl('student', receipt.studentId)} size="sm" decorative />}
          title={<span data-clarity-mask="true">{receipt.studentName}</span>}
          subtitle={[grade, payer ? k('paidBy', { name: payer }) : null].filter(Boolean).join(' · ') || undefined}
          href={`/finance/accounts/${receipt.studentId}`}
          onPress={openStudent}
        />
      </GroupedList>

      <GroupedList header={k('whatItPaid')} className="mt-6">
        {paidRows.map((r) => (
          <ListRow
            key={r.key}
            title={r.title}
            subtitle={r.sub || undefined}
            value={<span className="tabular-nums">{money(r.amount)}</span>}
            href={r.invoiceId ? `/finance/invoices/${r.invoiceId}` : undefined}
            onPress={r.invoiceId ? openInvoice(r.invoiceId) : undefined}
            accessory={r.invoiceId ? 'chevron' : 'none'}
          />
        ))}
      </GroupedList>

      {canReverse && (
        <GroupedList header={k('wrong')} className="mt-6">
          {reverse.onRefund && (
            <ListRow
              destructive
              title={reverse.proposes ? k('askRefund') : k('refund')}
              subtitle={reverse.proposes ? k('askRefundSub') : k('refundSub')}
              onPress={reverse.onRefund}
              disabled={!online}
              accessory="none"
            />
          )}
          {reverse.onVoid && (
            <ListRow destructive title={k('void')} subtitle={k('voidSub')} onPress={reverse.onVoid} disabled={!online} accessory="none" />
          )}
        </GroupedList>
      )}
    </div>
  )

  const paper = (
    <RecordPaper
      label={k('theReceipt')}
      school={receipt.schoolName}
      place={[receipt.schoolAddress, receipt.taxBreakdown?.panNumber ? k('pan', { pan: receipt.taxBreakdown.panNumber }) : null].filter(Boolean).join(' · ') || undefined}
      stamp={stamp}
      docLabel={k('paperReceipt')}
      code={receipt.receiptNumber}
      dateLabel={k('paperDate')}
      date={day}
      dateSub={[adDay, time].filter(Boolean).join(' · ') || undefined}
      partyLabel={k('receivedFrom')}
      party={
        <>
          <b>{payer || receipt.studentName}</b>
          {payer && payer !== receipt.studentName && (
            <>
              {' '}
              {k('for')} <b>{receipt.studentName}</b>
              {grade ? `, ${grade}` : ''}
            </>
          )}
        </>
      }
      lines={receipt.lineItems.map((l, i) => ({ key: `${i}-${l.description}`, label: l.description, amount: money(l.total) }))}
      totalLabel={k('totalReceived')}
      total={money(receipt.amount)}
    >
      <p className="m-0 mt-1.5 text-[rgb(var(--text-secondary))]">
        {[amountInWords(receipt.amount, lang), reference ? k('methodRef', { method, ref: reference }) : method].join(' · ')}
      </p>
      {payment?.createdByName && (
        <p className="m-0 mt-6 text-[rgb(var(--text-secondary))]">{k('receivedByName', { name: payment.createdByName })}</p>
      )}
    </RecordPaper>
  )

  if (phone) {
    return (
      <MobilePageFrame
        title={k('title', { number: receipt.receiptNumber })}
        back={back}
        bottomBar={
          <StickySaveBar
            secondary={{ label: k('print'), onPress: doPrint }}
            primary={{ label: k('share'), busy: share.isPending, disabled: share.isPending, onPress: doShare }}
          />
        }
      >
        {main}
        <h2 className="m-0 mb-1.5 mt-6 px-4 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">{k('theReceipt')}</h2>
        {paper}
      </MobilePageFrame>
    )
  }

  return (
    <div className="mx-auto max-w-6xl px-6 pb-10 pt-4">
      <button type="button" onClick={back.onPress} className="mb-1 inline-flex items-center text-sm text-[rgb(var(--tint-ink))] print:hidden">
        {back.label}
      </button>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="m-0 title-1 text-[rgb(var(--text-primary))]">{k('title', { number: receipt.receiptNumber })}</h1>
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{k('place')}</p>
        </div>
        {!inBar && (
          <div className="flex items-center gap-2 print:hidden">
            <Button variant="ghost" onClick={doShare} disabled={share.isPending}>
              <Share className="h-4 w-4" aria-hidden="true" />
              {k('share')}
            </Button>
            <Button variant="ghost" onClick={doPrint}>
              <Printer className="h-4 w-4" aria-hidden="true" />
              {k('print')}
            </Button>
          </div>
        )}
      </div>
      <div className="grid items-start gap-7 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        {main}
        <div className="md:sticky md:top-16">
          <p className="m-0 mb-2 text-sm font-medium text-[rgb(var(--text-secondary))]">{k('asReceived', { name: payer || receipt.studentName })}</p>
          {paper}
        </div>
      </div>
    </div>
  )
}
