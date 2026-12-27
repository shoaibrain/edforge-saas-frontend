/**
 * FeeStatStrip — The fees page's figures, one labelled row each
 *
 * Rows: Invoices paid, Next due, Year progress, Discounts (if available).
 */

import { useMemo } from 'react'
import { useTranslation } from '@edforge/i18n'
import { schoolDayOf, schoolToday } from '@edforge/date-utils'
import { Skeleton } from '@edforge/ui'
import { billedChargeOf, isBilled, type Invoice } from '@edforge/types'

export interface FeeStatStripProps {
  invoices?: Invoice[]
  loading?: boolean
  formatCurrency: (amount: number) => string
}

interface FeeFigure {
  label: string
  value: string
  loading: boolean
}

function daysBetweenIsoDays(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number)
  const [ty, tm, td] = toIso.split('-').map(Number)
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000)
}

export function FeeStatStrip({ invoices, loading, formatCurrency }: FeeStatStripProps) {
  const { t } = useTranslation('portal')

  const items = useMemo((): FeeFigure[] => {
    if (!invoices) {
      return [
        { label: t('stats.invoicesPaid'), value: '—', loading: true },
        { label: t('stats.nextDue'), value: '—', loading: true },
        { label: t('stats.yearProgress'), value: '—', loading: true },
      ]
    }

    const charged = invoices.filter(isBilled)
    // A written-off bill is neither paid nor waiting to be, so it is not counted: same as the Paid tab.
    const counted = charged.filter((i) => i.status !== 'written_off')
    const total = counted.length
    const paid = counted.filter((i) => i.status === 'paid').length
    const outstanding = invoices.filter((i) =>
      i.status === 'issued' || i.status === 'partially_paid' || i.status === 'overdue'
    )

    // Next due: whole calendar days until nearest unpaid invoice (zero UTC shift)
    let nextDue = '—'
    if (outstanding.length > 0) {
      const todayIso = schoolToday()
      const nearestDay = outstanding
        .map((i) => schoolDayOf(i.dueDate))
        .filter((d): d is string => d != null)
        .sort((a, b) => a.localeCompare(b))[0]
      if (nearestDay) {
        const diff = daysBetweenIsoDays(todayIso, nearestDay)
        nextDue = diff >= 0 ? t('fees.daysUntilDue', { count: diff }) : t('status.overdue')
      }
    }

    // Year progress: paid amount / total amount
    const totalAmount = charged.reduce((s, i) => s + billedChargeOf(i), 0)
    const paidAmount = charged.reduce((s, i) => s + (i.amountPaid ?? 0), 0)
    const progress = totalAmount > 0 ? Math.round((paidAmount / totalAmount) * 100) : 0

    // Discounts applied
    const discounts = charged.reduce((s, i) => s + (i.discountTotal ?? 0), 0)

    const result: FeeFigure[] = [
      {
        label: t('stats.invoicesPaid'),
        value: `${paid} / ${total}`,
        loading: false,
      },
      {
        label: t('stats.nextDue'),
        value: nextDue,
        loading: false,
      },
      {
        label: t('stats.yearProgress'),
        value: `${progress}%`,
        loading: false,
      },
    ]

    // Only show the discounts row if there are any
    if (discounts > 0) {
      result.push({
        label: 'Discounts',
        value: formatCurrency(discounts),
        loading: false,
      })
    }

    return result
  }, [invoices, t, formatCurrency])

  return (
    <dl className="animate-fade-in stagger-1 rounded-xl border border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--background-secondary))] divide-y divide-[rgb(var(--border-primary)/0.35)]">
      {items.map((item) => (
        <div key={item.label} className="flex flex-wrap items-baseline justify-between gap-x-3 px-4 py-3 max-[19em]:px-2">
          <dt className="text-sm text-[rgb(var(--text-secondary))]">{item.label}</dt>
          <dd className="ml-auto text-right text-base font-semibold tabular-nums text-[rgb(var(--text-primary))]">
            {loading || item.loading ? <Skeleton className="h-5 w-16" /> : item.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}
