/**
 * The four figures above the allocation table: what is owed, what is overdue,
 * the previous balance, and what the amounts entered are paying now.
 */

import { AlertTriangle, CreditCard, History, Wallet } from 'lucide-react'
import { StatBand, type StatMetric } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { OwedSummary } from '../../../routes/billing/payments/payment-allocation'

interface OwedSummaryBandProps {
  summary: OwedSummary
  family: boolean
  format: (amount: number) => string
}

export function OwedSummaryBand({ summary, family, format }: OwedSummaryBandProps) {
  const { t } = useTranslation('payments')
  const hasPrevious = summary.previousTotal > 0

  const owedSub =
    summary.invoiceCount > 0
      ? t(hasPrevious ? 'recordPayment.band.invoicesAndPrevious' : 'recordPayment.band.invoices', {
          count: summary.invoiceCount,
        })
      : t('recordPayment.band.previousOnly')

  const overdue: StatMetric =
    summary.overdueTotal > 0
      ? {
          label: t('recordPayment.band.overdue'),
          value: format(summary.overdueTotal),
          icon: <AlertTriangle className="h-4 w-4" />,
          state: 'critical',
          sub: `${t('recordPayment.band.overdueSub', { count: summary.overdueCount })} · ${t(
            'recordPayment.band.oldestLate',
            { days: summary.oldestDaysLate },
          )}`,
        }
      : {
          label: t('recordPayment.band.overdue'),
          value: format(0),
          icon: <AlertTriangle className="h-4 w-4" />,
          state: 'normal',
          sub: t('recordPayment.band.nothingOverdue'),
        }

  const metrics: StatMetric[] = [
    {
      label: t(family ? 'recordPayment.band.familyOwes' : 'recordPayment.band.totalOwed'),
      value: format(summary.totalOwed),
      icon: <CreditCard className="h-4 w-4" />,
      hue: 'gold',
      sub: owedSub,
    },
    overdue,
    {
      label: t('recordPayment.band.previousBalance'),
      value: format(summary.previousTotal),
      icon: <History className="h-4 w-4" />,
      hue: 'violet',
      state: hasPrevious ? 'normal' : 'muted',
      sub: t(hasPrevious ? 'recordPayment.band.previousSub' : 'recordPayment.band.noPrevious'),
    },
    {
      label: t('recordPayment.band.payingNow'),
      value: format(summary.paying),
      icon: <Wallet className="h-4 w-4" />,
      hue: 'teal',
      state: summary.paying > 0 ? 'good' : 'normal',
      emphasizeValue: true,
      sub:
        summary.paying <= 0
          ? t('recordPayment.band.payingNothing')
          : summary.leftAfter > 0
            ? t('recordPayment.band.payingLeaves', { amount: format(summary.leftAfter) })
            : t('recordPayment.band.payingClears'),
    },
  ]

  return <StatBand metrics={metrics} ariaLabel={t('recordPayment.band.region')} />
}
