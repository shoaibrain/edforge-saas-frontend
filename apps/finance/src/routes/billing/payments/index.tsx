/**
 * Admin Payments List Page
 *
 * View all payments for a school with filtering, void, and refund actions.
 * Route: /finance/billing/payments
 */

import { useState, useMemo, useCallback } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { AnimatePresence } from 'framer-motion'
import { toast } from 'sonner'
import {
  TanstackDataTable,
  createActionsColumn,
  createSelectColumn,
  IdentityCell,
  PageHeader,
  StatBand,
  type StatMetric,
  Select,
  FilterSelect,
  SelectionContextBar,
  PdfAction,
  Button,
  InlineAlert,
  FileMark,
  type SelectionAction,
} from '@edforge/ui'
import type { ColumnDef } from '@edforge/ui'
import type { RowSelectionState } from '@tanstack/react-table'
import { EntityIdDisplay } from '@edforge/archetype'
import {
  CreditCard,
  Eye,
  Ban,
  RotateCcw,
  Receipt,
  Users,
} from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { useAppStore } from '../../../stores/app.store'
import {
  useSchoolPayments,
  usePaymentsSummary,
  useVoidPayment,
  useCreateRefund,
  useExportPaymentsCsv,
  useDownloadReceiptPdf,
  buildServerPaginationProps,
} from '@edforge/finance-services'
import { useSchoolGradeOptions } from '../../../hooks/useSchoolGradeOptions'
import { formatGatewayLabel } from '@edforge/types'
import type { CreateRefundDto, Payment } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { formatDateDual } from '../../../utils/format-date'
import { FinanceStatusChip, ExportCsvButton } from '../../../components/shared'
import { BulkVoidPaymentsDrawer } from '../../../components/billing/BulkVoidPaymentsDrawer'
import { VoidPaymentDialog } from '../../../components/billing/payments/VoidPaymentDialog'
import { RefundPaymentDialog } from '../../../components/billing/payments/RefundPaymentDialog'
import { notifyComingSoon } from '../../../components/shared'
import { BulkSendReceiptsDrawer } from '../../../components/billing/BulkSendReceiptsDrawer'
import { BulkReceiptPdfExportDrawer } from '../../../components/billing/BulkReceiptPdfExportDrawer'
import { financeErrorMessage } from '../../../lib/finance-error-messages'
import { useSearchAllRecordsLabels } from '../../../lib/search-all-records-labels'
import { avatarUrl } from '@edforge/ui/avatar'
import {
  paymentSearchText,
  paymentSoleInvoice,
  paymentStudents,
  paymentTargetLabel,
} from '../../../lib/payment-targets'

type Translate = (key: string, options?: Record<string, unknown>) => string

// ============================================================================
// PER-ROW DOWNLOAD BUTTON (M1.5-FU.4)
// ============================================================================

/**
 * Per-row Download PDF icon button for the Payments list (M1.5-FU.4).
 *
 * Lives as its own component (not inline JSX) so each row gets its OWN
 * `useDownloadReceiptPdf` hook instance — `mutation.isPending` is then
 * naturally scoped per-row. Inline JSX with a single hoisted mutation
 * would make clicking row N's button disable EVERY row's button.
 *
 * Symmetric to `InvoiceDownloadIconButton` on the Invoice list (M1.6).
 * Style mirrors the surrounding View/Void/Refund icon buttons so the
 * actions column reads as a coherent group.
 *
 * Only rendered when `payment.receiptNumber` is set (i.e., the payment
 * is completed and has a receipt to download). Draft/cancelled rows
 * skip this button — see the actions-column cell below.
 */
function ReceiptDownloadIconButton({
  schoolId,
  paymentId,
  receiptNumber,
}: {
  schoolId: string
  paymentId: string
  receiptNumber?: string | null
}) {
  const downloadReceipt = useDownloadReceiptPdf()
  const { t } = useTranslation('payments')
  // A React-owned tooltip, not `title=`: the native one orphaned at the
  // page's top-left when the row unmounted mid-hover (Issue #22).
  return (
    <PdfAction
      size="icon"
      tooltip={t('pdf.receipt')}
      aria-label={t('pdf.downloadReceipt', { number: receiptNumber ?? '' })}
      pending={downloadReceipt.isPending}
      failed={downloadReceipt.isError}
      data-testid={`receipt-download-${paymentId}`}
      onClick={() =>
        downloadReceipt.mutate({
          schoolId,
          paymentId,
          receiptNumber: receiptNumber ?? undefined,
        })
      }
    />
  )
}

// ============================================================================
// COLUMN DEFINITIONS
// ============================================================================

function usePaymentColumns(
  handleVoidClick: (payment: Payment) => void,
  handleRefundClick: (payment: Payment) => void,
  voidIsPending: boolean,
  formatAmount: (amount: number, opts?: { decimals?: number }) => string,
): ColumnDef<Payment, unknown>[] {
  const { t } = useTranslation('payments')
  const colSettings = useFinanceSettings()
  // M1.5-FU.3 — used by the View Receipt eye-icon cell below to
  // navigate in-MFE to /finance/payments/$paymentId/receipt instead
  // of the prior cross-MFE viewDocument shim.
  const navigate = useNavigate()
  // M1.5-FU.4 — used by the per-row Download PDF button. Reading
  // here (not via a prop) keeps the column hook's signature
  // small + symmetric to `navigate` above. The cell renders the
  // button only when schoolId is set, mirroring the rest of the
  // Payments page (queries are gated on schoolId too).
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  return useMemo(
    () => [
      // Sprint G.1 — row selection on payments table. Enables future
      // bulk-receipt-pdf-export (Sprint G.3/G.4) and any bulk-void /
      // bulk-export flows downstream.
      createSelectColumn<Payment>(),
      {
        accessorKey: 'receiptNumber',
        header: t('receipt.receiptNumber'),
        cell: ({ row }) => (
          <span className="font-medium text-[rgb(var(--text-primary))]">
            <EntityIdDisplay entity="payment" data={row.original} variant="inline" />
          </span>
        ),
        enableSorting: true,
      },
      {
        id: 'studentName',
        accessorFn: (row) => paymentSearchText(row, t, colSettings) || undefined,
        header: t('receipt.studentName'),
        cell: ({ row }) => {
          const students = paymentStudents(row.original, t)
          if (!students.label) return <span className="text-[rgb(var(--text-tertiary))]">—</span>
          if (!students.multiple) {
            return <IdentityCell name={students.label} avatarSrc={avatarUrl('student', students.studentId)} />
          }
          return (
            <div className="flex items-center gap-2.5 min-w-0" data-testid={`payment-students-${row.original.id}`}>
              <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]">
                <Users className="h-4 w-4" />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-sm font-medium text-[rgb(var(--text-primary))]">{students.label}</span>
                {students.names.length > 0 && (
                  <span className="truncate text-xs text-[rgb(var(--text-tertiary))]">{students.names.join(', ')}</span>
                )}
              </span>
            </div>
          )
        },
        sortingFn: (a, b) =>
          (paymentStudents(a.original, t).label ?? '').localeCompare(paymentStudents(b.original, t).label ?? ''),
        enableSorting: true,
      },
      {
        id: 'invoiceNumber',
        accessorFn: (row) => paymentTargetLabel(row, t, colSettings) ?? undefined,
        header: t('invoices.invoiceNumber'),
        cell: ({ row }) => {
          const sole = paymentSoleInvoice(row.original)
          if (sole) {
            return (
              <span className="text-[rgb(var(--text-secondary))]">
                <EntityIdDisplay
                  entity="invoice"
                  data={{ invoiceNumber: sole.number ?? undefined, id: sole.id }}
                  variant="inline"
                />
              </span>
            )
          }
          return (
            <span className="text-[rgb(var(--text-secondary))]" data-testid={`payment-target-${row.original.id}`}>
              {paymentTargetLabel(row.original, t, colSettings) ?? '—'}
            </span>
          )
        },
        enableSorting: false,
      },
      {
        accessorKey: 'amount',
        header: t('lineItems.amount'),
        cell: ({ row }) => (
          <span className="font-medium text-[rgb(var(--text-primary))]">
            {formatAmount(row.original.amount)}
          </span>
        ),
        meta: { align: 'right' as const },
        enableSorting: true,
      },
      {
        accessorKey: 'gateway',
        header: t('paymentsList.gateway'),
        cell: ({ row }) => (
          <span className="text-[rgb(var(--text-secondary))]">
            {formatGatewayForLocale(row.original.gateway, t)}
          </span>
        ),
        enableSorting: false,
      },
      {
        accessorKey: 'status',
        header: t('invoices.status'),
        cell: ({ row }) => <FinanceStatusChip status={row.original.status} />,
        meta: { align: 'center' as const },
        enableSorting: false,
      },
      {
        id: 'date',
        header: t('paymentsList.date'),
        accessorFn: (row) => row.paidAt ?? row.createdAt,
        cell: ({ row }) => (
          <span className="text-[rgb(var(--text-secondary))]">
            {row.original.paidAt
              ? formatDateDual(row.original.paidAt, colSettings)
              : row.original.createdAt
                ? formatDateDual(row.original.createdAt, colSettings)
                : '-'}
          </span>
        ),
        enableSorting: true,
      },
      createActionsColumn<Payment>({
        cell: ({ row }) => {
          const payment = row.original
          return (
            <div className="flex items-center justify-end gap-1">
              {/* View receipt + Download PDF — Sprint M1.5-FU.7.2:
                  BOTH buttons require status === 'completed' (not just
                  receiptNumber). Refunded / voided / failed payments
                  may carry a stale receiptNumber from when they were
                  briefly completed, but the backend rejects
                  /payments/:id/receipt + /payments/:id/receipt/pdf
                  with 400 BAD_REQUEST 'Receipt is only available for
                  completed payments'. Hiding the buttons prevents the
                  operator from ever seeing a 400 — a refunded payment
                  has no operator-actionable receipt path anyway.
                  Symmetric for both the View eye-icon (M1.5-FU.3
                  origin) and the Download action (M1.5-FU.4 origin).
                  User-reported "Its not consistently working for all
                  the payments" resolves on the spot (Issue #19). */}
              {payment.status === 'completed' && payment.receiptNumber && (
                <button
                  type="button"
                  onClick={() =>
                    navigate({
                      to: '/payments/$paymentId/receipt',
                      params: { paymentId: payment.id },
                    })
                  }
                  className="p-1.5 rounded-md hover:bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]"
                  // Sprint M1.5-FU.7.5 — `title=` removed for the same
                  // reason as ReceiptDownloadIconButton; aria-label
                  // preserves the accessible name.
                  aria-label={t('paymentsList.viewReceipt')}
                >
                  <Eye className="w-4 h-4" />
                </button>
              )}
              {activeSchoolId &&
                payment.status === 'completed' &&
                payment.receiptNumber && (
                  <ReceiptDownloadIconButton
                    schoolId={activeSchoolId}
                    paymentId={payment.id}
                    receiptNumber={payment.receiptNumber}
                  />
                )}
              {/* Void (for completed only) */}
              {payment.status === 'completed' && (
                <button
                  onClick={() => handleVoidClick(payment)}
                  disabled={voidIsPending}
                  className="p-1.5 rounded-md hover:bg-[rgb(var(--state-danger-bg)/0.18)] text-[rgb(var(--state-danger-fg))] dark:hover:bg-[rgb(var(--state-danger-bg)/0.18)] dark:text-[rgb(var(--state-danger-fg))]"
                  title={t('paymentsList.voidPayment')}
                  aria-label={t('paymentsList.voidPayment')}
                >
                  <Ban className="w-4 h-4" />
                </button>
              )}
              {/* Refund (for completed or partially_refunded) */}
              {(payment.status === 'completed' ||
                payment.status === 'partially_refunded') && (
                <button
                  onClick={() => handleRefundClick(payment)}
                  className="p-1.5 rounded-md hover:bg-[rgb(var(--state-warning-bg)/0.18)] text-[rgb(var(--state-warning-fg))] dark:hover:bg-[rgb(var(--state-warning-bg)/0.18)] "
                  title={t('paymentsList.refundPayment')}
                  aria-label={t('paymentsList.refundPayment')}
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
            </div>
          )
        },
      }),
    ],
    [handleVoidClick, handleRefundClick, voidIsPending, formatAmount, colSettings, navigate, activeSchoolId, t],
  )
}

function formatGatewayForLocale(gateway: string, t: Translate): string {
  const gatewayKey = gateway === 'bank_transfer'
    ? 'bankTransfer'
    : gateway === 'connect_ips'
      ? 'connectips'
      : gateway
  return t(`gateway.${gatewayKey}`, {
    defaultValue: formatGatewayLabel(gateway),
  })
}

// ============================================================================
// MAIN PAGE
// ============================================================================

export default function PaymentsPage() {
  const { t } = useTranslation('payments')
  const navigate = useNavigate()
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const settings = useFinanceSettings()
  const { format, formatCompact } = useCurrency(settings)

  const [statusFilter, setStatusFilter] = useState('')
  const [gatewayFilter, setGatewayFilter] = useState('')
  // Sprint B.5 — grade filter routes the backend through GSI14 (sparse;
  // unresolved-snapshot rows do NOT appear on this filter).
  const [gradeFilter, setGradeFilter] = useState('')

  // Sprint G.1 — row selection state (controlled by DataTable). Foundation
  // for future bulk-receipt-pdf-export (Sprint G.3/G.4); the empty bulk-
  // actions slot below renders only when at least one row is selected.
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})

  // Dialog state: which payment is being voided or refunded
  const [voidTarget, setVoidTarget] = useState<Payment | null>(null)
  const [refundTarget, setRefundTarget] = useState<Payment | null>(null)

  // Sprint B-tail: list page opts into the Unknown-grade chip so operators
  // can audit rows the A.5 backfill flagged `gradeLevelResolutionStatus:
  // 'unresolved'` (absent from GSI14; invisible to regular grade chips).
  const { options: gradeOptions } = useSchoolGradeOptions(schoolId ?? null, {
    includeUnknownOption: true,
  })

  const {
    data: payments,
    isLoading,
    hasMore,
    error: listError,
    resetToFirstPage,
    loadMore,
    isFetchingNextPage,
  } = useSchoolPayments(schoolId ?? '', {
    ...(statusFilter && { status: statusFilter }),
    ...(gatewayFilter && { gateway: gatewayFilter }),
    ...(gradeFilter && { gradeLevel: gradeFilter }),
  })

  // Issue #357 — the hook is cursor-paginated; the page never passed the
  // controls on, so the table stopped at the first server page.
  const searchAllRecordsLabels = useSearchAllRecordsLabels()
  const { serverPagination, isFetching } = buildServerPaginationProps({
    hasMore,
    loadMore,
    isFetchingNextPage,
    error: listError,
    resetToFirstPage,
    searchAllPages: true,
  })

  // Counts below are computed over the rows loaded so far; while the server
  // holds more they are a lower bound.
  const countSuffix = hasMore ? '+' : ''
  const voidMutation = useVoidPayment(schoolId ?? '')
  const refundMutation = useCreateRefund(schoolId ?? '')
  const exportCsvMutation = useExportPaymentsCsv()

  const paymentList = useMemo(() => (Array.isArray(payments) ? payments : []), [payments])

  // The page has no date filter, so the summary covers every payment, as the
  // list does. `data === null` is an API without the summary route.
  const summaryQuery = usePaymentsSummary(schoolId ?? '')
  const summary = summaryQuery.data ?? null

  // Fallback for an API without the summary route: the loaded rows.
  const kpi = useMemo(() => {
    const totalCollected = paymentList
      .filter((p) => p.status === 'completed')
      .reduce((sum, p) => sum + p.amount, 0)
    const completedCount = paymentList.filter((p) => p.status === 'completed').length
    const partialRefundCount = paymentList.filter((p) => p.status === 'partially_refunded').length
    const cancelledCount = paymentList.filter((p) => p.status === 'cancelled').length
    return { totalCollected, completedCount, partialRefundCount, cancelledCount }
  }, [paymentList])

  // Void handler: opens dialog instead of window.confirm()
  const handleVoidClick = useCallback((payment: Payment) => {
    setVoidTarget(payment)
  }, [])

  const handleVoidConfirm = async (reason: string) => {
    if (!voidTarget) return
    try {
      await voidMutation.mutateAsync({
        paymentId: voidTarget.id,
        data: { reason },
      })
      toast.success(t('paymentsList.voidSuccess'))
      setVoidTarget(null)
    } catch (err) {
      toast.error(financeErrorMessage(err, t) ?? t('paymentsList.voidFailed'))
    }
  }

  // Refund handler: opens dialog
  const handleRefundClick = useCallback((payment: Payment) => {
    setRefundTarget(payment)
  }, [])

  const handleRefundConfirm = async (data: CreateRefundDto) => {
    if (!refundTarget) return
    // A refusal is explained inside the dialog, which stays open.
    await refundMutation.mutateAsync({ paymentId: refundTarget.id, data })
    toast.success(t('paymentsList.refundSuccess'))
    setRefundTarget(null)
  }

  const columns = usePaymentColumns(
    handleVoidClick,
    handleRefundClick,
    voidMutation.isPending,
    format,
  )

  // Bulk surfaces on the Payments list:
  //   - Void (#229, cheap-path fan-out)
  //   - Send receipt (#230, D1 of the async-job framework, PR #339)
  //   - Download PDFs — Sprint G.4, wires G.2 backend worker via
  //     the shared BulkReceiptPdfExportDrawer
  const [bulkVoidTarget, setBulkVoidTarget] = useState<Payment[] | null>(null)
  const [bulkReceiptTarget, setBulkReceiptTarget] = useState<Payment[] | null>(null)
  // Sprint G.4 — receipt-side counterpart of the invoice-list
  // bulkPdfExportTarget state. Holds full Payment rows so the drawer's
  // preflight manifest can aggregate without refetching; server-side
  // eligibility still rules (the G.2 worker's status='completed' filter
  // is the source of truth).
  const [bulkPdfExportTarget, setBulkPdfExportTarget] = useState<Payment[] | null>(null)

  // ── ⑨ Selection Context Bar — state-aware action matrix (retires the
  // legacy floating pill). Void / Send receipt mirror the drawers' own
  // eligibility splits (`splitEligibleVoid` / `splitEligibleReceipts`:
  // completed + receipted); Download PDFs applies to completed
  // payments — the G.2 worker's status filter surfaced as the subset chip
  // up front instead of a post-hoc skip. Handlers receive `applicableIds`
  // only, so the drawers open with exactly the qualifying rows.
  const selectedPayments = useMemo(() => {
    const ids = new Set(Object.keys(rowSelection).filter((id) => rowSelection[id]))
    return paymentList.filter((p) => ids.has(p.id))
  }, [rowSelection, paymentList])

  const selectionActions = useMemo<SelectionAction[]>(() => {
    const byId = new Map(selectedPayments.map((p) => [p.id, p]))
    const rowsFor = (ids: string[]) =>
      ids.map((id) => byId.get(id)).filter((p): p is Payment => !!p)
    // Same predicate as splitEligibleVoid / splitEligibleReceipts.
    const receiptedCompletedIds = selectedPayments
      .filter((p) => p.status === 'completed' && p.receiptNumber)
      .map((p) => p.id)
    const completedIds = selectedPayments
      .filter((p) => p.status === 'completed')
      .map((p) => p.id)
    return [
      {
        id: 'void',
        label: t('paymentsList.voidSelected'),
        icon: <Ban className="h-3.5 w-3.5" />,
        danger: true,
        applicableIds: receiptedCompletedIds,
        disabledReason: t('paymentsList.selection.noneVoidable'),
        onAction: (ids) => setBulkVoidTarget(rowsFor(ids)),
      },
      {
        id: 'send-receipt',
        label: t('paymentsList.sendReceipt'),
        icon: <Receipt className="h-3.5 w-3.5" />,
        applicableIds: receiptedCompletedIds,
        disabledReason: t('paymentsList.selection.noneCompleted'),
        // D1 backend not built — see notifyComingSoon. Restore the
        // `setBulkReceiptTarget(<selected rows>)` call when it ships.
        onAction: () =>
          notifyComingSoon(
            t('asyncJobs.comingSoon.title'),
            t('asyncJobs.comingSoon.body', {
              feature: t('paymentsList.sendReceipt'),
            }),
          ),
      },
      {
        id: 'pdf-export',
        label: t('pdf.many', { count: completedIds.length }),
        icon: <FileMark />,
        applicableIds: completedIds,
        disabledReason: t('paymentsList.selection.noneCompleted'),
        onAction: (ids) => setBulkPdfExportTarget(rowsFor(Array.from(new Set(ids)))),
      },
    ]
  }, [selectedPayments, t])

  if (!schoolId) {
    return (
      <div className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">
        {t('paymentsList.selectSchool')}
      </div>
    )
  }


  // Tones reuse the FinanceStatusChip taxonomy so the FilterSelect dots agree
  // with the row status pills (completed=success, refunded/pending=warning,
  // failed=danger, cancelled=neutral).
  const STATUS_PRESETS = [
    { label: t('filters.allStatuses'), value: '' },
    { label: t('status.completed'), value: 'completed', tone: 'success' as const },
    { label: t('status.failed'), value: 'failed', tone: 'danger' as const },
    { label: t('status.cancelled'), value: 'cancelled', tone: 'neutral' as const },
    { label: t('status.refunded'), value: 'refunded', tone: 'warning' as const },
    { label: t('status.pending'), value: 'pending', tone: 'warning' as const },
  ]

  // ── StatBand metrics (calm; attention only via state) ────────────────────
  const loadingSub = t('paymentsList.summary.loading')
  // Received (gross) − totalRefunded = netCollected: a fully refunded
  // payment's `refunded.amount` is its whole amount.
  const received = summary
    ? {
        amount:
          summary.completed.amount + summary.partiallyRefunded.amount + summary.refunded.amount,
        count: summary.completed.count + summary.partiallyRefunded.count + summary.refunded.count,
      }
    : null
  const metrics: StatMetric[] = summary && received
    ? [
        {
          label: t('paymentsList.summary.netCollected'),
          value: formatCompact(summary.netCollected),
          iconSignature: 'finance',
          state: 'normal',
          primary: true,
          sub: t('paymentsList.summary.netCollectedSub', { count: summary.totalCount }),
        },
        {
          label: t('paymentsList.summary.receivedGross'),
          value: formatCompact(received.amount),
          iconSignature: 'finance_note',
          state: 'normal',
          sub: t('paymentsList.paymentCount', { count: received.count }),
        },
        {
          label: t('paymentsList.summary.refunded'),
          value: formatCompact(summary.totalRefunded),
          iconSignature: 'finance_receipt',
          state: summary.totalRefunded > 0 ? 'normal' : 'muted',
          sub: t('paymentsList.summary.refundedSub', {
            count: summary.refunded.count + summary.partiallyRefunded.count,
          }),
        },
        {
          label: t('paymentsList.summary.voided'),
          value: String(summary.voided.count),
          iconSignature: 'atrisk',
          state: summary.voided.count > 0 ? 'normal' : 'muted',
          sub: t('paymentsList.summary.voidedSub', { amount: formatCompact(summary.voided.amount) }),
        },
      ]
    : summaryQuery.isLoading
      ? [
          { label: t('paymentsList.summary.netCollected'), value: '—', iconSignature: 'finance', state: 'muted', primary: true, sub: loadingSub },
          { label: t('paymentsList.summary.receivedGross'), value: '—', iconSignature: 'finance_note', state: 'muted', sub: loadingSub },
          { label: t('paymentsList.summary.refunded'), value: '—', iconSignature: 'finance_receipt', state: 'muted', sub: loadingSub },
          { label: t('paymentsList.summary.voided'), value: '—', iconSignature: 'atrisk', state: 'muted', sub: loadingSub },
        ]
      : [
          {
            label: t('overview.kpi.collected'),
            value: `${formatCompact(kpi.totalCollected)}${countSuffix}`,
            iconSignature: 'finance',
            state: 'normal',
            primary: true,
            sub: t('paymentsList.summary.loadedSoFar', { count: paymentList.length }),
          },
          {
            label: t('status.completed'),
            value: `${kpi.completedCount}${countSuffix}`,
            iconSignature: 'finance_note',
            state: 'normal',
            sub: t('paymentsList.processed'),
          },
          {
            label: t('paymentsList.partialRefunds'),
            value: `${kpi.partialRefundCount}${countSuffix}`,
            iconSignature: 'finance_receipt',
            state: 'normal',
            sub: t('status.pending'),
          },
          {
            label: t('status.cancelled'),
            value: `${kpi.cancelledCount}${countSuffix}`,
            iconSignature: 'atrisk',
            state: kpi.cancelledCount > 0 ? 'normal' : 'muted',
          },
        ]

  const singlePayment = selectedPayments.length === 1 ? selectedPayments[0] : null
  const selectionBar = (
    <SelectionContextBar
      selectedCount={selectedPayments.length}
      totalCount={paymentList.length}
      onClear={() => setRowSelection({})}
      onSelectAll={() =>
        setRowSelection(Object.fromEntries(paymentList.map((p) => [p.id, true])))
      }
      actions={selectionActions}
      aria-label={t('headerZone.selection.aria')}
      labels={{
        selected: (count) => t('headerZone.selection.selected', { count }),
        selectAll: (total) => t('headerZone.selection.selectAll', { count: total }),
        clear: t('headerZone.selection.clear'),
      }}
      peek={
        singlePayment ? (
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-[rgb(var(--text-primary))]">
              {singlePayment.studentName ?? singlePayment.receiptNumber ?? '—'}
            </div>
            <div className="truncate text-2xs text-[rgb(var(--text-tertiary))]">
              {format(singlePayment.amount)} ·{' '}
              {t(`status.${singlePayment.status}`, { defaultValue: singlePayment.status })}
            </div>
          </div>
        ) : undefined
      }
    />
  )

  return (
    <div className="p-6 space-y-5">
      {/* Screen-reader page heading (breadcrumb names the page visually) */}
      <h1 className="sr-only">{t('paymentsList.title')}</h1>

      {/* ---- Page header (pagebar) ---- */}
      <PageHeader
        mode="pagebar"
        actions={[
          {
            label: t('overview.actions.recordPayment'),
            icon: <CreditCard className="h-3.5 w-3.5" />,
            primary: true,
            onClick: () => navigate({ to: '/payments/record' }),
          },
        ]}
      />

      {/* ---- StatBand — school-wide totals from the summary endpoint ---- */}
      {summaryQuery.isError && summaryQuery.data === undefined ? (
        <div
          role="alert"
          data-testid="payments-summary-error"
          className="flex flex-wrap items-center gap-3 rounded-xl border border-[rgb(var(--border-primary))] px-4 py-3 text-sm text-[rgb(var(--state-danger-fg))]"
        >
          <span className="flex-1">{t('paymentsList.summary.loadFailed')}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => void summaryQuery.refetch()}>
            {t('actions.retry')}
          </Button>
        </div>
      ) : (
        <>
          {summaryQuery.isError && (
            <div
              role="status"
              data-testid="payments-summary-stale"
              className="flex flex-wrap items-center gap-3 text-xs text-[rgb(var(--text-tertiary))]"
            >
              <span className="flex-1">{t('paymentsList.summary.stale')}</span>
              <Button type="button" variant="outline" size="sm" onClick={() => void summaryQuery.refetch()}>
                {t('actions.retry')}
              </Button>
            </div>
          )}
          {summary?.truncated && (
            <InlineAlert variant="warning" data-testid="payments-summary-partial">
              {t('paymentsList.summary.partial')}
            </InlineAlert>
          )}
          <StatBand
            metrics={metrics}
            ariaLabel={t('paymentsList.kpi.region')}
            aria-busy={summaryQuery.isLoading || undefined}
            data-testid="payments-summary"
            data-source={summary ? 'server' : summaryQuery.isLoading ? 'loading' : 'loaded-rows'}
          />
        </>
      )}

      {/* Data Table — status presets + gateway facet + grade "More filters"
          drive the server `useSchoolPayments` query (GSI14 for grade, indexed
          lookups for status / gateway) via the unified toolbar slots, NOT the
          client-side `facets` prop (which would double-filter the already-
          narrowed list). Search stays the built-in client filter; the
          full-school CSV export (useExportPaymentsCsv) lives in `toolbarExtra`. */}
      <TanstackDataTable<Payment>
        labels={searchAllRecordsLabels}
        className="min-h-96"
        columns={columns}
        data={paymentList}
        getRowId={(row) => row.id}
        isLoading={isLoading}
        isFetching={isFetching}
        serverPagination={serverPagination}
        tableId="finance.payments"
        enableSorting
        enableRowSelection={true}
        rowSelection={rowSelection}
        onRowSelectionChange={setRowSelection}
        enableColumnVisibility
        pagination={{ pageSize: 20 }}
        pageSizes={[10, 20, 50]}
        defaultSort={[{ id: 'date', desc: true }]}
        searchPlaceholder={t('paymentsList.searchPlaceholder')}
        presets={STATUS_PRESETS}
        activePreset={statusFilter}
        onPresetChange={(v) => setStatusFilter(v)}
        presetsLabel={t('invoices.status')}
        primaryFilter={
          <FilterSelect
            label={t('paymentsList.gateway')}
            icon={<CreditCard className="h-3.5 w-3.5" />}
            multiple={false}
            value={gatewayFilter ? [gatewayFilter] : []}
            onChange={(next) => setGatewayFilter(next[0] ?? '')}
            options={[
              { value: 'cash', label: t('gateway.cash') },
              { value: 'bank_transfer', label: t('gateway.bankTransfer') },
              { value: 'cheque', label: t('gateway.cheque') },
              { value: 'esewa', label: t('gateway.esewa') },
              { value: 'khalti', label: t('gateway.khalti') },
              { value: 'fonepay', label: t('gateway.fonepay') },
            ]}
          />
        }
        overflowFilters={
          /* Sprint B.5 — grade filter routes through GSI14 (sparse). Lives in
             the toolbar-owned overflow so it folds with the primary filter. */
          <Select
            size="sm"
            className="w-full"
            label={t('feeStructure.gradeLevels')}
            value={gradeFilter}
            onChange={(v) => setGradeFilter(v ?? '')}
            options={gradeOptions}
          />
        }
        overflowActiveCount={gradeFilter ? 1 : 0}
        onOverflowClear={() => setGradeFilter('')}
        toolbarExtra={
          <ExportCsvButton
            onClick={() => {
              if (!schoolId) return
              exportCsvMutation.mutate(schoolId, {
                onSuccess: () => toast.success(t('paymentsList.exportSuccess')),
                onError: () => toast.error(t('paymentsList.exportFailed')),
              })
            }}
            isExporting={exportCsvMutation.isPending}
          />
        }
        selectionBar={selectionBar}
        emptyState={{
          icon: <CreditCard className="w-10 h-10" />,
          title: t('empty.noPayments'),
          description: t('empty.noPaymentsDescription'),
          action: {
            label: t('paymentsList.recordManualPayment'),
            onClick: () => navigate({ to: '/payments/record' }),
          },
        }}
        maxHeight="calc(100vh - 24rem)"
      />

      {/* Void Payment Dialog */}
      <AnimatePresence>
        {voidTarget && (
          <VoidPaymentDialog
            payment={voidTarget}
            isPending={voidMutation.isPending}
            onConfirm={handleVoidConfirm}
            onCancel={() => setVoidTarget(null)}
          />
        )}
      </AnimatePresence>

      {/* Refund Payment Dialog */}
      <AnimatePresence>
        {refundTarget && (
          <RefundPaymentDialog
            payment={refundTarget}
            schoolId={schoolId ?? ''}
            isPending={refundMutation.isPending}
            onConfirm={handleRefundConfirm}
            onCancel={() => setRefundTarget(null)}
          />
        )}
      </AnimatePresence>

      {/* Bulk Void Drawer (#229) */}
      <BulkVoidPaymentsDrawer
        open={!!bulkVoidTarget}
        payments={bulkVoidTarget ?? []}
        schoolId={schoolId}
        onClose={() => setBulkVoidTarget(null)}
        onComplete={() => setRowSelection({})}
      />

      {/* Bulk Send Receipts Drawer (#230 — D1) */}
      <BulkSendReceiptsDrawer
        open={!!bulkReceiptTarget}
        payments={bulkReceiptTarget ?? []}
        schoolId={schoolId}
        onClose={() => setBulkReceiptTarget(null)}
        onComplete={() => setRowSelection({})}
      />

      {/* Sprint G.4 — Bulk Receipt PDF Export Drawer (mirror of the
          invoice-side drawer from PR #266). Mounted unconditionally: the
          drawer keeps polling a backgrounded export after close and toasts
          on completion — unmounting here would kill the poll and break the
          runs-in-background promise. onClose only clears the target,
          onComplete clears row selection per sibling-drawer convention. */}
      <BulkReceiptPdfExportDrawer
        open={!!bulkPdfExportTarget}
        onClose={() => setBulkPdfExportTarget(null)}
        onComplete={() => setRowSelection({})}
        schoolId={schoolId}
        payments={bulkPdfExportTarget ?? []}
      />
    </div>
  )
}
