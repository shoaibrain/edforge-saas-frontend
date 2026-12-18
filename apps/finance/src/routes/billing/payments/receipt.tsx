/**
 * Finance Receipt Page
 *
 * Route: /finance/payments/:paymentId/receipt (router-local
 * `/payments/$paymentId/receipt` under the finance basepath).
 *
 * A completed, voided or refunded payment shows its receipt as the review
 * screen draws it (ReceiptRecord), with the refund sheet and the void alert
 * over it. Pending and failed payments have no receipt; the page shows the
 * payment record instead, as it does when a voided or refunded receipt fails
 * to load. Search params: `invoiceId` (opened from that invoice: back returns
 * there) and `recorded` (straight after Record Payment: the banner).
 */

import { useState } from 'react'
import { toast } from 'sonner'
import { showErrorToast } from '../../../lib/requestIdToast'
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { useIsConcessionApprover, usePermission } from '@edforge/abac'
import { useInvoice, usePayment, usePaymentReceipt, useVoidPayment, useWaitingRefundRequests } from '@edforge/finance-services'
import { Skeleton, useIsPhone } from '@edforge/ui'
import { useCurrency } from '@edforge/types/use-currency'
import { AlertTriangle, ArrowLeft } from 'lucide-react'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { financeErrorMessage } from '../../../lib/finance-error-messages'
import { hasReceiptStatus } from '../../../lib/receipt-availability'
import { AuditTrailCard } from '../../../components/billing/audit/AuditTrailCard'
import { VoidReceiptAlert } from '../../../components/billing/payments/VoidReceiptAlert'
import { RefundSheet, type RefundTarget } from '../../../components/billing/payments/RefundSheet'
import { canRefund } from '../../../components/billing/payments-month/usePaymentActions'
import { PaymentStateDetail, ReceiptRecord, ReceiptRecordedBanner, receiptShape } from '../../../components/billing/receipt-detail'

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
  // Void and refund undo money already taken: the roles the server lets
  // manage billing (not a Vice Principal). The principal and an admin refund;
  // anyone else asks them (Shoaib, 17 Dec).
  const canReverse = usePermission('manage', 'billing', activeSchoolId ?? undefined)
  const approver = useIsConcessionApprover(activeSchoolId)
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
  const waiting = useWaitingRefundRequests(activeSchoolId, payment?.status === 'completed' ? payment.id : null)
  const voidMutation = useVoidPayment(activeSchoolId ?? '')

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

  const back = fromInvoiceId
    ? { label: t('receiptDetail.phone.backInvoice'), onPress: () => void navigate({ to: '/invoices/$invoiceId', params: { invoiceId: fromInvoiceId } }) }
    : { label: t('receiptDetail.phone.backPayments'), onPress: () => void navigate({ to: '/payments' }) }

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
  const canRefundPayment = canReverse && !!payment && canRefund(payment)
  const voidAlert = (
    <VoidReceiptAlert
      payment={voidOpen && payment ? payment : null}
      receiptNumber={payment?.receiptNumber ?? receipt.receiptNumber}
      studentName={receipt.studentName}
      busy={voidMutation.isPending}
      format={formatWhole}
      onConfirm={(reason) => void handleVoidConfirm(reason)}
      onCancel={() => setVoidOpen(false)}
    />
  )
  const targets: RefundTarget[] =
    shape.kind === 'invoice'
      ? singleInvoiceId
        ? [{ invoiceId: singleInvoiceId, label: invoice?.invoiceNumber ?? receipt.invoiceNumber, amount: receipt.amount }]
        : []
      : shape.rows.flatMap((r) => (r.kind === 'invoice' && r.invoiceId ? [{ invoiceId: r.invoiceId, label: r.invoiceNumber ?? r.invoiceId, amount: r.amount }] : []))

  return (
    <>
      <ReceiptRecord
        receipt={receipt}
        payment={payment}
        shape={shape}
        invoice={invoice}
        status={status}
        schoolId={activeSchoolId ?? ''}
        phone={isPhone}
        money={formatWhole}
        back={back}
        waiting={waiting.data ?? []}
        reverse={
          canVoidPayment || canRefundPayment
            ? {
                proposes: !approver,
                onRefund: canRefundPayment ? () => setRefundOpen(true) : undefined,
                onVoid: canVoidPayment ? () => setVoidOpen(true) : undefined,
              }
            : null
        }
        banner={
          recorded ? (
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
          ) : undefined
        }
      />
      {voidAlert}
      {refundOpen && payment && (
        <RefundSheet
          payment={payment}
          schoolId={activeSchoolId ?? ''}
          receiptNumber={receipt.receiptNumber}
          studentName={receipt.studentName}
          payer={payment.payerName || receipt.paidBy || receipt.studentName}
          targets={targets}
          proposes={!approver}
          money={formatWhole}
          onDone={(message) => {
            toast.success(message)
            setRefundOpen(false)
          }}
          onClose={() => setRefundOpen(false)}
        />
      )}
    </>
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
