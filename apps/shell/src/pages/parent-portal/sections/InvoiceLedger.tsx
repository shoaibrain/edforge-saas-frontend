/**
 * InvoiceLedger — Invoice list with filter tabs
 *
 * Tabs: Outstanding, Overdue, Paid, All. Each row shows invoice details
 * with status pill and action buttons (view detail, receipt).
 *
 * This component renders in the list view of the FeePaymentPage.
 * Clicking a row triggers the parent's handleSelectInvoice callback,
 * which navigates to the detail view via the existing PageView state machine.
 */

import { useState, useMemo } from 'react'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDate, schoolDayOf, schoolToday } from '@edforge/date-utils'
import { ContentSection, FilterTabs, StatusWord, DashedDivider, type FilterTab, type StatusWordTone } from '@edforge/ui'
import { billedChargeOf, type Invoice } from '@edforge/types'

export interface InvoiceLedgerProps {
  invoices: Invoice[]
  loading?: boolean
  formatCurrency: (amount: number) => string
  onSelectInvoice: (invoice: Invoice) => void
  /** Omitted when the school takes no online payments: no Pay button is shown. */
  onPayInvoice?: (invoice: Invoice) => void
  staggerIndex?: number
}

type TabKey = 'outstanding' | 'overdue' | 'paid' | 'all'

const PAYABLE_STATUSES = new Set<string>(['issued', 'partially_paid', 'overdue'])

function isInvoiceOverdue(inv: Invoice, todayIso: string): boolean {
  const s = inv.status as string
  if (!PAYABLE_STATUSES.has(s)) return false
  if (s === 'overdue') return true
  const dueDay = schoolDayOf(inv.dueDate)
  return dueDay != null && dueDay < todayIso
}

function invoiceStatusTone(inv: Invoice, todayIso: string): StatusWordTone {
  const s = inv.status as string
  if (s === 'paid') return 'success'
  if (isInvoiceOverdue(inv, todayIso)) return 'danger'
  if (s === 'partially_paid') return 'warning'
  return 'neutral'
}

function invoiceStatusLabel(inv: Invoice, todayIso: string, t: (key: string) => string): string {
  const s = inv.status as string
  if (s === 'cancelled' || s === 'written_off') return t(`status.${s}`)
  if (s === 'paid') return 'Paid'
  if (isInvoiceOverdue(inv, todayIso)) return 'Overdue'
  if (s === 'partially_paid') return 'Partial'
  return 'Outstanding'
}

function formatDate(dateStr?: string): string {
  if (!dateStr) return ''
  return formatSchoolDate(dateStr, 'medium')
}

export function InvoiceLedger({
  invoices: all,
  loading,
  formatCurrency,
  onSelectInvoice,
  onPayInvoice,
  staggerIndex = 3,
}: InvoiceLedgerProps) {
  const { t } = useTranslation('portal')
  const { t: tMoney } = useTranslation('payments')
  // A draft is not a bill yet: the family never sees it.
  const invoices = useMemo(() => all.filter((i) => i.status !== 'draft'), [all])
  const [activeTab, setActiveTab] = useState<TabKey>('all')

  const todayIso = schoolToday()

  const counts = useMemo(() => {
    const outstanding = invoices.filter((i) => i.status === 'issued' || i.status === 'partially_paid' || i.status === 'overdue').length
    const overdue = invoices.filter((i) => isInvoiceOverdue(i, todayIso)).length
    const paid = invoices.filter((i) => i.status === 'paid').length
    return { outstanding, overdue, paid, all: invoices.length }
  }, [invoices, todayIso])

  const tabs: FilterTab[] = [
    { key: 'outstanding', label: t('status.outstanding'), count: counts.outstanding },
    { key: 'overdue', label: t('status.overdue'), count: counts.overdue },
    { key: 'paid', label: t('status.paid'), count: counts.paid },
    { key: 'all', label: t('status.all'), count: counts.all },
  ]

  const filtered = useMemo(() => {
    switch (activeTab) {
      case 'outstanding':
        return invoices.filter((i) => i.status === 'issued' || i.status === 'partially_paid' || i.status === 'overdue')
      case 'overdue':
        return invoices.filter((i) => isInvoiceOverdue(i, todayIso))
      case 'paid':
        return invoices.filter((i) => i.status === 'paid')
      default:
        return invoices
    }
  }, [invoices, activeTab, todayIso])

  if (loading) {
    return (
      <ContentSection heading={t('fees.invoices')} staggerIndex={staggerIndex}>
        <div className="space-y-2 mt-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-14 rounded-xl v2-skeleton-pulse" style={{ background: 'rgb(var(--background-tertiary))' }} />
          ))}
        </div>
      </ContentSection>
    )
  }

  return (
    <ContentSection heading={t('fees.invoices')} staggerIndex={staggerIndex}>
      <div className="mt-3 mb-4">
        <FilterTabs
          tabs={tabs}
          activeTab={activeTab}
          onTabChange={(key) => setActiveTab(key as TabKey)}
        />
      </div>

      {filtered.length === 0 ? (
        <p className="text-sm py-6" style={{ color: 'rgb(var(--text-tertiary))' }}>
          {t('empty.noData')}
        </p>
      ) : (
        <div
          className="rounded-xl border overflow-hidden"
          style={{
            background: 'rgb(var(--background-secondary))',
            borderColor: 'rgb(var(--border-primary) / 0.35)',
          }}
        >
          {filtered.map((inv, i) => (
            <div key={inv.id}>
              {i > 0 && <DashedDivider className="mx-4 my-0" />}
              <button
                onClick={() => onSelectInvoice(inv)}
                className="w-full text-left flex items-center gap-3 px-4 py-3 transition-colors"
                style={{ background: 'transparent' }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'rgb(var(--background-tertiary) / 0.7)'
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'transparent'
                }}
              >
                {/* Invoice info */}
                <div className="flex-1 min-w-0">
                  <p
                    className="text-sm font-medium truncate"
                    style={{ color: 'rgb(var(--text-primary))' }}
                  >
                    {inv.invoiceNumber}
                    {inv.billingPeriod && (
                      <span style={{ color: 'rgb(var(--text-tertiary))' }}> — {inv.billingPeriod}</span>
                    )}
                  </p>
                  <p
                    className="text-xs"
                    style={{ color: 'rgb(var(--text-tertiary))' }}
                  >
                    {formatDate(inv.dueDate)}
                  </p>
                </div>

                {/* Amount */}
                <span
                  className="text-sm font-semibold font-mono tabular-nums shrink-0"
                  style={{ color: 'rgb(var(--text-primary))' }}
                >
                  {formatCurrency(billedChargeOf(inv))}
                </span>

                {/* Status pill */}
                <StatusWord
                  tone={invoiceStatusTone(inv, todayIso)}
                  label={invoiceStatusLabel(inv, todayIso, tMoney)}
                />

                {/* Pay button: only where a payment can be taken online */}
                {onPayInvoice && PAYABLE_STATUSES.has(inv.status) && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      onPayInvoice(inv)
                    }}
                    className="text-xs font-medium px-2.5 py-1 rounded-lg shrink-0 transition-colors"
                    style={{
                      background: '#1D9E75',
                      color: '#fff',
                    }}
                  >
                    Pay
                  </button>
                )}
              </button>
            </div>
          ))}
        </div>
      )}
    </ContentSection>
  )
}
