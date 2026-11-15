/**
 * Admin Invoice Management Page
 *
 * List, filter, generate, issue, and cancel invoices.
 * Supports bulk selection with bulk-issue action and overdue status display.
 * Route: /finance/billing/invoices
 */

import { useState, useMemo, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { toast } from 'sonner'
import {
  Button,
  TanstackDataTable,
  AttentionCorner,
  AttentionCornerPill,
  AttentionCornerShade,
  SelectionContextBar,
  PdfAction,
  FileMark,
  useSignalAcks,
  type Signal,
  type SelectionAction,
  createSelectColumn,
  createActionsColumn,
  PageHeader,
  StatBand,
  type StatMetric,
  Select,
  InlineAlert,
  useServerSearch,
  type ColumnDef,
} from '@edforge/ui'
import { EntityIdDisplay, UuidBadge } from '@edforge/archetype'
import {
  Plus,
  FileText,
  Loader2,
  Check,
  X,
  Eye,
  Send,
  Clock,
  AlertTriangle,
} from 'lucide-react'
import type { RowSelectionState } from '@tanstack/react-table'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { useSchoolGradeOptions } from '../../../hooks/useSchoolGradeOptions'
import { useAppStore } from '../../../stores/app.store'
import {
  useInvoicesInfinite,
  useDashboardSummary,
  buildServerPaginationProps,
  useIssueInvoice,
  useCancelInvoice,
  useBulkIssueInvoices,
  useDownloadInvoicePdf,
} from '@edforge/finance-services'
import type { Invoice } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings, useFinanceSettingsReady } from '../../../layouts/FinanceLayout'
import { formatDateDual } from '../../../utils/format-date'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { financeErrorMessage } from '../../../lib/finance-error-messages'
import { parseAgreementCoversDraft, type AgreementCoversDraftError } from '../../../lib/agreement-errors'
import { AgreementCoversDraftDialog } from '../../../components/billing/AgreementCoversDraftDialog'
import { useIsConcessionApprover } from '@edforge/abac'
import { extractApiErrorCode } from '../../../lib/api-validation-errors'
import { utcDayStart } from '../../../utils/school-date'
import { notifyComingSoon } from '../../../components/shared'
import { BulkSendInvoiceReminderDrawer } from '../../../components/billing/BulkSendInvoiceReminderDrawer'
import { BulkPdfExportDrawer } from '../../../components/billing/BulkPdfExportDrawer'
import { FinanceStatusChip } from '../../../components/shared'
import { CancelInvoiceDialog } from '../../../components/billing/invoice-detail'
import { useServerTableLabels } from '../../../lib/server-table-labels'

type InvoiceStatusFilter = '' | 'draft' | 'issued' | 'partially_paid' | 'paid' | 'overdue' | 'cancelled'

/** Statuses the dues reminder applies to — paid/draft/cancelled are skipped. */
const REMINDABLE_STATUSES: Invoice['status'][] = ['overdue', 'issued', 'partially_paid']

/** Calculate how many days overdue an invoice is, as of `now` (the school's day start). */
function getOverdueDays(dueDate: string | undefined, now: Date): number {
  if (!dueDate) return 0
  const due = new Date(dueDate)
  const diffMs = now.getTime() - due.getTime()
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)))
}

/**
 * Per-row Download PDF icon button (M1.6).
 *
 * Lives as its own component (not inline JSX) so each row gets its OWN
 * `useDownloadInvoicePdf` hook instance — `mutation.isPending` is then
 * naturally scoped per-row. Inline JSX with a single hoisted mutation
 * would make clicking row N's button disable EVERY row's button.
 *
 * Style mirrors the surrounding View/Issue/Cancel icon buttons so the
 * actions column reads as a coherent group.
 */
function InvoiceDownloadIconButton({
  schoolId,
  invoiceId,
  invoiceNumber,
}: {
  schoolId: string
  invoiceId: string
  invoiceNumber?: string | null
}) {
  const downloadInvoice = useDownloadInvoicePdf()
  const { t } = useTranslation('payments')
  return (
    <PdfAction
      size="icon"
      tooltip={t('pdf.invoice')}
      aria-label={t('pdf.downloadInvoice', { number: invoiceNumber ?? '' })}
      pending={downloadInvoice.isPending}
      failed={downloadInvoice.isError}
      data-testid={`invoice-download-${invoiceId}`}
      onClick={() =>
        downloadInvoice.mutate({
          schoolId,
          invoiceId,
          invoiceNumber: invoiceNumber ?? undefined,
        })
      }
    />
  )
}

export default function InvoicesPage() {
  const { t } = useTranslation('payments')
  const navigate = useNavigate()
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const schoolToday = useSchoolToday()
  const { format, formatCompact } = useCurrency(settings)
  // Never paint real amounts in the SYSTEM_DEFAULTS currency while regional
  // settings are still resolving — placeholder until they settle.
  const money = (amount: number) => (settingsReady ? formatCompact(amount) : '—')

  // `?status=` opens the list filtered, e.g. on the drafts a batch made.
  // `?agreementChainId=` (from an agreement) limits the list to the invoices
  // any version of that agreement priced; the chip removes it.
  const { status: statusFromUrl, agreementChainId, agreementTitle } = useSearch({ strict: false }) as {
    status?: InvoiceStatusFilter
    agreementChainId?: string
    agreementTitle?: string
  }
  const clearAgreementFilter = () =>
    void navigate({
      to: '/invoices',
      search: (prev: Record<string, unknown>) => ({ ...prev, agreementChainId: undefined, agreementTitle: undefined }),
    })
  const [statusFilter, setStatusFilter] = useState<InvoiceStatusFilter>(statusFromUrl ?? '')
  // Sprint B.4 — grade filter routes the backend through GSI14.
  const [gradeFilter, setGradeFilter] = useState('')
  // FB-5.5 — billing-source filter (standard / agreement / mixed).
  const [billingSourceFilter, setBillingSourceFilter] = useState('')

  // Row selection state (controlled by DataTable)
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
  const [showBulkIssueConfirm, setShowBulkIssueConfirm] = useState(false)
  const [bulkReminderTarget, setBulkReminderTarget] = useState<Invoice[] | null>(null)
  // Sprint F.5 — bulk PDF export target (selected invoice rows, so the
  // drawer's preflight manifest can aggregate without refetching);
  // null = drawer closed.
  const [bulkPdfExportTarget, setBulkPdfExportTarget] = useState<Invoice[] | null>(null)

  // Cancel dialog state
  const [coversDraft, setCoversDraft] = useState<(AgreementCoversDraftError & { invoiceId: string }) | null>(null)
  const [cancelTarget, setCancelTarget] = useState<{ id: string; invoiceNumber: string; amountPaid: number; status: Invoice['status'] } | null>(null)

  // Sprint B-tail: list page opts into the Unknown-grade chip so operators
  // can audit rows the A.5 backfill flagged `gradeLevelResolutionStatus:
  // 'unresolved'` (absent from GSI14; invisible to regular grade chips).
  const { options: gradeOptions } = useSchoolGradeOptions(schoolId ?? null, {
    includeUnknownOption: true,
  })

  const search = useServerSearch('finance.invoices')
  const invoiceFilters = useMemo(
    () => ({
      ...(search.search && { search: search.search }),
      ...(statusFilter && { status: statusFilter as Invoice['status'] }),
      ...(gradeFilter && { gradeLevel: gradeFilter }),
      ...(billingSourceFilter && {
        billingSource: billingSourceFilter as 'standard' | 'agreement',
      }),
      ...(agreementChainId && { agreementChainId }),
    }),
    [statusFilter, gradeFilter, billingSourceFilter, agreementChainId, search.search],
  )

  const {
    items: invoices,
    isLoading,
    error: listError,
    hasMore,
    partial,
    loadMore,
    isFetchingNextPage,
    totalLoaded,
  } = useInvoicesInfinite(schoolId ?? '', invoiceFilters)

  const { data: dashboard } = useDashboardSummary(schoolId ?? '')

  const serverTableLabels = useServerTableLabels()
  const { serverPagination, isFetching } = buildServerPaginationProps({
    hasMore,
    loadMore,
    isFetchingNextPage,
    error: listError,
    partial,
  })

  const issueMutation = useIssueInvoice(schoolId ?? '')
  const cancelMutation = useCancelInvoice(schoolId ?? '')
  const approver = useIsConcessionApprover(schoolId)
  const bulkIssueMutation = useBulkIssueInvoices(schoolId ?? '')

  const countSuffix = hasMore ? '+' : ''
  const kpi = useMemo(() => {
    const summary = dashboard
    const overdueCount = summary?.invoicesByStatus?.overdue ?? 0
    const draftCount = summary?.invoicesByStatus?.draft ?? 0
    const paidCount = summary?.invoicesByStatus?.paid ?? 0
    return {
      totalInvoiced: summary?.totalInvoiced ?? 0,
      totalCollected: summary?.totalCollected ?? 0,
      outstanding: summary?.outstanding ?? 0,
      overdue: summary?.overdue ?? 0,
      overdueCount,
      draftCount,
      paidCount,
      collectionRate: summary?.collectionRate ?? 0,
    }
  }, [dashboard])

  // Selected draft invoice IDs for bulk issue
  const selectedDraftIds = useMemo(() => {
    return Object.keys(rowSelection)
      .filter((id) => rowSelection[id])
      .filter((id) => {
        const inv = invoices.find((i) => i.id === id)
        return inv?.status === 'draft'
      })
  }, [rowSelection, invoices])

  const handleIssue = async (invoiceId: string, overrideReason?: string) => {
    try {
      await issueMutation.mutateAsync(
        overrideReason ? { invoiceId, overrideAgreement: true, overrideReason } : invoiceId,
      )
      setCoversDraft(null)
      toast.success(t(overrideReason ? 'agreement.issueAnywaySuccess' : 'invoices.issueSuccess'))
    } catch (err) {
      const covers = !overrideReason ? parseAgreementCoversDraft(err) : null
      if (covers) {
        setCoversDraft({ ...covers, invoiceId })
        return
      }
      toast.error(financeErrorMessage(err, t) ?? t('invoices.issueFailed'))
      if (extractApiErrorCode(err) === 'AGREEMENT_ALREADY_PRICED') setCoversDraft(null)
    }
  }

  // Takes the row itself: the columns are memoised without `invoices`, so a
  // lookup by id here would read a stale list and see nothing paid.
  const openCancelDialog = (invoice: Invoice) => {
    setCancelTarget({
      id: invoice.id,
      invoiceNumber: invoice.invoiceNumber || invoice.id.slice(0, 8),
      amountPaid: invoice.amountPaid ?? 0,
      status: invoice.status,
    })
  }

  const handleConfirmCancel = async (reason: string) => {
    if (!cancelTarget) return
    try {
      await cancelMutation.mutateAsync({ invoiceId: cancelTarget.id, reason })
      toast.success(t('invoices.cancelSuccess'))
      setCancelTarget(null)
    } catch (err) {
      const invoiceId = cancelTarget.id
      const holdsPayments = extractApiErrorCode(err) === 'INVOICE_HAS_PAYMENTS'
      toast.error(financeErrorMessage(err, t) ?? t('invoices.cancelFailed'), {
        action: holdsPayments
          ? {
              label: t('financeErrors.viewPayments'),
              onClick: () => void navigate({ to: '/invoices/$invoiceId', params: { invoiceId } }),
            }
          : undefined,
      })
      if (holdsPayments) setCancelTarget(null)
    }
  }

  const handleBulkIssue = async () => {
    try {
      const result = await bulkIssueMutation.mutateAsync({ invoiceIds: selectedDraftIds })
      const issued = result.issued ?? selectedDraftIds.length
      const skipped = result.failed ?? 0
      toast.success(
        skipped > 0
          ? t('invoices.bulkIssueSuccessWithSkipped', { count: issued, skipped })
          : t('invoices.bulkIssueSuccess', { count: issued }),
      )
      setRowSelection({})
      setShowBulkIssueConfirm(false)
    } catch {
      toast.error(t('invoices.bulkIssueFailed'))
      setShowBulkIssueConfirm(false)
    }
  }

  // -- Column definitions --
  const columns = useMemo<ColumnDef<Invoice, unknown>[]>(
    () => [
      createSelectColumn<Invoice>(),
      {
        accessorKey: 'invoiceNumber',
        header: t('invoices.invoiceNumber'),
        cell: ({ row }) => (
          <span className="font-medium text-[rgb(var(--text-primary))]">
            <EntityIdDisplay entity="invoice" data={row.original} variant="inline" />
          </span>
        ),
        enableSorting: true,
      },
      {
        accessorKey: 'studentName',
        header: t('receipt.studentName'),
        cell: ({ row }) => {
          const invoice = row.original
          return invoice.studentName ? (
            <span className="text-[rgb(var(--text-secondary))]">{invoice.studentName}</span>
          ) : (
            <span className="text-[rgb(var(--text-tertiary))] text-xs">
              <UuidBadge value={invoice.studentId ?? ''} />
            </span>
          )
        },
        enableSorting: true,
      },
      {
        accessorKey: 'grandTotal',
        header: t('lineItems.amount'),
        cell: ({ row }) => (
          <span className="font-medium text-[rgb(var(--text-primary))]">
            {format(row.original.grandTotal, { decimals: 0 })}
          </span>
        ),
        meta: { align: 'right' as const },
        enableSorting: true,
      },
      {
        accessorKey: 'dueDate',
        header: t('invoices.dueDate'),
        cell: ({ row }) => {
          const invoice = row.original
          const overdueDays = invoice.status === 'overdue' ? getOverdueDays(invoice.dueDate, utcDayStart(schoolToday)) : 0
          return (
            <div className="flex items-center gap-1.5 text-[rgb(var(--text-secondary))]">
              <span>{invoice.dueDate ? formatDateDual(invoice.dueDate, settings) : '-'}</span>
              {invoice.status === 'overdue' && overdueDays > 0 && (
                <span className="inline-flex items-center gap-0.5 text-xs text-[rgb(var(--state-danger-fg))] dark:text-[rgb(var(--state-danger-fg))]">
                  <Clock className="w-3 h-3" />
                  {t('invoices.overdueByDays', { count: overdueDays })}
                </span>
              )}
            </div>
          )
        },
        enableSorting: true,
      },
      {
        accessorKey: 'status',
        header: t('invoices.status'),
        cell: ({ row }) => <FinanceStatusChip status={row.original.status} />,
        meta: { align: 'center' as const },
        enableSorting: true,
      },
      createActionsColumn<Invoice>({
        // Bumped from 120 → 150 to fit the new Download button (M1.6)
        // alongside View / Issue / Cancel without wrapping.
        size: 150,
        cell: ({ row }) => {
          const invoice = row.original
          return (
            <div className="flex items-center justify-end gap-1">
              <button
                onClick={() => navigate({ to: '/invoices/$invoiceId', params: { invoiceId: invoice.id } })}
                className="p-1.5 rounded-md hover:bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]"
                title={t('actions.viewInvoice')}
                aria-label={t('actions.viewInvoice')}
              >
                <Eye className="w-4 h-4" />
              </button>
              {/*
                M1.6 — Download PDF per-row action. Always rendered
                (draft invoices download fine — operators sometimes
                send drafts as quotes). Schools without an active
                schoolId hit the same disabled state as the rest of
                the table because `useInvoices` wouldn't have data
                either, so the cell never renders without one.
              */}
              {schoolId && (
                <InvoiceDownloadIconButton
                  schoolId={schoolId}
                  invoiceId={invoice.id}
                  invoiceNumber={invoice.invoiceNumber}
                />
              )}
              {invoice.status === 'draft' && (
                <>
                  <button
                    onClick={() => handleIssue(invoice.id)}
                    disabled={issueMutation.isPending}
                    className="p-1.5 rounded-md hover:bg-[rgb(var(--state-success-bg)/0.18)] text-[rgb(var(--state-success-fg))] dark:hover:bg-[rgb(var(--state-success-bg)/0.18)] "
                    title={t('invoices.issue')}
                    aria-label={t('invoices.issue')}
                  >
                    <Check className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => openCancelDialog(invoice)}
                    disabled={cancelMutation.isPending}
                    className="p-1.5 rounded-md hover:bg-[rgb(var(--state-danger-bg)/0.18)] text-[rgb(var(--state-danger-fg))] dark:hover:bg-[rgb(var(--state-danger-bg)/0.18)] dark:text-[rgb(var(--state-danger-fg))]"
                    title={t('actions.cancel')}
                    aria-label={t('actions.cancel')}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </>
              )}
              {(invoice.status === 'issued' || invoice.status === 'overdue') && (
                <button
                  onClick={() => openCancelDialog(invoice)}
                  disabled={cancelMutation.isPending}
                  className="p-1.5 rounded-md hover:bg-[rgb(var(--state-danger-bg)/0.18)] text-[rgb(var(--state-danger-fg))] dark:hover:bg-[rgb(var(--state-danger-bg)/0.18)] dark:text-[rgb(var(--state-danger-fg))]"
                  title={t('actions.cancel')}
                  aria-label={t('actions.cancel')}
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          )
        },
      }),
    ],
    [navigate, issueMutation.isPending, cancelMutation.isPending, t, format, settings, schoolId, schoolToday]
  )

  // ── ⑧ Attention Corner signals — page-scoped, from the dashboard summary
  // already fetched (auto-resolve as invoices are issued/collected). Fixes
  // deep-link into this page's own status presets.
  const { acked, ack, unack } = useSignalAcks()
  const signals: Signal[] = useMemo(() => {
    const list: Signal[] = []
    if (kpi.overdueCount > 0) {
      list.push({
        id: 'invoices.overdue',
        severity: 'critical',
        domain: t('headerZone.domains.finance'),
        icon: <Clock className="h-4 w-4" aria-hidden="true" />,
        title: t('invoices.signals.overdueTitle', {
          amount: money(kpi.overdue),
          count: kpi.overdueCount,
        }),
        description: t('invoices.signals.overdueSub'),
        fix: { label: t('invoices.signals.viewOverdue'), onAction: () => setStatusFilter('overdue') },
      })
    }
    if (kpi.draftCount > 0) {
      list.push({
        id: 'invoices.drafts-ready',
        severity: 'info',
        domain: t('headerZone.domains.finance'),
        icon: <FileText className="h-4 w-4" aria-hidden="true" />,
        title: t('invoices.signals.draftsTitle', { count: kpi.draftCount }),
        description: t('invoices.signals.draftsSub'),
        fix: { label: t('invoices.signals.viewDrafts'), onAction: () => setStatusFilter('draft') },
      })
    }
    return list
  }, [kpi, t, formatCompact, settingsReady])

  // ── ⑨ Selection Context Bar — state-aware money matrix (retires the pill).
  // Issue applies only to selected DRAFTS; Send reminder only to Overdue /
  // Issued / Partially Paid; Download PDFs to everything. Confirm
  // handlers receive the applicable ids and feed the existing drawers/confirm.
  const selectedInvoices = useMemo(() => {
    const ids = new Set(Object.keys(rowSelection).filter((id) => rowSelection[id]))
    return invoices.filter((i) => ids.has(i.id))
  }, [rowSelection, invoices])

  const selectionActions = useMemo<SelectionAction[]>(() => {
    const byId = new Map(selectedInvoices.map((i) => [i.id, i]))
    const rowsFor = (ids: string[]) => ids.map((id) => byId.get(id)).filter((i): i is Invoice => !!i)
    const draftIds = selectedInvoices.filter((i) => i.status === 'draft').map((i) => i.id)
    const remindableIds = selectedInvoices
      .filter((i) => REMINDABLE_STATUSES.includes(i.status))
      .map((i) => i.id)
    return [
      {
        id: 'issue',
        label: t('invoices.issue'),
        icon: <Send className="h-3.5 w-3.5" />,
        applicableIds: draftIds,
        disabledReason: t('invoices.selection.noDrafts'),
        onAction: () => setShowBulkIssueConfirm(true),
      },
      {
        id: 'send-reminder',
        label: t('invoices.sendReminder'),
        icon: <Clock className="h-3.5 w-3.5" />,
        applicableIds: remindableIds,
        disabledReason: t('invoices.selection.noneRemindable'),
        // D2 backend not built — see notifyComingSoon. Restore the
        // `setBulkReminderTarget(<selected rows>)` call when it ships.
        onAction: () =>
          notifyComingSoon(
            t('asyncJobs.comingSoon.title'),
            t('asyncJobs.comingSoon.body', {
              feature: t('invoices.sendReminder'),
            }),
          ),
      },
      {
        id: 'pdf-export',
        label: t('pdf.many', { count: selectedInvoices.length }),
        icon: <FileMark />,
        applicableIds: selectedInvoices.map((i) => i.id),
        onAction: (ids) => setBulkPdfExportTarget(rowsFor(Array.from(new Set(ids)))),
      },
    ]
  }, [selectedInvoices, t])

  if (!schoolId) {
    return (
      <div className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">
        {t('invoices.selectSchool')}
      </div>
    )
  }

  const STATUS_FILTER_OPTIONS = [
    { label: t('feeStructure.filters.all'), value: '' },
    { label: t('status.draft'), value: 'draft' },
    { label: t('status.issued'), value: 'issued' },
    { label: t('status.partially_paid'), value: 'partially_paid' },
    { label: t('status.paid'), value: 'paid' },
    { label: t('status.overdue'), value: 'overdue' },
    { label: t('status.cancelled'), value: 'cancelled' },
  ]

  // FB-5.5 — billing-source facet options. An invoice HEADER is either
  // agreement or standard — never 'mixed' (that classification only exists
  // per-student in the bulk preview). The list endpoint 400s on 'mixed'.
  const BILLING_SOURCE_FILTER_OPTIONS = [
    { label: t('invoices.billingSourceFilter.all'), value: '' },
    { label: t('invoices.billingSourceFilter.standard'), value: 'standard' },
    { label: t('invoices.billingSourceFilter.agreement'), value: 'agreement' },
  ]


  // ── StatBand metrics (calm; attention only via state) ────────────────────
  const metrics: StatMetric[] = [
    {
      label: t('overview.kpi.totalInvoiced'),
      value: money(kpi.totalInvoiced),
      iconSignature: 'finance',
      state: 'normal',
      primary: true,
      sub: t('invoices.loadedInvoices', { count: `${totalLoaded}${countSuffix}` }),
    },
    {
      label: t('overview.kpi.collected'),
      value: money(kpi.totalCollected),
      iconSignature: 'finance',
      state: 'normal',
      sub: t('invoices.paidCount', { count: kpi.paidCount }),
    },
    {
      label: t('overview.kpi.invoicedOutstanding'),
      value: money(kpi.outstanding),
      iconSignature: 'finance_receipt',
      state: 'normal',
      sub: t('invoices.loadedCount', { count: `${totalLoaded}${countSuffix}` }),
    },
    kpi.overdueCount > 0
      ? {
          label: t('overview.kpi.overdue'),
          value: money(kpi.overdue),
          iconSignature: 'atrisk',
          state: 'critical',
          pill: {
            tone: 'critical',
            text: t('overview.insight.invoiceOverdue', { count: kpi.overdueCount }),
          },
        }
      : {
          label: t('overview.kpi.overdue'),
          value: money(kpi.overdue),
          iconSignature: 'atrisk',
          state: 'normal',
        },
  ]



  const singleInvoice = selectedInvoices.length === 1 ? selectedInvoices[0] : null
  const selectionBar = (
    <SelectionContextBar
      selectedCount={selectedInvoices.length}
      totalCount={invoices.length}
      onClear={() => setRowSelection({})}
      onSelectAll={() =>
        setRowSelection(Object.fromEntries(invoices.map((i) => [i.id, true])))
      }
      actions={selectionActions}
      aria-label={t('headerZone.selection.aria')}
      labels={{
        selected: (count) => t('headerZone.selection.selected', { count }),
        selectAll: (total) => t('headerZone.selection.selectAll', { count: total }),
        clear: t('headerZone.selection.clear'),
      }}
      peek={
        singleInvoice ? (
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-[rgb(var(--text-primary))]">
              {singleInvoice.invoiceNumber}
            </div>
            <div className="truncate text-2xs text-[rgb(var(--text-tertiary))]">
              {STATUS_FILTER_OPTIONS.find((o) => o.value === singleInvoice.status)?.label ?? singleInvoice.status}
            </div>
          </div>
        ) : undefined
      }
    />
  )

  return (
    <div className="p-6 space-y-5">
      {/* Screen-reader page heading (breadcrumb names the page visually) */}
      <h1 className="sr-only">{t('invoices.title')}</h1>

      {/* ---- ⑧ Header zone — attention pill left, actions right ---- */}
      <AttentionCorner
        signals={signals}
        acked={acked}
        onAck={ack}
        onUnack={unack}
        labels={{
          needAttention: t('headerZone.needAttention'),
          allClear: t('headerZone.allClear'),
          region: t('headerZone.region'),
          minimize: t('headerZone.minimize'),
          acknowledge: t('headerZone.acknowledge'),
          acknowledged: t('headerZone.acknowledged'),
          acknowledgedHint: t('headerZone.acknowledgedHint'),
          dismiss: t('headerZone.dismiss'),
          emptyTitle: t('headerZone.emptyTitle'),
        }}
      >
        {/* One space-y child: the shade's gap lives inside its animated height */}
        <div>
          <PageHeader
            mode="pagebar"
            attention={<AttentionCornerPill />}
            actions={[
              {
                label: t('generateInvoices.title'),
                icon: <Plus className="h-3.5 w-3.5" />,
                primary: true,
                onClick: () => navigate({ to: '/invoices/generate' }),
              },
            ]}
          />
          <AttentionCornerShade className="pt-5" />
        </div>
      </AttentionCorner>

      {/* ---- StatBand — KPI summary (Overdue → critical pill) ---- */}
      {dashboard?.truncated && (
        <InlineAlert variant="warning" data-testid="invoices-kpi-partial">
          {t('overview.partialFigures')}
        </InlineAlert>
      )}
      <StatBand metrics={metrics} ariaLabel={t('invoices.kpi.region')} />

      {/* List-query error — surfaced inline so an invalid filter / 5xx isn't
          swallowed as a spurious empty state. */}
      {listError && (
        <div className="flex items-start gap-3 rounded-lg border border-[rgb(var(--state-danger-border))] bg-[rgb(var(--state-danger-bg)/0.14)] px-4 py-3">
          <AlertTriangle className="w-5 h-5 flex-shrink-0 text-[rgb(var(--state-danger-fg))]" />
          <p className="text-sm text-[rgb(var(--state-danger-fg))]">
            {t('invoices.listError')}
          </p>
        </div>
      )}

      {/* DataTable */}
      {Object.keys(rowSelection).some((id) => rowSelection[id]) && hasMore && (
        <p className="text-xs text-[rgb(var(--text-tertiary))]">
          {t('invoices.loadedSelectionOnly', {
            count: `${totalLoaded}${countSuffix}`,
          })}
        </p>
      )}

      <TanstackDataTable<Invoice>
        labels={serverTableLabels}
        className="min-h-96"
        columns={columns}
        data={invoices}
        getRowId={(row) => row.id}
        isLoading={isLoading}
        isFetching={isFetching}
        // Status presets + Grade facet drive the server's GSI-backed pagination
        // (`useInvoicesInfinite`) via the unified toolbar's `presets`/`primaryFilter`
        // slots — NOT the client-side `facets` prop, which would double-filter and
        // break the infinite-load contract. Search goes to the server as `search`.
        tableId="finance.invoices"
        enableRowSelection={true}
        enableColumnVisibility
        rowSelection={rowSelection}
        onRowSelectionChange={setRowSelection}
        pagination={{ pageSize: 20 }}
        pageSizes={[10, 20, 50]}
        serverPagination={serverPagination}
        searchPlaceholder={t('invoices.searchPlaceholder')}
        {...search.tableProps}
        presets={STATUS_FILTER_OPTIONS}
        activePreset={statusFilter}
        onPresetChange={(v) => setStatusFilter(v as InvoiceStatusFilter)}
        primaryFilter={
          <div className="flex items-center gap-2">
            <Select
              size="sm"
              className="w-40"
              value={gradeFilter}
              onChange={(v) => setGradeFilter(v ?? '')}
              options={gradeOptions}
              buttonClassName="border-[rgb(var(--border-primary)/0.35)]"
            />
            <Select
              size="sm"
              className="w-40"
              value={billingSourceFilter}
              onChange={(v) => setBillingSourceFilter(v ?? '')}
              options={BILLING_SOURCE_FILTER_OPTIONS}
              buttonClassName="border-[rgb(var(--border-primary)/0.35)]"
            />
            {agreementChainId && (
              <span className="inline-flex items-center gap-1 rounded-md border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-tertiary))] py-1 pl-2.5 pr-1 text-xs font-medium text-[rgb(var(--text-primary))]">
                {agreementTitle ? (
                  <span className="max-w-56 truncate" title={agreementTitle}>
                    {t('invoices.agreementFilter.chip', { agreement: agreementTitle })}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    {t('invoices.agreementFilter.unnamed')}
                    <UuidBadge value={agreementChainId} />
                  </span>
                )}
                <button
                  type="button"
                  onClick={clearAgreementFilter}
                  aria-label={t('invoices.agreementFilter.remove')}
                  className="rounded p-0.5 text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-secondary))] hover:text-[rgb(var(--text-primary))]"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </span>
            )}
          </div>
        }
        selectionBar={selectionBar}
        exportOptions={{ filename: 'invoices', formats: ['csv'] }}
        emptyState={{
          icon: <FileText className="w-10 h-10 text-[rgb(var(--text-tertiary))] opacity-40" />,
          title: t('invoices.noInvoices'),
          description: t('invoices.generateFirstInvoice'),
          action: {
            label: t('generateInvoices.title'),
            onClick: () => navigate({ to: '/invoices/generate' }),
          },
        }}
        maxHeight="calc(100vh - 24rem)"
      />

      {/* Bulk Send Reminder Drawer (#236 — D2) */}
      <BulkSendInvoiceReminderDrawer
        open={!!bulkReminderTarget}
        invoices={bulkReminderTarget ?? []}
        schoolId={schoolId}
        onClose={() => setBulkReminderTarget(null)}
        onComplete={() => setRowSelection({})}
      />

      {/* Sprint F.5 — Bulk PDF Export Drawer (right-side sibling of
          BulkSendInvoiceReminderDrawer + BulkSendReceiptsDrawer et al).
          Mounted unconditionally: the drawer keeps polling a backgrounded
          export after close and toasts on completion — unmounting here
          would kill the poll and break the runs-in-background promise. */}
      <BulkPdfExportDrawer
        open={!!bulkPdfExportTarget}
        onClose={() => setBulkPdfExportTarget(null)}
        onComplete={() => setRowSelection({})}
        schoolId={schoolId ?? ''}
        invoices={bulkPdfExportTarget ?? []}
      />

      {/* Bulk Issue Confirmation Modal */}
      <AnimatePresence>
        {showBulkIssueConfirm && (
          <BulkIssueConfirmModal
            count={selectedDraftIds.length}
            isPending={bulkIssueMutation.isPending}
            onConfirm={handleBulkIssue}
            onCancel={() => setShowBulkIssueConfirm(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {coversDraft && schoolId && (
          <AgreementCoversDraftDialog
            schoolId={schoolId}
            agreementId={coversDraft.agreementId}
            onIssueAnyway={(reason) => handleIssue(coversDraft.invoiceId, reason)}
            isIssuing={issueMutation.isPending}
            onClose={() => setCoversDraft(null)}
          />
        )}
      </AnimatePresence>

      {/* Cancel Invoice Dialog */}
      <AnimatePresence>
        {cancelTarget && (
          <CancelInvoiceDialog
            invoiceNumber={cancelTarget.invoiceNumber}
            invoiceId={cancelTarget.id}
            amountPaid={cancelTarget.amountPaid}
            format={format}
            isPending={cancelMutation.isPending}
            approverOnly={cancelTarget.status === 'overdue' && !approver}
            onConfirm={handleConfirmCancel}
            onClose={() => setCancelTarget(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}


// ============================================================================
// BULK ISSUE CONFIRMATION MODAL
// ============================================================================

function BulkIssueConfirmModal({
  count,
  isPending,
  onConfirm,
  onCancel,
}: {
  count: number
  isPending: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const { t } = useTranslation('payments')
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isPending) onCancel()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [isPending, onCancel])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgb(var(--background-overlay)/0.40)]">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-[rgb(var(--background-primary))] rounded-xl shadow-xl w-full max-w-sm p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bulk-issue-title"
      >
        <div className="flex items-start gap-3 mb-4">
          <div className="p-2 rounded-full bg-[rgb(var(--state-info-bg)/0.18)] ">
            <Send className="w-5 h-5 text-[rgb(var(--state-info-fg))] dark:text-[rgb(var(--state-info-fg))]" />
          </div>
          <div>
            <h3 id="bulk-issue-title" className="text-base font-semibold text-[rgb(var(--text-primary))]">
              {t('invoices.bulkIssueTitle', { count })}
            </h3>
            <p className="text-sm text-[rgb(var(--text-secondary))] mt-1">
              {t('invoices.bulkIssueDescription')}
            </p>
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onCancel} disabled={isPending}>
            {t('actions.cancel')}
          </Button>
          <Button onClick={onConfirm} disabled={isPending}>
            {isPending ? (
              <Loader2 className="w-4 h-4 animate-spin mr-1.5" />
            ) : (
              <Check className="w-4 h-4 mr-1.5" />
            )}
            {t('invoices.issueCountInvoices', { count })}
          </Button>
        </div>
      </motion.div>
    </div>
  )
}
