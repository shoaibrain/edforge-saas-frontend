/**
 * Four figures for an account: balance due, overdue, total paid, last payment.
 */

import { AlertTriangle, Calendar, Wallet, Receipt } from 'lucide-react'
import { StatBand, type StatMetric } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { StudentAccount } from '@edforge/types'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { formatDate } from '../../../utils/format-date'
import { bsSubOf } from '../invoice-detail/invoice-detail-utils'
import type { OwedBreakdown } from './account-figures'

export function AccountSummaryBand({
  account,
  breakdown,
  settings,
  format,
}: {
  account: StudentAccount
  /** Null while the open invoices are loading or failed to load. */
  breakdown: OwedBreakdown | null
  settings: ResolvedSettings
  format: (amount: number) => string
}) {
  const { t } = useTranslation('payments')
  const inCredit = account.balance < 0
  const lastPaidBs = bsSubOf(account.lastPaymentDate, settings)

  const balance: StatMetric = inCredit
    ? {
        label: t('studentAccount.band.inCredit'),
        value: format(-account.balance),
        icon: <Wallet className="h-4 w-4" />,
        state: 'good',
        emphasizeValue: true,
        sub: t('studentAccount.band.inCreditSub'),
      }
    : {
        label: t('studentAccount.band.balanceDue'),
        value: format(account.balance),
        icon: <Wallet className="h-4 w-4" />,
        state: account.balance > 0 ? 'critical' : 'good',
        emphasizeValue: account.balance <= 0,
        primary: true,
        sub: breakdown
          ? breakdown.previous > 0
            ? t('studentAccount.band.owedWithPrevious', { count: breakdown.invoiceCount })
            : t('studentAccount.band.owedInvoices', { count: breakdown.invoiceCount })
          : undefined,
      }

  const overdue: StatMetric = {
    label: t('studentAccount.band.overdue'),
    value: breakdown ? format(breakdown.overdue) : '—',
    icon: <AlertTriangle className="h-4 w-4" />,
    state: breakdown && breakdown.overdue > 0 ? 'critical' : 'normal',
    sub: breakdown
      ? breakdown.overdue > 0
        ? t('studentAccount.band.overdueSub', { count: breakdown.overdueCount, days: breakdown.oldestDaysLate })
        : t('studentAccount.band.nothingOverdue')
      : undefined,
  }

  const metrics: StatMetric[] = [
    balance,
    overdue,
    {
      label: t('studentAccount.band.totalPaid'),
      value: format(account.totalPaid),
      icon: <Receipt className="h-4 w-4" />,
      hue: 'gold',
      sub: t('studentAccount.band.totalPaidSub'),
    },
    {
      label: t('studentAccount.band.lastPayment'),
      value: account.lastPaymentDate ? formatDate(account.lastPaymentDate, settings) : t('studentAccount.never'),
      icon: <Calendar className="h-4 w-4" />,
      hue: 'blue',
      sub: lastPaidBs ? `BS ${lastPaidBs}` : undefined,
    },
  ]

  return <StatBand metrics={metrics} ariaLabel={t('studentAccount.band.region')} />
}
