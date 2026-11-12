/**
 * The Invoices tab: every invoice the student has at this school, newest
 * first. The list is read whole, so the filter counts are true.
 */

import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Button, SegmentedControl, Skeleton } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { Invoice } from '@edforge/types'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { PAYABLE_INVOICE_STATUSES } from '@edforge/finance-services'
import { FinanceStatusChip } from '../../shared'
import { formatDate } from '../../../utils/format-date'
import { invoiceLabel } from './account-figures'

const STEP = 20

type InvoiceFilter = 'all' | 'open' | 'paid' | 'drafts' | 'closed'

function filterOf(invoice: Invoice): Exclude<InvoiceFilter, 'all'> | null {
  if (invoice.status === 'draft') return 'drafts'
  if (invoice.status === 'paid') return 'paid'
  if (invoice.status === 'cancelled' || invoice.status === 'written_off') return 'closed'
  if ((PAYABLE_INVOICE_STATUSES as readonly string[]).includes(invoice.status)) return 'open'
  return null
}

export function AccountInvoices({
  invoices,
  loading,
  failed,
  onRetry,
  settings,
  format,
}: {
  invoices: Invoice[]
  loading: boolean
  failed: boolean
  onRetry: () => void
  settings: ResolvedSettings
  format: (amount: number) => string
}) {
  const { t } = useTranslation('payments')
  const [filter, setFilter] = useState<InvoiceFilter>('all')
  const [shown, setShown] = useState(STEP)

  if (loading) {
    return (
      <div className="flex flex-col gap-4 p-4" aria-busy="true">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-full" />
      </div>
    )
  }
  if (failed) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 p-4 text-sm text-[rgb(var(--state-danger-fg))]">
        <span className="flex-1">{t('studentAccount.invoices.loadFailed')}</span>
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          {t('actions.retry')}
        </Button>
      </div>
    )
  }
  if (invoices.length === 0) {
    return <p className="p-4 text-sm text-[rgb(var(--text-secondary))]">{t('studentAccount.invoices.empty')}</p>
  }

  const counts: Record<InvoiceFilter, number> = { all: invoices.length, open: 0, paid: 0, drafts: 0, closed: 0 }
  for (const invoice of invoices) {
    const f = filterOf(invoice)
    if (f) counts[f] += 1
  }
  const visible = filter === 'all' ? invoices : invoices.filter((invoice) => filterOf(invoice) === filter)
  const tabs = (['all', 'open', 'paid', 'drafts', 'closed'] as const)
    .filter((key) => key === 'all' || counts[key] > 0)
    .map((key) => ({ id: key, label: t(`studentAccount.invoices.filters.${key}`), count: counts[key] }))

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2.5 px-4 py-3">
        <SegmentedControl
          tabs={tabs}
          value={filter}
          onChange={(key) => {
            setShown(STEP)
            setFilter(key as InvoiceFilter)
          }}
          aria-label={t('studentAccount.invoices.show')}
        />
        <span className="flex-1" />
        <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('studentAccount.invoices.newestFirst')}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-140 table-fixed border-collapse">
          <colgroup>
            <col />
            <col className="w-32" />
            <col className="w-28" />
            <col className="w-32" />
            <col className="w-32" />
          </colgroup>
          <thead className="bg-[rgb(var(--background-secondary))]">
            <tr>
              {(['invoice', 'status', 'due', 'total', 'stillDue'] as const).map((col) => (
                <th
                  key={col}
                  scope="col"
                  className={`px-4 py-2.5 text-2xs font-semibold uppercase tracking-wider text-[rgb(var(--text-tertiary))] ${
                    col === 'total' || col === 'stillDue' ? 'text-right' : 'text-left'
                  }`}
                >
                  {t(`studentAccount.invoices.columns.${col}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.slice(0, shown).map((invoice) => {
              const kind = filterOf(invoice)
              return (
                <tr key={invoice.id} className="border-t border-[rgb(var(--border-primary))]">
                  <td className="min-w-0 px-4 py-3">
                    <Link
                      to="/invoices/$invoiceId"
                      params={{ invoiceId: invoice.id }}
                      className="font-mono text-sm font-semibold text-[rgb(var(--state-success-fg))] hover:underline"
                    >
                      {invoice.invoiceNumber}
                    </Link>
                    <p className="truncate text-xs text-[rgb(var(--text-secondary))]" title={invoiceLabel(invoice)}>
                      {invoiceLabel(invoice)}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <FinanceStatusChip status={invoice.status} size="xs" />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">
                    {invoice.dueDate ? formatDate(invoice.dueDate, settings) : '—'}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-sm tabular-nums text-[rgb(var(--text-primary))]">
                    {format(invoice.grandTotal)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-sm tabular-nums">
                    {kind === 'drafts' ? (
                      <span className="text-[rgb(var(--text-tertiary))]">{t('studentAccount.invoices.notIssued')}</span>
                    ) : kind === 'closed' ? (
                      <span className="text-[rgb(var(--text-tertiary))]">—</span>
                    ) : (
                      <span
                        className={
                          invoice.amountDue > 0
                            ? 'font-semibold text-[rgb(var(--state-danger-fg))]'
                            : 'text-[rgb(var(--state-success-fg))]'
                        }
                      >
                        {format(invoice.amountDue)}
                      </span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {visible.length === 0 ? (
        <p className="border-t border-[rgb(var(--border-primary))] p-4 text-sm text-[rgb(var(--text-secondary))]">
          {t('studentAccount.invoices.emptyFilter')}
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-3 border-t border-[rgb(var(--border-primary))] px-4 py-3">
          {visible.length > shown && (
            <Button type="button" variant="outline" size="sm" onClick={() => setShown(shown + STEP)}>
              {t('studentAccount.invoices.showMore', { count: Math.min(STEP, visible.length - shown) })}
            </Button>
          )}
          <span className="flex-1" />
          <span className="text-xs text-[rgb(var(--text-tertiary))]">
            {t('studentAccount.invoices.count', { shown: Math.min(shown, visible.length), total: visible.length })}
          </span>
        </div>
      )}
    </div>
  )
}
