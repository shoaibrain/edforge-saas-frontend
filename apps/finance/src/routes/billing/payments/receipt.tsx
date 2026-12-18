/**
 * Finance Receipt Page
 *
 * Route: /finance/payments/:paymentId/receipt
 * (resolves through Finance MFE's `basepath: '/finance'` from the
 * router-local path `/payments/$paymentId/receipt`)
 *
 * Laid out as the receipt board (S8-11): one line with the receipt number
 * and the date paid in BS and AD, the amount large, "Void or refund" behind
 * its own menu beside "Print or share" (the server-rendered PDF); on the
 * left the child, method, who received it and the school with its PAN; on
 * the right what it paid against and what each invoice still owes.
 *
 * Voided and refunded payments keep their receipt (Sprint 11 Phase 2): the
 * page shows it under a banner saying what happened, with the refunds.
 * Pending and failed payments have no receipt; the page shows the payment
 * record instead, as it does when a voided or refunded receipt fails to load.
 *
 * Loads the JSON receipt and the payment record. The payment says what the
 * money was applied to (its invoice, or each share of a spread payment), so
 * every invoice on the page links to it. Search params: `invoiceId` (opened
 * from that invoice — the back link returns there) and `recorded` (opened
 * straight after Record Payment — shows the "Payment recorded" banner).
 * Phones get PhoneReceipt, with the share sheet in its bottom bar.
 */

import { useState } from 'react'
import { toast } from 'sonner'
import { showErrorToast } from '../../../lib/requestIdToast'
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { usePermission } from '@edforge/abac'
import { useCreateRefund, useInvoice, usePayment, usePaymentReceipt, useVoidPayment } from '@edforge/finance-services'
import { Skeleton, useIsPhone } from '@edforge/ui'
import { useCurrency } from '@edforge/types/use-currency'
import { readPaymentTargets, type CreateRefundDto, type Payment } from '@edforge/types'
import { AlertTriangle, ArrowLeft } from 'lucide-react'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { financeErrorMessage } from '../../../lib/finance-error-messages'
import { hasReceiptStatus } from '../../../lib/receipt-availability'
import { AuditTrailCard } from '../../../components/billing/audit/AuditTrailCard'
import { VoidReceiptAlert } from '../../../components/billing/payments/VoidReceiptAlert'
import { RefundPaymentDialog } from '../../../components/billing/payments/RefundPaymentDialog'
import { canRefund } from '../../../components/billing/payments-month/usePaymentActions'
import { timeOf } from '../../../components/billing/payments-month/payments-list-spec'
import { bsSubOf } from '../../../components/billing/invoice-detail/invoice-detail-utils'
import { formatDate } from '../../../utils/format-date'
import { amountInWords } from '../../../utils/amount-in-words'
import {
  PaymentRefundsCard,
  PaymentStateBanner,
  PaymentStateDetail,
  ReceiptCoversCard,
  ReceiptDetailHeader,
  ReceiptPartiesCard,
  ReceiptRecordedBanner,
  ReceiptSharesCard,
  receiptShape,
} from '../../../components/billing/receipt-detail'
import { PhoneReceipt } from '../../../components/billing/receipt-detail/PhoneReceipt'

export default function FinanceReceiptPage() {
  const { t, i18n } = useTranslation('payments')
  const isPhone = useIsPhone()
  const navigate = useNavigate()
  const { paymentId } = useParams({ strict: false }) as { paymentId: string }
  const { invoiceId: fromInvoiceId, recorded } = useSearch({ strict: false }) as {
    invoiceId?: string
    recorded?: boolean
  }
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const settings = useFinanceSettings()
  const { format, formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  // Void and refund undo money already taken: the roles that may delete
  // billing records (not a Vice Principal, who can only view, create, edit).
  const canReverse = usePermission('delete', 'billing', activeSchoolId ?? undefined)
  const [voidOpen, setVoidOpen] = useState(false)
  const [refundOpen, setRefundOpen] = useState(false)

  const { data: receipt, isLoading, isPending, error, refetch } = usePaymentReceipt(
    paymentId,
    activeSchoolId,
  )
  // Best effort: without it the page still renders, just without links.
  const { data: payment, isLoading: paymentLoading } = usePayment(paymentId, activeSchoolId)

  const shape = receipt ? receiptShape(payment, fromInvoiceId ?? null) : null
  const singleInvoiceId = shape?.kind === 'invoice' ? shape.invoiceId : null
  const { data: invoice } = useInvoice(activeSchoolId ?? '', singleInvoiceId ?? '')
  const voidMutation = useVoidPayment(activeSchoolId ?? '')
  const knownStudents: Record<string, string> = {}
  for (const target of (payment && readPaymentTargets(payment)) ?? []) {
    if (target.studentId && target.studentName) knownStudents[target.studentId] = target.studentName
  }
  if (receipt?.studentId && receipt.studentName) knownStudents[receipt.studentId] ??= receipt.studentName

  const handleVoidConfirm = async (reason: string) => {
    if (!payment) return
    try {
      await voidMutation.mutateAsync({ paymentId: payment.id, data: { reason } })
      toast.success(t('paymentsList.voidSuccess'))
      setVoidOpen(false)
    } catch (err) {
      showErrorToast(financeErrorMessage(err, t) ?? t('paymentsList.voidFailed'), err)
    }
  }

  // Loading covers BOTH in-flight fetch AND the idle pre-resolution
  // window when activeSchoolId hasn't hydrated yet (same pattern as
  // the M1.5-FU.1 CodeRabbit fix on the shell receipt page).
  if (isLoading || isPending || paymentLoading) {
    return <ReceiptDetailSkeleton />
  }

  const backLink = fromInvoiceId ? (
    <Link
      to="/invoices/$invoiceId"
      params={{ invoiceId: fromInvoiceId }}
      className="hidden items-center gap-1.5 text-sm text-[rgb(var(--text-secondary))] transition-colors hover:text-[rgb(var(--text-primary))] phone:inline-flex print:hidden"
    >
      <ArrowLeft className="h-4 w-4" />
      {t('receiptDetail.backToInvoice')}
    </Link>
  ) : (
    <Link
      to="/payments"
      className="hidden items-center gap-1.5 text-sm text-[rgb(var(--text-secondary))] transition-colors hover:text-[rgb(var(--text-primary))] phone:inline-flex print:hidden"
    >
      <ArrowLeft className="h-4 w-4" />
      {t('receiptDetail.backToPayments')}
    </Link>
  )

  // Pending or failed: no receipt. Voided or refunded: a receipt with its
  // state, but when it does not load the payment record still says what
  // happened.
  const receiptMissing = error || !receipt || !shape
  if (payment && (!hasReceiptStatus(payment.status) || (payment.status !== 'completed' && receiptMissing))) {
    return (
      <div className="mx-auto max-w-7xl space-y-4 p-6">
        {backLink}
        <PaymentStateDetail
          payment={payment}
          schoolId={activeSchoolId ?? ''}
          settings={settings}
          format={format}
          notice={hasReceiptStatus(payment.status) ? t('receiptDetail.state.receiptUnavailable') : undefined}
        />
        {activeSchoolId && (
          <AuditTrailCard
            schoolId={activeSchoolId}
            entityType="PAYMENT"
            entityId={payment.id}
            settings={settings}
            format={format}
          />
        )}
      </div>
    )
  }

  if (receiptMissing) {
    // M1.5-FU.7.3 — differentiate by HTTP status so operators can
    // self-diagnose without re-reading the receipt list. The backend
    // returns descriptive 400 / 403 / 404 separately:
    //   400 — the payment has no receipt (pending / failed). Reached
    //         only when the payment record did not load either.
    //   403 — caller lacks billing:view on this school
    //   404 — payment id does not exist on this school
    //   else (incl. 5xx + network) — generic `failedToLoad`
    // axios-shape errors carry `response.status`; the runtime guard
    // tolerates either shape (or none) without TS pain.
    const status =
      (error as { response?: { status?: number } } | undefined)?.response?.status
    const messageKey =
      status === 400
        ? 'error.receiptNotAvailable'
        : status === 403
          ? 'error.receiptForbidden'
          : status === 404
            ? 'error.receiptNotFound'
            : 'error.failedToLoad'
    return (
      <div className="text-center py-16">
        <AlertTriangle className="w-10 h-10 mx-auto mb-3 text-[rgb(var(--state-danger-fg))]" />
        <p className="text-sm font-medium text-[rgb(var(--text-primary))]">
          {t(messageKey)}
        </p>
        <p className="mt-2 font-mono text-xs text-[rgb(var(--text-tertiary))]">{paymentId}</p>
        <div className="mt-4 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => navigate({ to: '/payments' })}
            className="px-4 py-2 rounded-lg text-sm font-medium border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))] transition-colors"
          >
            {t('flow.returnToPayments')}
          </button>
          <button
            type="button"
            onClick={() => void refetch()}
            className="px-4 py-2 rounded-lg text-sm font-medium bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))] hover:bg-[rgb(var(--tint-hover))] transition-colors"
          >
            {t('actions.retry')}
          </button>
        </div>
      </div>
    )
  }

  const status = payment?.status ?? receipt.status ?? 'completed'

  const canVoidPayment = canReverse && !!payment && payment.status === 'completed'
  // BS first, then AD, as a printed receipt carries both; the time only
  // when the payment record says when it was taken.
  const paidAd = formatDate(receipt.paidDate, settings)
  const paidBs = bsSubOf(receipt.paidDate, settings)
  const paidTime = payment?.paidAt && payment.paidAt.includes('T') ? timeOf(payment.paidAt, settings.timezone) : null
  const paidWhen = [paidBs ? `BS ${paidBs} (${paidAd})` : paidAd, paidTime].filter(Boolean).join(', ')
  const voidAlert = (
    <VoidReceiptAlert
      payment={voidOpen && payment ? payment : null}
      receiptNumber={payment?.receiptNumber ?? receipt.receiptNumber}
      studentName={receipt.studentName}
      busy={voidMutation.isPending}
      format={(n) => (Number.isInteger(n) ? formatWhole(n) : format(n))}
      onConfirm={(reason) => void handleVoidConfirm(reason)}
      onCancel={() => setVoidOpen(false)}
    />
  )

  if (isPhone) {
    return (
      <>
      <PhoneReceipt
        receipt={receipt}
        shape={shape}
        status={status}
        schoolId={activeSchoolId ?? ''}
        format={format}
        back={
          fromInvoiceId
            ? { label: t('receiptDetail.phone.backInvoice'), onPress: () => void navigate({ to: '/invoices/$invoiceId', params: { invoiceId: fromInvoiceId } }) }
            : { label: t('receiptDetail.phone.backPayments'), onPress: () => void navigate({ to: '/payments' }) }
        }
        onVoid={canVoidPayment ? () => setVoidOpen(true) : undefined}
      />
      {voidAlert}
      </>
    )
  }

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-6">
      {recorded && (
        <ReceiptRecordedBanner
          receiptNumber={receipt.receiptNumber}
          onDismiss={() =>
            void navigate({
              to: '/payments/$paymentId/receipt',
              params: { paymentId },
              search: { invoiceId: fromInvoiceId },
              replace: true,
            })
          }
        />
      )}

      {backLink}

      {payment && status !== 'completed' && (
        <PaymentStateBanner payment={payment} receipt={receipt} settings={settings} format={format} />
      )}

      <ReceiptDetailHeader
        receipt={receipt}
        status={status}
        clearance={payment?.clearance}
        schoolId={activeSchoolId ?? ''}
        when={paidWhen}
        amount={formatWhole(receipt.amount)}
        words={amountInWords(receipt.amount, i18n.language?.startsWith('ne') ? 'ne' : 'en')}
        invoice={
          shape.kind === 'invoice'
            ? { id: singleInvoiceId, number: invoice?.invoiceNumber ?? receipt.invoiceNumber }
            : null
        }
        shareCount={shape.kind === 'allocation' ? shape.rows.length : null}
        onVoid={canVoidPayment ? () => setVoidOpen(true) : undefined}
        onRefund={canReverse && payment && canRefund(payment) ? () => setRefundOpen(true) : undefined}
      />

      <div className="grid items-start gap-4 md:grid-cols-2">
        <ReceiptPartiesCard
          receipt={receipt}
          showAccountLink={shape.kind === 'invoice' || !payment?.familyId}
        />
        <div className="min-w-0 space-y-4">
          {shape.kind === 'invoice' ? (
            <ReceiptCoversCard
              receipt={receipt}
              invoiceId={singleInvoiceId}
              invoice={invoice}
              format={format}
            />
          ) : (
            <ReceiptSharesCard
              rows={shape.rows}
              total={receipt.amount}
              schoolId={activeSchoolId ?? ''}
              settings={settings}
              format={format}
            />
          )}
          {payment && status !== 'completed' && (
            <PaymentRefundsCard payment={payment} settings={settings} format={format} />
          )}
          {activeSchoolId && payment && (
            <AuditTrailCard
              schoolId={activeSchoolId}
              entityType="PAYMENT"
              entityId={payment.id}
              settings={settings}
              format={format}
              knownStudents={knownStudents}
            />
          )}
        </div>
      </div>

      {voidAlert}
      {refundOpen && payment && (
        <ReceiptRefund payment={payment} schoolId={activeSchoolId ?? ''} onClose={() => setRefundOpen(false)} />
      )}
    </div>
  )
}

/** The refund dialog, mounted only while open: the refund mutation lives with it. */
function ReceiptRefund({ payment, schoolId, onClose }: { payment: Payment; schoolId: string; onClose: () => void }) {
  const { t } = useTranslation('payments')
  const refundMutation = useCreateRefund(schoolId)
  const confirm = async (data: CreateRefundDto) => {
    // A refusal is explained inside the dialog, which stays open.
    await refundMutation.mutateAsync({ paymentId: payment.id, data })
    toast.success(t('paymentsList.refundSuccess'))
    onClose()
  }
  return (
    <RefundPaymentDialog
      payment={payment}
      schoolId={schoolId}
      isPending={refundMutation.isPending}
      onConfirm={confirm}
      onCancel={onClose}
    />
  )
}

function ReceiptDetailSkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-4 p-6" aria-busy="true">
      <Skeleton className="h-4 w-32" />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-56" />
        </div>
        <Skeleton className="h-10 w-80" />
      </div>
      <Skeleton className="h-28 w-full" />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Skeleton className="h-72 w-full" />
        <div className="space-y-4">
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      </div>
    </div>
  )
}
