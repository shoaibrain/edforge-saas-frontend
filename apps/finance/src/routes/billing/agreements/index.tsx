/**
 * Agreements List Page (FB-2.8)
 *
 * Route: /finance/agreements (finance router basepath `/finance`).
 * Server-paginated list of family-billing agreements with a status preset
 * filter, mirroring the invoices index. Rows navigate to the detail page;
 * the header action opens the create wizard.
 *
 * Nav visibility is gated by billing:manage (shell sidebar, M0 ABAC); the
 * backend 403 surfaces as an empty/error list here — this page does not
 * in-page-gate, matching the invoices convention.
 */

import { useMemo, useState } from 'react'
import {
  Avatar,
  TanstackDataTable,
  PageHeader,
  StatBand,
  cn,
  type StatMetric,
  type ColumnDef,
  useServerSearch,
} from '@edforge/ui'
import { avatarUrl } from '@edforge/ui/avatar'
import { Plus, FileSignature } from 'lucide-react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import type { AgreementListItem, AgreementStatus } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import {
  useAgreements,
  buildServerPaginationProps,
} from '@edforge/finance-services'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { formatDate } from '../../../utils/format-date'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { feeTypeLabel } from '../../../components/shared/fee-types'
import { agreedTotal, termStanding } from '../../../components/billing/agreement-detail/agreement-figures'
import { FinanceStatusChip } from '../../../components/shared'
import { useServerTableLabels } from '../../../lib/server-table-labels'

type AgreementStatusFilter = '' | AgreementStatus

const isEnded = (a: AgreementListItem) => a.status === 'cancelled' || a.status === 'expired' || a.status === 'superseded'

export default function AgreementsListPage() {
  const { t } = useTranslation('payments')
  const navigate = useNavigate()
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const settings = useFinanceSettings()
  const { format } = useCurrency(settings)
  const today = useSchoolToday()

  const [statusFilter, setStatusFilter] = useState<AgreementStatusFilter>('')

  const search = useServerSearch('finance.agreements')
  const filters = useMemo(
    () => ({
      ...(statusFilter && { status: statusFilter }),
      ...(search.search && { search: search.search }),
    }),
    [statusFilter, search.search],
  )

  const {
    items: agreements,
    isLoading,
    hasMore,
    error: listError,
    partial,
    loadMore,
    isFetchingNextPage,
    summary,
  } = useAgreements(schoolId ?? '', filters)
  const rows = agreements as AgreementListItem[]

  const serverTableLabels = useServerTableLabels()
  const { serverPagination, isFetching } = buildServerPaginationProps({
    hasMore,
    loadMore,
    isFetchingNextPage,
    error: listError,
    partial,
  })

  const countSuffix = hasMore ? '+' : ''

  // FIN-AG.14: the server summary counts every page and only agreements
  // active today; the fallback can only count what is loaded.
  const kpi = useMemo(() => {
    if (summary) return { ...summary, suffix: '' }
    const active = rows.filter((a) => a.status === 'active')
    const draftCount = rows.filter((a) => a.status === 'draft').length
    const studentsCovered = new Set(active.flatMap((a) => a.studentIds)).size
    return { activeCount: active.length, draftCount, studentsCovered, suffix: countSuffix }
  }, [rows, summary, countSuffix])

  // Money from the loaded rows: agreed on agreements in force today, still
  // owed on every agreement's invoices (a cancelled one's debt is still owed).
  const money = useMemo(() => {
    const inForce = rows.filter((a) => a.status === 'active' && termStanding(a.effectiveFrom, a.effectiveTo, today).state === 'running')
    const withFigures = rows.filter((a) => a.figures)
    return {
      agreed: inForce.reduce((sum, a) => sum + agreedTotal(a.terms), 0),
      owed: withFigures.reduce((sum, a) => sum + (a.figures?.outstanding ?? 0), 0),
      lateAgreements: withFigures.filter((a) => (a.figures?.lateInvoiceCount ?? 0) > 0).length,
      known: rows.length === 0 || rows.some((a) => a.studentNames),
    }
  }, [rows, today])

  const columns = useMemo<ColumnDef<AgreementListItem, unknown>[]>(
    () => [
      {
        accessorKey: 'title',
        header: t('agreement.list.agreement'),
        size: 260,
        cell: ({ row }) => {
          const a = row.original
          const fees = a.coveredFeeTypes.map((ft) => feeTypeLabel(t, ft)).join(', ')
          return (
            <div className="min-w-0">
              <div className={cn('truncate font-semibold', isEnded(a) ? 'text-[rgb(var(--text-secondary))]' : 'text-[rgb(var(--text-primary))]')}>
                {a.title}
              </div>
              <div className="truncate text-xs text-[rgb(var(--text-tertiary))]">
                {[a.payer?.name, t(`agreement.type.${a.agreementType}`), fees].filter(Boolean).join(' · ')}
              </div>
            </div>
          )
        },
        enableSorting: true,
      },
      {
        id: 'students',
        header: t('agreement.list.students'),
        size: 190,
        accessorFn: (row) => row.studentIds.length,
        cell: ({ row }) => {
          const names = (row.original.studentNames ?? []).filter((n) => n.name)
          if (names.length === 0) {
            return <span className="text-[rgb(var(--text-secondary))]">{t('agreement.list.studentCount', { count: row.original.studentIds.length })}</span>
          }
          const shown = names.slice(0, 3)
          const more = row.original.studentIds.length - shown.length
          return (
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex flex-none -space-x-2">
                {shown.map((n) => (
                  <Avatar key={n.studentId} name={n.name!} src={avatarUrl('student', n.studentId)} size="xs" className="ring-2 ring-[rgb(var(--background-primary))]" />
                ))}
              </span>
              <span className="truncate text-sm text-[rgb(var(--text-secondary))]">
                {shown.map((n) => n.name!.split(' ')[0]).join(', ')}
                {more > 0 && ` ${t('agreement.list.more', { count: more })}`}
              </span>
            </div>
          )
        },
        enableSorting: true,
      },
      {
        id: 'effective',
        header: t('agreement.list.term'),
        size: 180,
        accessorFn: (row) => row.effectiveFrom,
        cell: ({ row }) => {
          const a = row.original
          const term = termStanding(a.effectiveFrom, a.effectiveTo, today)
          const note = a.status === 'cancelled'
            ? t('agreement.list.termCancelled')
            : a.status === 'draft'
              ? t('agreement.list.termDraft')
              : term.state === 'running'
                ? t('agreement.page.daysLeft', { count: term.daysLeft })
                : term.state === 'upcoming'
                  ? t('agreement.page.startsIn', { count: term.startsIn })
                  : t('agreement.list.termEnded')
          return (
            <div className="whitespace-nowrap">
              <div className="text-sm text-[rgb(var(--text-primary))]">{formatDate(a.effectiveFrom, settings)} – {formatDate(a.effectiveTo, settings)}</div>
              <div className="text-xs text-[rgb(var(--text-tertiary))]">{note}</div>
            </div>
          )
        },
        enableSorting: true,
      },
      {
        id: 'agreed',
        header: t('agreement.page.figures.agreed'),
        size: 120,
        accessorFn: (row) => agreedTotal(row.terms),
        cell: ({ row }) => (
          <span className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">{format(agreedTotal(row.original.terms), { decimals: 0 })}</span>
        ),
        meta: { align: 'right' as const },
        enableSorting: true,
      },
      {
        id: 'collected',
        header: t('agreement.page.figures.collected'),
        size: 220,
        accessorFn: (row) => row.figures?.collected ?? -1,
        cell: ({ row }) => {
          const a = row.original
          const f = a.figures
          if (!f) {
            if (!a.studentNames) return <span className="text-xs text-[rgb(var(--text-tertiary))]">—</span>
            const never = a.status === 'draft' || a.status === 'cancelled'
            return <span className="whitespace-nowrap text-xs text-[rgb(var(--text-tertiary))]">{t(never ? 'agreement.list.neverBilled' : 'agreement.list.notBilledYet')}</span>
          }
          const paidPct = f.billed > 0 ? Math.min(100, (f.collected / f.billed) * 100) : 0
          const duePct = f.billed > 0 ? Math.min(100 - paidPct, (f.outstanding / f.billed) * 100) : 0
          return (
            <div className="w-full min-w-0">
              <div
                role="img"
                aria-label={t('agreement.page.students.progressLabel', { paid: format(f.collected), due: format(f.outstanding) })}
                className="flex h-1.5 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]"
              >
                <span className="block h-1.5 bg-[rgb(var(--state-success-fg))]" style={{ width: `${paidPct}%` }} />
                <span className="block h-1.5 bg-[rgb(var(--state-danger-fg))]" style={{ width: `${duePct}%` }} />
              </div>
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 whitespace-nowrap text-xs">
                <span className="tabular-nums text-[rgb(var(--text-secondary))]">
                  {format(f.collected, { decimals: 0 })} · {Math.round(paidPct)}%
                </span>
                {f.outstanding > 0 && (
                  <span
                    className={cn(
                      'inline-flex h-5 items-center whitespace-nowrap rounded-full px-2 font-medium',
                      f.lateInvoiceCount > 0
                        ? 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]'
                        : 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
                    )}
                  >
                    {t(f.lateInvoiceCount > 0 ? 'agreement.list.late' : 'agreement.list.owed', { amount: format(f.outstanding, { decimals: 0 }) })}
                  </span>
                )}
              </div>
            </div>
          )
        },
        enableSorting: true,
      },
      {
        id: 'status',
        accessorKey: 'status',
        header: t('invoices.status'),
        size: 110,
        cell: ({ row }) => <FinanceStatusChip status={row.original.status} />,
        meta: { align: 'center' as const },
        enableSorting: true,
      },
    ],
    [t, settings, today, format],
  )

  if (!schoolId) {
    return (
      <div className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">
        {t('agreement.selectSchool')}
      </div>
    )
  }

  const STATUS_PRESETS = [
    { label: t('agreement.presets.all'), value: '' },
    { label: t('agreement.presets.inForce'), value: 'active' },
    { label: t('agreement.presets.draft'), value: 'draft' },
    { label: t('agreement.presets.cancelled'), value: 'cancelled' },
    { label: t('agreement.presets.expired'), value: 'expired' },
  ]

  const metrics: StatMetric[] = [
    {
      label: t('agreement.stats.inForce'),
      value: `${kpi.activeCount}${kpi.suffix}`,
      iconSignature: 'overview',
      state: 'normal',
      primary: true,
      sub: t('agreement.stats.covering', { count: kpi.studentsCovered }),
    },
    {
      label: t('agreement.stats.agreedInForce'),
      value: `${format(money.agreed, { decimals: 0 })}${countSuffix}`,
      iconSignature: 'fees',
      state: 'normal',
      sub: t('agreement.stats.agreedSub'),
    },
    {
      label: t('agreement.stats.stillOwed'),
      value: money.known ? `${format(money.owed)}${countSuffix}` : '—',
      iconSignature: 'finance_receipt',
      state: money.owed > 0 ? 'critical' : 'normal',
      sub: money.known
        ? money.lateAgreements > 0
          ? t('agreement.stats.lateAgreements', { count: money.lateAgreements })
          : t('agreement.stats.nothingLate')
        : undefined,
    },
    {
      label: t('agreement.stats.draftsWaiting'),
      value: kpi.draftCount > 0 ? `${kpi.draftCount}${kpi.suffix}` : t('agreement.stats.none'),
      iconSignature: 'finance',
      state: kpi.draftCount > 0 ? 'warn' : 'muted',
      sub: t('agreement.stats.draftsSub'),
    },
  ]

  return (
    <div className="p-6 space-y-5">

      <PageHeader
        mode="pagebar"
        actions={[
          {
            label: t('agreement.create'),
            icon: <Plus className="h-3.5 w-3.5" />,
            primary: true,
            onClick: () => navigate({ to: '/agreements/create' }),
          },
        ]}
      />

      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[rgb(var(--text-primary))]">{t('agreement.title')}</h1>
        <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">{t('agreement.list.lead')}</p>
      </div>

      <StatBand metrics={metrics} ariaLabel={t('agreement.stats.label')} />

      <TanstackDataTable<AgreementListItem>
        labels={serverTableLabels}
        className="min-h-96"
        columns={columns}
        data={rows}
        getRowId={(row) => row.id}
        isLoading={isLoading}
        isFetching={isFetching}
        tableId="finance.agreements"
        pagination={{ pageSize: 20 }}
        pageSizes={[10, 20, 50]}
        serverPagination={serverPagination}
        searchPlaceholder={t('agreement.list.searchPlaceholder')}
        {...search.tableProps}
        presets={STATUS_PRESETS}
        activePreset={statusFilter}
        onPresetChange={(v) => setStatusFilter(v as AgreementStatusFilter)}
        onRowClick={(row) =>
          navigate({
            to: '/agreements/$agreementId',
            params: { agreementId: row.id },
          })
        }
        emptyState={{
          icon: (
            <FileSignature className="w-10 h-10 text-[rgb(var(--text-tertiary))] opacity-40" />
          ),
          title: t('agreement.empty'),
          description: t('agreement.list.emptyDescription'),
          action: {
            label: t('agreement.create'),
            onClick: () => navigate({ to: '/agreements/create' }),
          },
        }}
        maxHeight="calc(100vh - 24rem)"
      />
    </div>
  )
}
