/**
 * FeeStatStrip — Stat tiles for the fees page
 *
 * Tiles: Invoices paid, Next due, Year progress, Discounts (if available).
 */

import { useMemo } from 'react'
import { useTranslation } from '@edforge/i18n'
import { schoolDayOf, schoolToday } from '@edforge/date-utils'
import { StatStrip, type StatStripItem } from '@edforge/ui'
import { billedChargeOf, isBilled, type Invoice } from '@edforge/types'

export interface FeeStatStripProps {
  invoices?: Invoice[]
  loading?: boolean
  formatCurrency: (amount: number) => string
}

function daysBetweenIsoDays(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number)
  const [ty, tm, td] = toIso.split('-').map(Number)
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000)
}

export function FeeStatStrip({ invoices, loading, formatCurrency }: FeeStatStripProps) {
  const { t } = useTranslation('portal')

  const items = useMemo((): StatStripItem[] => {
    if (!invoices) {
      return [
        { label: t('stats.invoicesPaid'), value: '—', loading: true },
        { label: t('stats.nextDue'), value: '—', loading: true },
        { label: t('stats.yearProgress'), value: '—', loading: true },
      ]
    }

    const charged = invoices.filter(isBilled)
    const total = charged.length
    const paid = charged.filter((i) => i.status === 'paid' || i.status === 'written_off').length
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

    const result: StatStripItem[] = [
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

    // Only show discounts tile if there are any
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
    <div className="animate-fade-in stagger-1">
      <StatStrip items={loading ? items.map((i) => ({ ...i, loading: true })) : items} />
    </div>
  )
}
