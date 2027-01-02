/**
 * A receipt (design 2.0.2, finance/payments/receipt). Route:
 * /finance/payments/:paymentId/receipt.
 *
 * It proves the payment happened and undoes it safely: the amount, who paid for
 * whom, what it settled and the paper as the family got it. Refund and void sit
 * apart under "Something wrong?", only for people who may reverse money. A
 * request that waits for the principal is shown on the receipt it belongs to.
 * Asking and deciding follow `lib/money/rights.ts`: they show only while the
 * server holds money requests (`finMoneyApprovals`).
 */
import { useEffect, useLayoutEffect, useState } from 'react'
import { useNavigate, useParams } from '@tanstack/react-router'
import { toast } from 'sonner'
import { AlertCircle, Check, Printer, Share, Undo2, WifiOff, type LucideProps } from 'lucide-react'
import { usePersonas, useFinanceFlag } from '@edforge/abac'
import { useDockPlace, useFramePage, type DockJobAction } from '@edforge/config/dock-place'
import { publishPhoneChrome } from '@edforge/config/phone-chrome'
import { useTranslation } from '@edforge/i18n'
import { Avatar, ErrorState, NoAccess, Skeleton, shellScroll, useIsPhone, useOnlineStatus } from '@edforge/ui'
import { formatSchoolTime, weekdayName, schoolDayOf } from '@edforge/date-utils'
import {
  useApproveRefund,
  useAskForMoneyChange,
  useAskForRefund,
  useCreateRefund,
  useDeclineRefund,
  useDownloadReceiptPdf,
  useInvoice,
  useMoneyApprovals,
  useMoneyRequests,
  usePaperDelivery,
  usePayment,
  usePaymentReceipt,
  useRefundRequests,
  useUserDisplayNames,
  useVoidPayment,
  useWithdrawRefund,
} from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import type { CreateRefundDto, Payment, Receipt } from '@edforge/types'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { usePrincipalName } from '../../../hooks/usePrincipalName'
import { useSchoolTimeZone, useSchoolToday } from '../../../hooks/useSchoolToday'
import { calendarKind, dayLabel, refundReason } from '../../../lib/finance'
import { billedFor } from '../../../lib/billed-for'
import { moneyRight, decides, type MoneyAction, isFinancePersona, reversalRight } from '../../../lib/money/rights'
import { receiptFileName, savePdfCopy, useShareReceipt } from '../../../lib/share-receipt'
import { useKeptReceiptPdf } from '../../../lib/useKeptReceiptPdf'
import { amountInWords, dollarsInWords } from '../../../utils/amount-in-words'
import { financeErrorMessage } from '../../../lib/finance-error-messages'
import { showErrorToast } from '../../../lib/requestIdToast'
import { formatPaymentGateway } from '../../../components/billing/invoice-detail/gateway-label'
import { RefundPaymentDialog } from '../../../components/billing/payments/RefundPaymentDialog'
import { VoidReceiptAlert } from '../../../components/billing/payments/VoidReceiptAlert'
import { canRefund } from '../../../components/billing/payments/usePaymentReversals'
import { ReceiptPaper } from '../../../components/billing/receipt/ReceiptPaper'
import { DeclineSheet, RefundWaiting } from '../../../components/billing/receipt/RefundWaiting'
import { WhatHappened } from '../../../components/billing/receipt/WhatHappened'
import { DangerRow, Fact, Row, Section } from '../../../components/billing/receipt/sections'
import { paymentShareRows } from '../../../components/billing/receipt/receipt-shares'
import { ReadFailed, asRead } from '../../../components/shared/ReadFailed'

// The drawn receipt dock carries the full 20px glyphs; the frame's group rule would shrink them on an iPad.
const DOCK_GLYPH = { width: 20, height: 20 }
const PrintGlyph = (props: LucideProps) => <Printer {...props} style={DOCK_GLYPH} />
const ShareGlyph = (props: LucideProps) => <Share {...props} style={DOCK_GLYPH} />

export default function FinanceReceiptPage() {
  const { paymentId } = useParams({ strict: false }) as { paymentId: string }
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const receipt = usePaymentReceipt(paymentId, schoolId)
  const payment = usePayment(paymentId, schoolId)
  useFramePage()
  usePushedPhoneScreen()

  if (receipt.isLoading || receipt.isPending || payment.isLoading) return <Loading />
  if (!receipt.data || !payment.data) return <Failed error={receipt.error ?? payment.error} onRetry={() => void Promise.all([receipt.refetch(), payment.refetch()])} />
  return <ReceiptView schoolId={schoolId ?? ''} receipt={receipt.data} payment={payment.data} readAt={receipt.dataUpdatedAt} rereading={payment.isFetching} />
}

/** A receipt is one level down: on a phone the shell draws no bar above it, and the dock carries the way back. */
function usePushedPhoneScreen() {
  const { t } = useTranslation('payments')
  const title = t('receiptPage.theReceipt')
  useLayoutEffect(() => publishPhoneChrome({ chrome: 'pushed', title, hideTabBar: false }).release, [title])
}

function Loading() {
  const { t } = useTranslation('payments')
  useDockPlace({ shape: 'record', kind: 'Payment', back: { label: t('receiptPage.payments'), href: '/finance/payments' } })
  return (
    <div aria-busy="true" className="mt-2 flex flex-col">
      <Skeleton className="h-5.5 w-[30%]" />
      <Skeleton className="mt-3 h-11 w-1/2" />
      <Skeleton className="mt-6 h-14 w-full" />
      <Skeleton className="mt-2 h-14 w-full" />
      <Skeleton className="mt-2 h-14 w-full" />
    </div>
  )
}

function Failed({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useTranslation('payments')
  const status = (error as { response?: { status?: number } } | null)?.response?.status
  useDockPlace({ shape: 'record', kind: 'Payment', asks: true, back: { label: t('receiptPage.payments'), href: '/finance/payments' } })
  if (status === 403) return <NoAccess />
  const key = status === 400 ? 'error.receiptNotAvailable' : status === 404 ? 'error.receiptNotFound' : 'error.failedToLoad'
  return <ErrorState title={t(key)} onRetry={onRetry} />
}

function ReceiptView({ schoolId, receipt, payment, readAt, rereading }: { schoolId: string; receipt: Receipt; payment: Payment; readAt: number; rereading: boolean }) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`receiptPage.${key}`, o)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const navigate = useNavigate()
  const isPhone = useIsPhone()
  const online = useOnlineStatus()
  const settings = useFinanceSettings()
  const zone = useSchoolTimeZone()
  const calendar = calendarKind(settings.calendarSystem)
  const { format, formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  const money = (n: number) => (Number.isInteger(n) ? formatWhole(n) : format(n))
  const today = useSchoolToday()

  const personas = usePersonas(undefined, schoolId).filter(isFinancePersona)
  const right = (action: MoneyAction) => moneyRight(personas, action)
  const flag = useFinanceFlag('finMoneyApprovals')
  const moneyRequests = useMoneyRequests(flag ? schoolId : undefined)
  const askLive = flag && moneyRequests.state === 'ready'

  const singleInvoice = paymentShareRows(payment)
  const invoiceId = singleInvoice.length === 1 ? singleInvoice[0].invoiceId : undefined
  const invoiceRead = useInvoice(schoolId, invoiceId ?? '')
  const invoice = invoiceRead.data
  const principal = usePrincipalName(schoolId)
  const approver = principal || k('thePrincipal')

  const delivery = usePaperDelivery(schoolId, 'receipt', [payment.id])
  const undelivered = delivery.data?.find((d) => d.deliveryKnown && d.state === 'failed')

  const requests = useRefundRequests(askLive ? schoolId : undefined, { status: 'pending_approval' })
  const waiting = requests.rows.find((r) => r.paymentId === payment.id)
  const asker = useUserDisplayNames(waiting ? [waiting.requestedBy] : [])[waiting?.requestedBy ?? ''] ?? k('someone')
  // The drawing names why the message failed; the server gives no reason yet, so only the capture build says it.
  const bounceKnown = useFinanceFlag('finDeliveryReason')
  const approvals = useMoneyApprovals(waiting ? schoolId : undefined)
  const canWithdraw = !!approvals.data?.items.find((a) => a.id === waiting?.id)?.canWithdraw

  // A request that may already wait could not be checked, so no second refund or void is offered.
  const unchecked = flag && (moneyRequests.state === 'failed' || requests.state === 'failed')
  const approve = useApproveRefund(schoolId)
  const decline = useDeclineRefund(schoolId)
  const withdraw = useWithdrawRefund(schoolId)
  const voidNow = useVoidPayment(schoolId)
  const refundNow = useCreateRefund(schoolId)
  const askRefund = useAskForRefund(schoolId)
  const askChange = useAskForMoneyChange(schoolId)
  const share = useShareReceipt()
  const download = useDownloadReceiptPdf()
  const paperRead = useKeptReceiptPdf(schoolId, payment.id, `${payment.status}:${payment.refunds?.length ?? 0}`, online)
  // Only with no connection: someone else may have changed the bill, and the server prints it as it stands.
  const kept = online || paperRead.isError ? undefined : paperRead.data

  const [voiding, setVoiding] = useState<'do' | 'ask' | null>(null)
  const [refunding, setRefunding] = useState<'do' | 'ask' | null>(null)
  const [declining, setDeclining] = useState(false)

  // The shell reads what lies under its dock before the paper has settled, and keeps that answer until a
  // scroll: have it read again whenever the page changes height.
  const [page, setPage] = useState<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!page || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(() => shellScroll.reset())
    watch.observe(page)
    return () => watch.disconnect()
  }, [page])

  const fail = (err: unknown, fallback: string) => showErrorToast(financeErrorMessage(err, t) ?? fallback, err)
  const print = () =>
    kept ? savePdfCopy(kept, receiptFileName(payment.id, receipt.receiptNumber)) : download.mutate({ schoolId, paymentId: payment.id, receiptNumber: receipt.receiptNumber }, { onSuccess: paperRead.keep })
  // The paper is a PDF the server makes: it needs a connection, or the copy kept from when the page had one.
  const paperReady = online || !!kept
  // On a phone or tablet the dock's paper waits while the refund sheet reads the money again.
  const dockReady = paperReady && !(refunding && rereading)
  const sharePdf = () =>
    share.mutate(
      { paymentId: payment.id, schoolId, receiptNumber: receipt.receiptNumber, title: k('shareTitle', { number: receipt.receiptNumber, name: receipt.studentName }), kept, onFresh: paperRead.keep },
      { onSuccess: (outcome) => outcome === 'downloaded' && toast.success(k('downloaded')) },
    )

  // A decision button is off with no connection; this also holds one already under way, such as an open dialog.
  const whenOnline = (act: () => void) => () => (online ? act() : void toast(k('offlineDetail')))
  const approveWaiting = whenOnline(
    () =>
      void approve.mutateAsync({ refundId: waiting!.id }).then(
        () => toast.success(k('goesBack', { amount: money(waiting!.amount) })),
        (err) => fail(err, k('approveFailed')),
      ),
  )
  const declineWaiting = whenOnline(() => setDeclining(true))
  const withdrawWaiting = whenOnline(() => void withdraw.mutateAsync({ refundId: waiting!.id }).then(() => toast.success(k('withdrawn')), (err) => fail(err, k('withdrawFailed'))))
  const shortDate = (iso: string) =>
    calendar === 'bs' ? dayLabel(schoolDayOf(iso, zone) ?? iso, calendar, lang) : new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(schoolDayOf(iso, zone) ?? iso))
  const mine = !!waiting && canWithdraw
  const deciding = !!waiting && decides(right('refund')) && !mine

  const askedWhen = !waiting
    ? ''
    : zone
      ? k('askedWhen', {
          date: shortDate(waiting.createdAt),
          time: new Intl.DateTimeFormat(lang === 'ne' ? 'ne-NP' : 'en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit' }).format(new Date(waiting.createdAt)),
        })
      : k('askedOn', { date: shortDate(waiting.createdAt) })

  const printJob: DockJobAction = { onPress: print, icon: PrintGlyph, style: 'quiet', enabled: dockReady }
  useDockPlace({
    shape: 'record',
    kind: 'Payment',
    back: { label: k('payments'), href: '/finance/payments' },
    values: deciding ? { amount: money(waiting!.amount) } : undefined,
    jobs: deciding
      ? { [k('decline')]: { onPress: declineWaiting, style: 'quiet', enabled: online }, [k('approveAmount', { amount: money(waiting!.amount) })]: { onPress: approveWaiting, style: 'filled', enabled: online } }
      : { [k('print')]: printJob, [k('share')]: { onPress: sharePdf, icon: ShareGlyph, style: 'filled', enabled: dockReady } },
    more: deciding && dockReady ? [{ label: k('printReceipt'), icon: Printer, onPress: print }, { label: k('shareReceipt'), icon: Share, onPress: sharePdf }] : undefined,
  })

  const status = payment.status
  const reversed = status === 'refunded' || status === 'cancelled'
  // A cheque the bank has not cleared is not yet "Paid".
  const uncleared = status === 'completed' && payment.gateway === 'cheque' && payment.clearance === 'pending'
  const statusWord = uncleared ? t('words.payment.chequeNotCleared') : k(`status.${status}`, { defaultValue: status })
  const number = receipt.receiptNumber
  const paidAt = payment.paidAt?.includes('T') ? new Date(payment.paidAt) : null
  /* No clock time while the school's zone is unknown. Browsers carry no Nepali date data, so the school-date helpers write both. */
  const time = paidAt && zone ? formatSchoolTime(paidAt, { timeZone: zone, language: lang }) : null
  const weekday = paidAt && zone ? weekdayName(new Date(`${schoolDayOf(paidAt, zone)}T00:00:00Z`).getUTCDay(), lang) : null
  // A date entered by hand stays; a recorded moment is the school's day.
  const paidOn = schoolDayOf(receipt.paidDate, zone) ?? receipt.paidDate.slice(0, 10)
  const shortDay = shortDate(paidOn)
  const longDay = calendar === 'bs' ? shortDay : `${shortDay}, ${paidOn.slice(0, 4)}`
  const word = formatPaymentGateway(receipt.gateway, t)
  const method = ['bank_transfer', 'card', 'cash', 'cheque', 'stripe'].includes(receipt.gateway) ? word.toLocaleLowerCase(lang) : word
  const reference = receipt.transactionId && receipt.transactionId !== receipt.paymentId ? receipt.transactionId : undefined
  // Only a recorded payer is named as one: the receipt's `paidBy` is who entered the payment.
  const payer = payment.payerName
  const grade = payment.gradeLevel ? k('grade', { grade: payment.gradeLevel }) : undefined
  const words = settings.currency === 'NPR' || settings.currency === 'INR' ? amountInWords(receipt.amount, lang) : dollarsInWords(receipt.amount)
  // At the desk that person is who received the money. The server puts the student's name there when it has none.
  const atDesk = ['cash', 'cheque', 'bank_transfer'].includes(receipt.gateway)
  const receivedBy = payment.createdByName || (atDesk && receipt.paidBy !== receipt.studentName ? receipt.paidBy : undefined)
  // A figure in a column drops the currency sign, never the minus.
  const plain = (n: number) => `${n < 0 ? '−' : ''}${money(Math.abs(n)).replace(/^\D+/, '')}`
  const refunds = (payment.refunds ?? []).filter((r) => r.status !== 'failed')
  const refunded = Math.max(receipt.refundedAmount ?? 0, Math.round(refunds.reduce((sum, r) => sum + r.amount, 0) * 100) / 100)
  const linesTotal = Math.round(receipt.lineItems.reduce((sum, l) => sum + l.total, 0) * 100) / 100
  const tax = receipt.taxBreakdown?.taxAmount ?? 0
  // What had come off the bill when this receipt was issued; later credits never change it.
  const issuedAt = payment.paidAt && payment.gatewaySessionId ? payment.paidAt : payment.createdAt
  const credited = Math.round((invoice?.adjustments ?? []).filter((a) => a.createdAt <= issuedAt).reduce((sum, a) => sum + a.amount, 0) * 100) / 100
  const pan = receipt.taxBreakdown?.panNumber
  const lastRefund = payment.refunds?.filter((r) => r.status === 'completed').at(-1)

  // Same day: the person who takes money may void it. After the day closes the principal does, and the office asks.
  const sameDay = paidOn === today
  const voidRight = reversalRight(personas, sameDay ? 'void-payment-same-day' : 'void-payment-after-close', flag)
  const voidMode = status !== 'completed' || waiting || unchecked ? null : voidRight === 'do' || decides(voidRight) ? 'do' : voidRight === 'ask' && askLive ? 'ask' : null
  const refundRight = reversalRight(personas, 'refund', flag)
  const refundMode = !canRefund(payment) || waiting || unchecked ? null : refundRight === 'do' || decides(refundRight) ? 'do' : refundRight === 'ask' && askLive ? 'ask' : null

  const paper = (
    <ReceiptPaper
      label={k('theReceipt')}
      school={receipt.schoolName}
      schoolLine={[pan ? t('receiptDetail.card.pan', { pan }) : null, receipt.schoolAddress, receipt.schoolPhone].filter(Boolean).join(' · ') || undefined}
      stamp={{ word: status === 'cancelled' ? k('stampVoid') : statusWord, tone: status === 'cancelled' ? 'void' : status === 'refunded' || uncleared ? 'refunded' : 'paid' }}
      numberLabel={k('receipt')}
      number={number}
      dateLabel={k('date')}
      date={longDay}
      time={time ? `${weekday} · ${time}` : undefined}
      fromLabel={k(payer ? 'receivedFrom' : 'paperFor')}
      from={
        <>
          {payer && (
            <>
              <b>{payer}</b> {k('for')}{' '}
            </>
          )}
          <b>{receipt.studentName}</b>
          {grade && `, ${grade}`}
        </>
      }
      lines={[
        ...receipt.lineItems.map((l) => ({ label: l.discount ? k('discounted', { item: l.description, amount: money(l.discount) }) : l.description, amount: plain(l.total) })),
        // A part payment: the lines are the bill's, so their sum is named before what this receipt took.
        ...(linesTotal !== receipt.amount ? [{ label: k('invoiceTotal'), amount: plain(linesTotal) }] : []),
        ...(credited > 0 ? [{ label: k('credited'), amount: plain(-credited) }] : []),
      ]}
      totalLabel={k('total')}
      total={money(receipt.amount).replace(/^\$\s/, '$')}
      words={[words, reference ? k('methodNo', { method, number: reference }) : method, tax > 0 ? k('includesTax', { amount: money(tax) }) : null].filter(Boolean).join(' · ')}
      receivedBy={receivedBy ? k('receivedBy', { name: receivedBy }) : undefined}
    />
  )

  const rows = paymentShareRows(payment)
  const figure = money(receipt.amount)
  const symbol = /^\D+/.exec(figure)?.[0] ?? ''
  const main = (
    <div className="min-w-0">
      <div className="mt-1 flex items-center gap-2.5">
        <span className="rcp-badge" data-tone={reversed || uncleared ? undefined : 'paid'}>
          {status === 'completed' && !uncleared && <Check aria-hidden="true" size={14} strokeWidth={2.25} />}
          {status === 'refunded' && <Undo2 aria-hidden="true" size={14} strokeWidth={2.25} />}
          {statusWord}
        </span>
        <span className="rcp-sub">{[number, shortDay, time].filter(Boolean).join(' · ')}</span>
      </div>
      <div className="rcp-sub mt-2.5">
        {status === 'refunded' && lastRefund
          ? [k('refundedBy', { method, date: shortDate(lastRefund.refundedAt ?? lastRefund.createdAt) }), refundReason(lastRefund.reason)].filter(Boolean).join(' · ')
          : status === 'cancelled'
            ? receipt.voidReason
              ? k('voidedWhy', { reason: receipt.voidReason })
              : k('voided')
            : k('receivedByMethod', { method })}
      </div>
      <span className="rcp-hero rcp-display">
        <small>{symbol}</small>
        {figure.slice(symbol.length)}
      </span>

      {!online && (
        <div className="rcp-note" role="status" data-page-offline="">
          <WifiOff aria-hidden="true" size={20} strokeWidth={1.75} />
          <span>
            <b>{k('offline')}</b> {kept ? k('offlineKept') : k('offlineDetail')}
            {!kept && readAt && settings.timezone ? ` ${k('offlineAsOf', { time: new Intl.DateTimeFormat(lang === 'ne' ? 'ne-NP' : 'en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: settings.timezone }).format(new Date(readAt)) })}` : ''}
          </span>
        </div>
      )}
      <ReadFailed reads={[asRead(moneyRequests), asRead(requests), asRead(approvals)]} title={t('loadFailed.requests')} />
      <ReadFailed reads={invoiceId ? [invoiceRead] : []} title={t('loadFailed.bill')} />
      <ReadFailed reads={[asRead(delivery)]} title={t('loadFailed.delivery')} />
      {status === 'partially_refunded' && (
        <div className="rcp-note" role="status">
          <Undo2 aria-hidden="true" size={20} strokeWidth={1.75} />
          <span>{k('partlyRefunded', { refunded: money(refunded), held: money(Math.round((receipt.amount - refunded) * 100) / 100) })}</span>
        </div>
      )}
      {undelivered && (
        <div className="rcp-note" data-tone="error" role="alert">
          <AlertCircle aria-hidden="true" size={20} strokeWidth={1.75} />
          <div>
            <b>{k('undelivered')}</b>
            <p>{payer ? k(bounceKnown ? 'emailBounced' : 'undeliveredDetail', { name: payer }) : k(bounceKnown ? 'familyEmailBounced' : 'familyUndeliveredDetail')}</p>
          </div>
        </div>
      )}
      {waiting && (
        <RefundWaiting
          title={deciding ? k('waitsForYou') : k('waitsFor', { name: approver })}
          what={
            <>
              <b>{k('amountBack', { amount: money(waiting.amount).replace(/^\$\s/, '$') })}</b> {k(payer ? 'waitingWhat' : 'waitingWhatUnnamed', { name: payer, method, why: waiting.reason })}
            </>
          }
          note={deciding ? k(payer ? 'approveNote' : 'approveNoteUnnamed', { asker, name: payer, when: askedWhen }) : k('waitingNote', { asker: mine ? k('you') : asker, name: approver, when: askedWhen })}
          approveLabel={k('approveAmount', { amount: money(waiting.amount) })}
          onApprove={deciding ? approveWaiting : undefined}
          onDecline={deciding ? declineWaiting : undefined}
          onWithdraw={mine ? withdrawWaiting : undefined}
          busy={!online || approve.isPending || decline.isPending || withdraw.isPending}
        />
      )}

      <Section heading={k('from')}>
        <Row
          lead={<Avatar name={receipt.studentName} personKind="student" decorative className="h-10 w-10" />}
          title={receipt.studentName}
          sub={[grade, payer ? k('paidBy', { name: payer }) : null].filter(Boolean).join(' · ')}
          href={`/finance/accounts/${receipt.studentId}`}
          onPress={() => void navigate({ to: '/accounts/$studentId', params: { studentId: receipt.studentId }, search: {} as never })}
        />
      </Section>

      <Section heading={k('paid')}>
        {rows.map((share) => {
          const single = rows.length === 1 && share.kind === 'invoice'
          // A bill cancelled or written off owes nothing without having been paid.
          const settled = single && invoice?.amountDue === 0 && invoice.status !== 'cancelled' && invoice.status !== 'written_off'
          return (
            <Row
              key={share.invoiceId ?? `previous-${share.studentId}`}
              title={share.kind === 'previous' ? k('previousDues') : (single && invoice?.invoiceNumber) || share.invoiceNumber || receipt.invoiceNumber}
              sub={single ? [billedFor(receipt.lineItems.map((l) => l.description), lang), settled ? k('nowPaid') : single && status === 'cancelled' && (invoice?.amountDue ?? 0) > 0 ? k('openAgain') : null].filter(Boolean).join(' · ') : [share.studentName, share.asOf ? k('asOf', { date: calendar === 'bs' ? shortDate(share.asOf) : `${shortDate(share.asOf)}, ${share.asOf.slice(0, 4)}` }) : null].filter(Boolean).join(' · ')}
              value={plain(share.amount)}
              href={share.invoiceId ? `/finance/invoices/${share.invoiceId}` : `/finance/accounts/${share.studentId}`}
              onPress={() =>
                void (share.invoiceId
                  ? navigate({ to: '/invoices/$invoiceId', params: { invoiceId: share.invoiceId } })
                  : navigate({ to: '/accounts/$studentId', params: { studentId: share.studentId ?? receipt.studentId }, search: {} as never }))
              }
            />
          )
        })}
      </Section>

      {!!receipt.discounts?.length && (
        <Section heading={k('discounts')}>
          {receipt.discounts.map((d) => (
            <Fact key={`${d.invoiceId}-${d.lineItemId}`} title={d.description} sub={[d.reason, k(status === 'cancelled' ? 'discountReversed' : 'notReceived')].filter(Boolean).join(' · ')} value={plain(-d.reduction)} />
          ))}
        </Section>
      )}

      {personas.some((p) => p !== 'parent') && (
        <WhatHappened
          schoolId={schoolId}
          payment={payment}
          method={method}
          voidReason={receipt.voidReason ?? undefined}
          paidOn={paidOn}
          waiting={waiting}
          approver={approver}
          asks={askLive}
          money={money}
          day={shortDate}
          timeZone={settings.timezone}
        />
      )}

      {(refundMode || voidMode) && (
        <Section heading={k('wrong')}>
          {refundMode && (
            <DangerRow
              title={refundMode === 'ask' ? k('askRefund') : k('refund')}
              sub={refundMode === 'ask' ? k('askRefundDetail', { name: approver }) : k('refundDetail')}
              disabled={!online}
              onPress={() => setRefunding(refundMode)}
            />
          )}
          {voidMode && (
            <DangerRow
              title={voidMode === 'ask' ? k('askVoid') : k('void')}
              sub={voidMode === 'ask' ? k('askVoidDetail', { name: approver }) : k('voidDetail')}
              disabled={!online}
              onPress={() => setVoiding(voidMode)}
            />
          )}
        </Section>
      )}
    </div>
  )

  return (
    <div className="rcp" ref={setPage}>
      {!isPhone && (
        <div className="pointer-coarse:hidden">
          <div className="rcp-head">
          <div className="min-w-0 flex-1">
            <h1 className="rcp-title" data-head-at-rest="">{k('title', { number })}</h1>
            <p>{k('payments')}</p>
          </div>
          <button type="button" className="rcp-headbtn" disabled={!paperReady} onClick={sharePdf}>
            <Share aria-hidden="true" size={18} strokeWidth={1.75} />
            {k('share')}
          </button>
          <button type="button" className="rcp-headbtn" disabled={!paperReady} onClick={print}>
            <Printer aria-hidden="true" size={18} strokeWidth={1.75} />
            {k('print')}
          </button>
        </div>
          </div>
      )}
      {/* A phone has no head band: the page holds the title where the frame draws it. An iPad's head holds it. */}
      {isPhone && (
        <div role="heading" aria-level={1} className="mb-5 mt-3.5 text-center text-phone-body font-semibold leading-5.5 text-text-primary">
          {k('title', { number })}
        </div>
      )}

      {isPhone ? (
        <>
          {main}
          <h2 className="rcp-gh">{k('theReceipt')}</h2>
          {paper}
        </>
      ) : (
        <div className="rcp-cols">
          {main}
          <div className="sticky top-18">
            <div className="rcp-label">{payer ? k('asReceived', { name: payer }) : k('theReceipt')}</div>
            {paper}
          </div>
        </div>
      )}

      <DeclineSheet
        open={declining && !!waiting}
        title={waiting ? k('declineTitle', { amount: money(waiting.amount) }) : ''}
        asker={asker}
        busy={decline.isPending}
        onCancel={() => setDeclining(false)}
        onConfirm={(reason) =>
          void decline.mutateAsync({ refundId: waiting!.id, reason }).then(
            () => {
              setDeclining(false)
              toast.success(k('declined', { name: asker }))
            },
            (err) => fail(err, k('declineFailed')),
          )
        }
      />
      <VoidReceiptAlert
        payment={voiding ? payment : null}
        receiptNumber={number}
        studentName={receipt.studentName}
        ask={voiding === 'ask' ? approver : undefined}
        busy={voidNow.isPending || askChange.isPending}
        format={money}
        onCancel={() => setVoiding(null)}
        onConfirm={(reason) =>
          void (voiding === 'ask' ? askChange.mutateAsync({ kind: 'payment_void', paymentId: payment.id, reason }) : voidNow.mutateAsync({ paymentId: payment.id, data: { reason } })).then(
            () => {
              setVoiding(null)
              toast.success(voiding === 'ask' ? k('sent', { name: approver }) : t('paymentsList.voidSuccess'))
            },
            (err) => fail(err, t('paymentsList.voidFailed')),
          )
        }
      />
      {refunding && (
        <RefundPaymentDialog
          payment={payment}
          schoolId={schoolId}
          approver={approver}
          ask={refunding === 'ask'}
          rules={askLive}
          isPending={refundNow.isPending || askRefund.isPending}
          onCancel={() => setRefunding(null)}
          onConfirm={async (data: CreateRefundDto) => {
            // A refusal is explained inside the dialog, which stays open.
            if (refunding === 'ask') await askRefund.mutateAsync({ paymentId: payment.id, ...(data.bills ? { bills: data.bills } : { invoiceId: invoiceId ?? '', amount: data.amount }), returnMethod: data.returnMethod, reason: data.reason })
            else await refundNow.mutateAsync({ paymentId: payment.id, data })
            toast.success(refunding === 'ask' ? k('sent', { name: approver }) : t('paymentsList.refundSuccess'))
            setRefunding(null)
          }}
        />
      )}
    </div>
  )
}
