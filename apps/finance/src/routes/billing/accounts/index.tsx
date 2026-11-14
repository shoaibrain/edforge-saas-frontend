/**
 * Admin Student Accounts Page
 *
 * Student billing accounts with balances. An expanded row shows what is
 * overdue and the next things to collect; everything else is on the
 * account's own page (`/accounts/$studentId`), which every row links to.
 * Route: /finance/accounts
 */

import { useState, useMemo } from 'react'
import { ArrowUpRight, Users, Mail, Pencil } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import {
  TanstackDataTable,
  createExpandColumn,
  createSelectColumn,
  IdentityCell,
  SelectionContextBar,
  type SelectionAction,
  type ColumnDef,
  StatBand,
  type StatMetric,
} from '@edforge/ui'
import { UuidBadge } from '@edforge/archetype'
import { useAppStore } from '../../../stores/app.store'
import {
  useStudentAccounts,
  useStudentAccountSummary,
  buildServerPaginationProps,
} from '@edforge/finance-services'
import type { StudentAccount } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { formatDate } from '../../../utils/format-date'
import { notifyComingSoon } from '../../../components/shared'
import { AccountOwedPanel } from '../../../components/billing/student-account'
import { BulkSendStatementsDrawer } from '../../../components/billing/BulkSendStatementsDrawer'
import { BulkAdjustBalanceDrawer } from '../../../components/billing/BulkAdjustBalanceDrawer'
import type { RowSelectionState } from '@tanstack/react-table'

type Translate = (key: string, options?: Record<string, unknown>) => string

// ============================================================================
// AVATAR HELPER
// ============================================================================

function getAvatarUrl(seed: string): string {
  return `https://api.dicebear.com/9.x/adventurer/svg?seed=${encodeURIComponent(seed)}&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf`
}

// ============================================================================
// COLUMN DEFINITIONS
// ============================================================================

// Bucket a numeric balance into the facet keys we expose in the dropdown.
function balanceBucket(balance: number): 'zero' | 'low' | 'mid' | 'high' {
  if (balance <= 0) return 'zero'
  if (balance < 500) return 'low'
  if (balance < 2000) return 'mid'
  return 'high'
}

const BALANCE_OPTIONS: Array<{ value: string; label?: string; labelKey?: string }> = [
  { value: 'zero', labelKey: 'studentAccount.balanceBuckets.noBalance' },
  { value: 'low', label: '< 500' },
  { value: 'mid', label: '500-2,000' },
  { value: 'high', label: '2,000+' },
]

function buildColumns(
  format: (amount: number) => string,
  settings: ReturnType<typeof useFinanceSettings>,
  t: Translate,
): ColumnDef<StudentAccount, unknown>[] {
  return [
  // The table's default minimum column width (80px) would widen these, and
  // the open-account column, past their own sizes; the row then overflows
  // the list at laptop widths.
  { ...createSelectColumn<StudentAccount>(), minSize: 48 },
  { ...createExpandColumn<StudentAccount>(), minSize: 40 },
  {
    accessorKey: 'studentName',
    header: t('studentAccount.columns.studentName'),
    size: 280,
    cell: ({ row }) => {
      const account = row.original
      return (
        <IdentityCell
          // `studentFullName` is the academics-resolved name (includes the
          // middle name); `studentName` is the account's own snapshot and
          // the only thing available when academics is unreachable.
          name={account.studentFullName ?? account.studentName ?? ''}
          avatarSrc={getAvatarUrl(account.studentId)}
          fallback={<UuidBadge value={account.studentId ?? ''} />}
        />
      )
    },
  },
  {
    accessorKey: 'gradeLevel',
    header: t('studentAccount.columns.grade'),
    size: 90,
    enableSorting: false,
    cell: ({ row }) => {
      // School's local grade code verbatim (PG / UKG / 9), matching the
      // Academics roster chip. Sparse by design — an em-dash when academics
      // enrichment is unavailable, rather than implying "no grade".
      const grade = row.original.gradeLevel
      if (!grade) {
        return <span className="text-xs text-[rgb(var(--text-tertiary))]">—</span>
      }
      return (
        <span className="inline-grid h-6 min-w-8 place-items-center rounded-[7px] bg-[rgb(var(--accent-academics)/0.12)] px-2 text-xs font-semibold tabular-nums text-[rgb(var(--accent-academics-text))]">
          {grade}
        </span>
      )
    },
  },
  {
    accessorKey: 'balance',
    header: t('studentAccount.columns.balance'),
    meta: { align: 'right' as const },
    cell: ({ row }) => {
      const account = row.original
      return (
        <span className={account.balance > 0 ? 'text-[rgb(var(--state-danger-fg))] dark:text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--state-success-fg))] '}>
          {format(account.balance)}
        </span>
      )
    },
  },
  // Hidden column that the Balance facet filters against — derives a stable
  // bucket key from the numeric balance so the dropdown options stay finite.
  {
    id: 'balanceBucket',
    accessorFn: (row) => balanceBucket(row.balance),
    header: t('studentAccount.columns.balanceBucket'),
    enableHiding: true,
    enableSorting: false,
    filterFn: 'arrIncludesSome',
    cell: () => null,
    meta: {
      hideable: true,
    },
  },
  {
    accessorKey: 'totalPaid',
    header: t('studentAccount.totalPaid'),
    meta: { align: 'right' as const },
    cell: ({ row }) => (
      <span className="text-[rgb(var(--text-secondary))]">
        {format(row.original.totalPaid)}
      </span>
    ),
  },
  {
    accessorKey: 'lastPaymentDate',
    header: t('studentAccount.lastPayment'),
    cell: ({ row }) => (
      <span className="text-[rgb(var(--text-secondary))]">
        {row.original.lastPaymentDate ? formatDate(row.original.lastPaymentDate, settings) : t('studentAccount.never')}
      </span>
    ),
  },
  // `actions` is the id CSV export leaves out.
  {
    id: 'actions',
    header: () => <span className="sr-only">{t('studentAccount.row.openAccount')}</span>,
    size: 48,
    minSize: 48,
    enableSorting: false,
    enableHiding: false,
    cell: ({ row }) => {
      const account = row.original
      const name = account.studentFullName ?? account.studentName ?? ''
      return (
        <Link
          to="/accounts/$studentId"
          params={{ studentId: account.studentId }}
          search={{ studentName: name }}
          aria-label={t('studentAccount.row.openAccountFor', { name })}
          title={t('studentAccount.row.openAccount')}
          onClick={(e) => e.stopPropagation()}
          className="grid h-8 w-8 place-items-center rounded-lg text-[rgb(var(--text-tertiary))] transition-colors hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))]"
        >
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      )
    },
  },
]
}

// ============================================================================
// MAIN PAGE
// ============================================================================

export default function StudentAccountsPage() {
  const { t } = useTranslation('payments')
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const settings = useFinanceSettings()
  const { format, formatCompact } = useCurrency(settings)
  const columns = useMemo(() => buildColumns(format, settings, t), [format, settings, t])

  const {
    data: accounts,
    isLoading,
    hasMore,
    loadMore,
    isFetchingNextPage,
  } = useStudentAccounts(schoolId ?? '')

  // Issue #357 — the hook has always been cursor-paginated; the page just
  // never passed the controls on, so the table stopped at the first server
  // page and stated that page's size as the total.
  const { serverPagination, isFetching } = buildServerPaginationProps({
    hasMore,
    loadMore,
    isFetchingNextPage,
  })


  const accountList: StudentAccount[] = useMemo(() => accounts ?? [], [accounts])

  // School-wide totals come from the summary endpoint, NOT the loaded rows:
  // the list is cursor-paginated, so row-derived figures describe only the
  // pages fetched so far and climb as the operator pages ("50+" → "607").
  // The row-derived values stay as the fallback for the window before the
  // summary resolves, and if it fails outright — a partial number beats an
  // empty header, and `isPartial` marks it as such.
  const { data: summary } = useStudentAccountSummary(schoolId ?? '')

  const kpi = useMemo(() => {
    if (summary) {
      return {
        totalStudents: summary.totalAccounts,
        totalOutstanding: summary.totalOutstanding,
        fullyPaidCount: summary.accountsFullyPaid,
        overdueCount: summary.accountsWithBalance,
        isPartial: summary.truncated,
      }
    }
    return {
      totalStudents: accountList.length,
      totalOutstanding: accountList.reduce(
        (sum, a) => sum + (a.balance > 0 ? a.balance : 0),
        0,
      ),
      fullyPaidCount: accountList.filter((a) => a.balance <= 0 && a.totalPaid > 0)
        .length,
      overdueCount: accountList.filter((a) => a.balance > 0).length,
      isPartial: true,
    }
  }, [summary, accountList])

  // The tiles read school-wide totals, so the lower-bound marker must track
  // the SUMMARY's completeness, not the list's `hasMore`. Keying it off the
  // list would append "+" to an exact figure — "607+" — which is a worse lie
  // than the "50+" it replaced. `isPartial` is true only while the summary
  // is still loading (tiles fall back to loaded rows) or when the server
  // flagged its scan as truncated.
  const countSuffix = kpi.isPartial ? '+' : ''

  // Both bulk actions drive real drawers backed by the D1–D4 finance
  // async-job framework (PR #339): D3 send-statement (#231) and D4
  // adjust-balance (#232).
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
  const [bulkStatementsTarget, setBulkStatementsTarget] = useState<StudentAccount[] | null>(null)
  const [bulkAdjustTarget, setBulkAdjustTarget] = useState<StudentAccount[] | null>(null)

  // ── ⑨ Selection Context Bar — retires the legacy floating pill. Accounts
  // have no disqualifying state today, so both actions apply to the full
  // selection; handlers still receive `applicableIds` and map them back to
  // rows for the existing D3/D4 drawers.
  const selectedAccounts = useMemo(() => {
    const ids = new Set(Object.keys(rowSelection).filter((id) => rowSelection[id]))
    return accountList.filter((a) => ids.has(a.id))
  }, [rowSelection, accountList])

  const selectionActions = useMemo<SelectionAction[]>(() => {
    // No `rowsFor` helper while both actions are gated behind
    // notifyComingSoon — restore it with the drawer wiring (D3/D4).
    const allIds = selectedAccounts.map((a) => a.id)
    return [
      {
        id: 'send-statement',
        label: t('studentAccount.actions.sendStatement'),
        icon: <Mail className="h-3.5 w-3.5" />,
        applicableIds: allIds,
        // D3 backend not built — see notifyComingSoon. Restore the
        // `setBulkStatementsTarget(<selected rows>)` call when it ships.
        onAction: () =>
          notifyComingSoon(
            t('asyncJobs.comingSoon.title'),
            t('asyncJobs.comingSoon.body', {
              feature: t('studentAccount.actions.sendStatement'),
            }),
          ),
      },
      {
        id: 'adjust-balance',
        label: t('studentAccount.actions.adjustBalance'),
        icon: <Pencil className="h-3.5 w-3.5" />,
        applicableIds: allIds,
        // D4 backend not built — see notifyComingSoon. Restore the
        // `setBulkAdjustTarget(<selected rows>)` call when it ships.
        onAction: () =>
          notifyComingSoon(
            t('asyncJobs.comingSoon.title'),
            t('asyncJobs.comingSoon.body', {
              feature: t('studentAccount.actions.adjustBalance'),
            }),
          ),
      },
    ]
  }, [selectedAccounts, t])

  if (!schoolId) {
    return (
      <div className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">
        {t('studentAccount.selectSchool')}
      </div>
    )
  }


  // ── StatBand metrics (calm; the numbers carry the signal) ────────────────
  const metrics: StatMetric[] = [
    {
      label: t('studentAccount.summary.totalStudents'),
      value: `${kpi.totalStudents}${countSuffix}`,
      iconSignature: 'students',
      state: 'normal',
      primary: true,
      sub: t('studentAccount.summary.accounts', { count: kpi.totalStudents }),
    },
    {
      label: t('studentAccount.summary.accountBalances'),
      value: `${formatCompact(kpi.totalOutstanding)}${countSuffix}`,
      iconSignature: 'finance_receipt',
      state: 'normal',
      sub: t('studentAccount.summary.withBalanceCount', { count: kpi.overdueCount }),
    },
    {
      label: t('studentAccount.summary.fullyPaid'),
      value: `${kpi.fullyPaidCount}${countSuffix}`,
      iconSignature: 'finance',
      state: 'normal',
      sub: t('studentAccount.summary.noBalance'),
    },
    {
      label: t('studentAccount.summary.withBalance'),
      value: `${kpi.overdueCount}${countSuffix}`,
      iconSignature: 'atrisk',
      state: 'normal',
      sub: t('studentAccount.summary.withBalanceCount', { count: kpi.overdueCount }),
    },
  ]

  const singleAccount = selectedAccounts.length === 1 ? selectedAccounts[0] : null
  const selectionBar = (
    <SelectionContextBar
      selectedCount={selectedAccounts.length}
      totalCount={accountList.length}
      onClear={() => setRowSelection({})}
      onSelectAll={() =>
        setRowSelection(Object.fromEntries(accountList.map((a) => [a.id, true])))
      }
      actions={selectionActions}
      aria-label={t('headerZone.selection.aria')}
      labels={{
        selected: (count) => t('headerZone.selection.selected', { count }),
        selectAll: (total) => t('headerZone.selection.selectAll', { count: total }),
        clear: t('headerZone.selection.clear'),
      }}
      peek={
        singleAccount ? (
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-[rgb(var(--text-primary))]">
              {singleAccount.studentName ?? singleAccount.studentId}
            </div>
            <div
              className={`truncate text-2xs ${
                singleAccount.balance > 0
                  ? 'text-[rgb(var(--state-danger-fg))]'
                  : 'text-[rgb(var(--state-success-fg))]'
              }`}
            >
              {format(singleAccount.balance)}
            </div>
          </div>
        ) : undefined
      }
    />
  )

  return (
    <div className="p-6 space-y-5">
      {/* Screen-reader page heading (breadcrumb names the page visually) */}
      <h1 className="sr-only">{t('studentAccount.pageTitle')}</h1>

      {/* ---- StatBand — KPI summary ---- */}
      <StatBand metrics={metrics} ariaLabel={t('studentAccount.kpi.region')} />

      {/* Data Table */}
      <TanstackDataTable<StudentAccount>
        columns={columns}
        data={accountList}
        getRowId={(row) => row.id}
        isLoading={isLoading}
        isFetching={isFetching}
        serverPagination={serverPagination}
        tableId="finance.accounts"
        searchPlaceholder={t('studentAccount.searchPlaceholder')}
        enableSorting={true}
        enableRowSelection
        rowSelection={rowSelection}
        onRowSelectionChange={setRowSelection}
        enableExpanding={true}
        enableColumnVisibility
        pagination={{ pageSize: 20 }}
        pageSizes={[10, 20, 50]}
        defaultSort={[{ id: 'balance', desc: true }]}
        facets={[
          {
            columnId: 'balanceBucket',
            title: t('studentAccount.columns.balance'),
            options: BALANCE_OPTIONS.map((option) => ({
              value: option.value,
              label: option.labelKey ? t(option.labelKey) : option.label ?? option.value,
            })),
          },
        ]}
        initialColumnVisibility={{ balanceBucket: false }}
        selectionBar={selectionBar}
        exportOptions={{ filename: 'student-accounts', formats: ['csv'] }}
        renderSubComponent={({ row }) => (
          <AccountOwedPanel account={row.original} schoolId={schoolId} />
        )}
        emptyState={{
          icon: <Users className="w-10 h-10" />,
          title: t('studentAccount.empty.noAccounts'),
          description: t('studentAccount.empty.noAccountsDescription'),
        }}
        maxHeight="calc(100vh - 18rem)"
        className="min-h-96"
      />

      {/* Bulk Send Statements Drawer (#231 — D3) */}
      <BulkSendStatementsDrawer
        open={!!bulkStatementsTarget}
        accounts={bulkStatementsTarget ?? []}
        schoolId={schoolId ?? ''}
        onClose={() => setBulkStatementsTarget(null)}
        onComplete={() => setRowSelection({})}
      />

      {/* Bulk Adjust Balance Drawer (#232 — D4) */}
      <BulkAdjustBalanceDrawer
        open={!!bulkAdjustTarget}
        accounts={bulkAdjustTarget ?? []}
        schoolId={schoolId ?? ''}
        onClose={() => setBulkAdjustTarget(null)}
        onComplete={() => setRowSelection({})}
      />
    </div>
  )
}
