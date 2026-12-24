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
import { useState, type ReactNode } from 'react'
import { useNavigate, useParams } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Printer, Share } from 'lucide-react'
import { usePersonas, useFinanceFlag } from '@edforge/abac'
import { apiGet } from '@edforge/api-client'
import { useDockPlace, useFramePage, type DockJobAction } from '@edforge/config/dock-place'
import { useTranslation } from '@edforge/i18n'
import { Avatar, ErrorState, InlineAlert, NoAccess, Skeleton, useIsPhone, useOnlineStatus } from '@edforge/ui'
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
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { useCurrentUserName } from '../../../hooks/useCurrentUserName'
import { calendarKind, dayLabel } from '../../../lib/finance'
import { moneyRight, decides, type FinancePersona, type MoneyAction } from '../../../lib/money/rights'
import { useShareReceipt } from '../../../lib/share-receipt'
import { amountInWords, dollarsInWords } from '../../../utils/amount-in-words'
import { financeErrorMessage } from '../../../lib/finance-error-messages'
import { showErrorToast } from '../../../lib/requestIdToast'
import { formatPaymentGateway } from '../../../components/billing/invoice-detail/gateway-label'
import { RefundPaymentDialog } from '../../../components/billing/payments/RefundPaymentDialog'
import { VoidReceiptAlert } from '../../../components/billing/payments/VoidReceiptAlert'
import { canRefund } from '../../../components/billing/payments-month/usePaymentActions'
import { ReceiptPaper } from '../../../components/billing/receipt/ReceiptPaper'
import { DeclineSheet, RefundWaiting } from '../../../components/billing/receipt/RefundWaiting'
import { DangerRow, Row, Section } from '../../../components/billing/receipt/sections'
import { paymentShareRows } from '../../../components/billing/receipt/receipt-shares'

const FINANCE: readonly string[] = ['admin', 'principal', 'vice-principal', 'accountant', 'parent']

export default function FinanceReceiptPage() {
  const { paymentId } = useParams({ strict: false }) as { paymentId: string }
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const receipt = usePaymentReceipt(paymentId, schoolId)
  const payment = usePayment(paymentId, schoolId)
  useFramePage()

  if (receipt.isLoading || receipt.isPending || payment.isLoading) return <Loading />
  if (!receipt.data || !payment.data) return <Failed error={receipt.error ?? payment.error} onRetry={() => void Promise.all([receipt.refetch(), payment.refetch()])} />
  return <ReceiptView schoolId={schoolId ?? ''} receipt={receipt.data} payment={payment.data} />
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

function ReceiptView({ schoolId, receipt, payment }: { schoolId: string; receipt: Receipt; payment: Payment }) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`receiptPage.${key}`, o)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const navigate = useNavigate()
  const isPhone = useIsPhone()
  const online = useOnlineStatus()
  const settings = useFinanceSettings()
  const calendar = calendarKind(settings.calendarSystem)
  const { format, formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  const money = (n: number) => (Number.isInteger(n) ? formatWhole(n) : format(n))
  const today = useSchoolToday()

  const personas = usePersonas(undefined, schoolId).filter((p): p is FinancePersona => FINANCE.includes(p))
  const right = (action: MoneyAction) => moneyRight(personas, action)
  const flag = useFinanceFlag('finMoneyApprovals')
  const moneyRequests = useMoneyRequests(flag ? schoolId : undefined)
  const askLive = flag && moneyRequests.state === 'ready'

  const singleInvoice = paymentShareRows(payment)
  const invoiceId = singleInvoice.length === 1 ? singleInvoice[0].invoiceId : undefined
  const invoice = useInvoice(schoolId, invoiceId ?? '').data
  const principal = useQuery({
    queryKey: ['school-principal', schoolId],
    queryFn: () => apiGet<{ principalName?: string }>(`/schools/${encodeURIComponent(schoolId)}`),
    enabled: !!schoolId,
    staleTime: 5 * 60 * 1000,
  }).data?.principalName
  const approver = principal || k('thePrincipal')

  const delivery = usePaperDelivery(schoolId, 'receipt', [payment.id])
  const undelivered = delivery.data?.find((d) => d.deliveryKnown && d.state === 'failed')

  const requests = useRefundRequests(askLive ? schoolId : undefined, { status: 'pending_approval' })
  const waiting = requests.rows.find((r) => r.paymentId === payment.id)
  const asker = useUserDisplayNames(waiting ? [waiting.requestedBy] : [])[waiting?.requestedBy ?? ''] ?? k('someone')
  const approvals = useMoneyApprovals(waiting ? schoolId : undefined)
  const canWithdraw = !!approvals.data?.items.find((a) => a.id === waiting?.id)?.canWithdraw

  const approve = useApproveRefund(schoolId)
  const decline = useDeclineRefund(schoolId)
  const withdraw = useWithdrawRefund(schoolId)
  const voidNow = useVoidPayment(schoolId)
  const refundNow = useCreateRefund(schoolId)
  const askRefund = useAskForRefund(schoolId)
  const askChange = useAskForMoneyChange(schoolId)
  const share = useShareReceipt()
  const download = useDownloadReceiptPdf()
  const me = useCurrentUserName()

  const [voiding, setVoiding] = useState<'do' | 'ask' | null>(null)
  const [refunding, setRefunding] = useState<'do' | 'ask' | null>(null)
  const [declining, setDeclining] = useState(false)

  const fail = (err: unknown, fallback: string) => showErrorToast(financeErrorMessage(err, t) ?? fallback, err)
  const print = () => download.mutate({ schoolId, paymentId: payment.id, receiptNumber: receipt.receiptNumber })
  const sharePdf = () =>
    share.mutate(
      { paymentId: payment.id, schoolId, receiptNumber: receipt.receiptNumber, title: k('shareTitle', { number: receipt.receiptNumber, name: receipt.studentName }) },
      { onSuccess: (outcome) => outcome === 'downloaded' && toast.success(k('downloaded')) },
    )

  const approveWaiting = () =>
    void approve.mutateAsync({ refundId: waiting!.id }).then(
      () => toast.success(k('goesBack', { amount: money(waiting!.amount) })),
      (err) => fail(err, k('approveFailed')),
    )
  const mine = !!waiting && canWithdraw
  const deciding = !!waiting && decides(right('refund')) && !mine

  const printJob: DockJobAction = { onPress: print, icon: Printer, style: 'quiet' }
  useDockPlace({
    shape: 'record',
    kind: 'Payment',
    back: { label: k('payments'), href: '/finance/payments' },
    values: deciding ? { amount: money(waiting!.amount) } : undefined,
    jobs: deciding
      ? { [k('decline')]: { onPress: () => setDeclining(true), style: 'quiet' }, [k('approveAmount', { amount: money(waiting!.amount) })]: { onPress: approveWaiting, style: 'filled' } }
      : { [k('print')]: printJob, [k('share')]: { onPress: sharePdf, icon: Share, style: 'filled' } },
    more: deciding ? [{ label: k('printReceipt'), icon: Printer, onPress: print }, { label: k('shareReceipt'), icon: Share, onPress: sharePdf }] : undefined,
  })

  const status = payment.status
  const reversed = status === 'refunded' || status === 'cancelled'
  const statusWord = k(`status.${status}`, { defaultValue: status })
  const number = receipt.receiptNumber
  const paidAt = payment.paidAt?.includes('T') ? new Date(payment.paidAt) : null
  const inZone = (options: Intl.DateTimeFormatOptions) => (paidAt ? new Intl.DateTimeFormat(lang === 'ne' ? 'ne-NP' : 'en-US', { timeZone: settings.timezone, ...options }).format(paidAt) : null)
  const time = inZone({ hour: 'numeric', minute: '2-digit' })
  const shortDay = calendar === 'bs' ? dayLabel(receipt.paidDate, calendar, lang) : new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${receipt.paidDate.slice(0, 10)}T00:00:00Z`))
  const longDay = calendar === 'bs' ? shortDay : `${shortDay}, ${receipt.paidDate.slice(0, 4)}`
  const word = formatPaymentGateway(receipt.gateway, t)
  const method = ['bank_transfer', 'cash', 'cheque'].includes(receipt.gateway) ? word.toLocaleLowerCase(lang) : word
  const reference = receipt.transactionId && receipt.transactionId !== receipt.paymentId ? receipt.transactionId : undefined
  const payer = payment.payerName || receipt.paidBy
  const grade = payment.gradeLevel ? k('grade', { grade: payment.gradeLevel }) : undefined
  const words = settings.currency === 'NPR' || settings.currency === 'INR' ? amountInWords(receipt.amount, lang) : dollarsInWords(receipt.amount)
  const receivedBy = payment.createdByName ?? me
  const lastRefund = payment.refunds?.filter((r) => r.status === 'completed').at(-1)

  // Same day: the person who takes money may void it. After the day closes the principal does, and the office asks.
  const sameDay = receipt.paidDate.slice(0, 10) === today
  const voidRight = right(sameDay ? 'void-payment-same-day' : 'void-payment-after-close')
  const voidMode = status !== 'completed' || waiting ? null : voidRight === 'do' || decides(voidRight) ? 'do' : voidRight === 'ask' && askLive ? 'ask' : null
  const refundRight = right('refund')
  const refundMode = !canRefund(payment) || waiting ? null : decides(refundRight) ? 'do' : refundRight === 'ask' && askLive ? 'ask' : null

  const goPayments = () => void navigate({ to: '/payments' })
  const paper = (
    <ReceiptPaper
      label={k('theReceipt')}
      school={receipt.schoolName}
      schoolLine={[receipt.schoolAddress, receipt.schoolPhone].filter(Boolean).join(' · ') || undefined}
      stamp={{ word: statusWord, tone: status === 'cancelled' ? 'void' : status === 'refunded' ? 'refunded' : 'paid' }}
      numberLabel={k('receipt')}
      number={number}
      dateLabel={k('date')}
      date={longDay}
      time={paidAt ? `${inZone({ weekday: 'long' })} · ${time}` : undefined}
      fromLabel={k('receivedFrom')}
      from={
        <>
          <b>{payer}</b> {k('for')} <b>{receipt.studentName}</b>
          {grade && `, ${grade}`}
        </>
      }
      lines={receipt.lineItems.map((l) => ({ label: l.description, amount: money(l.total).replace(/^\D+/, '') }))}
      totalLabel={k('total')}
      total={money(receipt.amount)}
      words={[words, reference ? k('methodNo', { method, number: reference }) : method].join(' · ')}
      receivedBy={receivedBy ? k('receivedBy', { name: receivedBy }) : undefined}
    />
  )

  const rows = paymentShareRows(payment)
  const figure = money(receipt.amount)
  const symbol = /^\D+/.exec(figure)?.[0] ?? ''
  const main = (
    <div className="min-w-0">
      <div className="mt-1 flex items-center gap-2.5">
        <span
          className={
            reversed
              ? 'inline-flex h-6 items-center rounded-md bg-background-tertiary px-2 text-xs font-semibold text-text-secondary'
              : 'inline-flex h-6 items-center gap-1 rounded-md bg-state-success-bg px-2 text-xs font-semibold text-state-success-fg'
          }
        >
          {status === 'completed' && <span aria-hidden="true">✓</span>}
          {statusWord}
        </span>
        <span className="text-phone-footnote text-text-secondary">{[number, shortDay, time].filter(Boolean).join(' · ')}</span>
      </div>
      <div className="mt-2.5 text-phone-footnote text-text-secondary">
        {status === 'refunded' && lastRefund
          ? k('refundedBy', { method, date: dayLabel(lastRefund.refundedAt ?? lastRefund.createdAt, calendar, lang) })
          : status === 'cancelled'
            ? k('voided')
            : k('receivedByMethod', { method })}
      </div>
      <div
        className={
          /* allow-arbitrary-spacing: the amount is drawn at 40px (.f-hero); the type scale has no 40 */
          'font-[family-name:var(--font-display)] text-[40px] font-bold leading-11 tracking-[-0.02em] tabular-nums'
        }
      >
        <small className="mr-1 text-lg font-semibold tracking-normal text-text-secondary">{symbol}</small>
        {figure.slice(symbol.length)}
      </div>

      {!online && (
        <InlineAlert variant="neutral" className="mt-3" title={k('offline')}>
          {k('offlineDetail')}
        </InlineAlert>
      )}
      {undelivered && (
        <InlineAlert variant="warning" className="mt-3" title={k('undelivered')}>
          {k('undeliveredDetail', { name: payer })}
        </InlineAlert>
      )}
      {waiting && (
        <RefundWaiting
          title={deciding ? k('waitsForYou') : k('waitsFor', { name: approver })}
          what={k('waitingWhat', { amount: money(waiting.amount), name: payer, method, why: waiting.reason })}
          note={deciding ? k('approveNote', { asker, name: payer }) : k('waitingNote', { asker: mine ? k('you') : asker, name: approver })}
          approveLabel={k('approveAmount', { amount: money(waiting.amount) })}
          onApprove={deciding ? approveWaiting : undefined}
          onDecline={deciding ? () => setDeclining(true) : undefined}
          onWithdraw={mine ? () => void withdraw.mutateAsync({ refundId: waiting.id }).then(() => toast.success(k('withdrawn')), (err) => fail(err, k('withdrawFailed'))) : undefined}
          busy={approve.isPending || decline.isPending || withdraw.isPending}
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
          const settled = single && invoice?.amountDue === 0
          return (
            <Row
              key={share.invoiceId ?? `previous-${share.studentId}`}
              title={share.kind === 'previous' ? k('previousDues') : (single && invoice?.invoiceNumber) || share.invoiceNumber || receipt.invoiceNumber}
              sub={single ? [new Intl.ListFormat(lang).format(receipt.lineItems.map((l) => l.description)), settled ? k('nowPaid') : null].filter(Boolean).join(' · ') : share.studentName}
              value={money(share.amount).replace(/^\D+/, '')}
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

      {(refundMode || voidMode) && online && (
        <Section heading={k('wrong')}>
          {refundMode && (
            <DangerRow
              title={refundMode === 'ask' ? k('askRefund') : k('refund')}
              sub={refundMode === 'ask' ? k('askRefundDetail', { name: approver }) : k('refundDetail')}
              onPress={() => setRefunding(refundMode)}
            />
          )}
          {voidMode && (
            <DangerRow
              title={voidMode === 'ask' ? k('askVoid') : k('void')}
              sub={voidMode === 'ask' ? k('askVoidDetail', { name: approver }) : k('voidDetail')}
              onPress={() => setVoiding(voidMode)}
            />
          )}
        </Section>
      )}
    </div>
  )

  return (
    <div>
      <div className="mb-4 flex items-start gap-3 touch:mb-3 touch:justify-center">
        <div className="min-w-0 flex-1 touch:flex-none touch:text-center">
          <h1 className="m-0 font-[family-name:var(--font-display)] text-3xl font-bold leading-9 text-text-primary touch:font-sans touch:text-phone-body touch:font-semibold touch:leading-5.5">
            {k('title', { number })}
          </h1>
          <button type="button" onClick={goPayments} className="mt-1 border-0 bg-transparent p-0 font-sans text-sm text-text-secondary touch:hidden">
            {k('payments')}
          </button>
        </div>
        <div className="flex gap-2 touch:hidden">
          <HeadButton icon={<Share aria-hidden="true" className="h-4 w-4" />} label={k('share')} onPress={sharePdf} />
          <HeadButton icon={<Printer aria-hidden="true" className="h-4 w-4" />} label={k('print')} onPress={print} />
        </div>
      </div>

      {isPhone ? (
        <>
          {main}
          <h2 className="mb-2 mt-5.5 font-[family-name:var(--font-display)] text-lg font-semibold leading-6.5">{k('theReceipt')}</h2>
          {paper}
        </>
      ) : (
        <div className="grid grid-cols-[minmax(0,6fr)_minmax(0,5fr)] items-start gap-7">
          {main}
          <div className="sticky top-18">
            <div className="mb-2 text-phone-footnote font-semibold text-text-secondary">{k('asReceived', { name: payer })}</div>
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
          ask={refunding === 'ask'}
          isPending={refundNow.isPending || askRefund.isPending}
          onCancel={() => setRefunding(null)}
          onConfirm={async (data: CreateRefundDto) => {
            // A refusal is explained inside the dialog, which stays open.
            if (refunding === 'ask') await askRefund.mutateAsync({ paymentId: payment.id, invoiceId: invoiceId ?? '', amount: data.amount, reason: data.reason })
            else await refundNow.mutateAsync({ paymentId: payment.id, data })
            toast.success(refunding === 'ask' ? k('sent', { name: approver }) : t('paymentsList.refundSuccess'))
            setRefunding(null)
          }}
        />
      )}
    </div>
  )
}

function HeadButton({ icon, label, onPress }: { icon: ReactNode; label: string; onPress: () => void }) {
  return (
    <button type="button" onClick={onPress} className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border-0 bg-transparent px-3 font-sans text-sm font-semibold text-tint hover:bg-tint/10">
      {icon}
      {label}
    </button>
  )
}
