/**
 * What the invoice stated when it was issued: its own total, the balance
 * brought forward, and the total due at that moment. A stored snapshot,
 * shown as history. What the student owes now is on their account.
 */

import { Scale } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import type { Invoice } from '@edforge/types'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { formatDate } from '../../../utils/format-date'

export interface InvoiceBroughtForwardCardProps {
  invoice: Invoice
  settings: ResolvedSettings
  format: (amount: number) => string
}

export function InvoiceBroughtForwardCard({ invoice, settings, format }: InvoiceBroughtForwardCardProps) {
  const { t } = useTranslation('payments')
  const broughtForward = invoice.balanceBroughtForward ?? 0
  if (!(broughtForward > 0)) return null

  const totalAtIssue = Math.round((invoice.grandTotal + broughtForward) * 100) / 100
  const asOf = invoice.balanceBroughtForwardAsOf
    ? formatDate(invoice.balanceBroughtForwardAsOf, settings)
    : null

  const row = 'flex justify-between gap-4 px-4 py-2 text-sm'

  return (
    <section
      data-testid="invoice-brought-forward"
      className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]"
    >
      <div className="flex items-center gap-2 border-b border-[rgb(var(--border-primary))] px-4 py-3">
        <Scale className="h-4 w-4 text-[rgb(var(--text-tertiary))]" />
        <h2 className="text-sm font-semibold text-[rgb(var(--text-primary))]">
          {asOf
            ? t('invoiceDetail.broughtForward.titleAsOf', { date: asOf })
            : t('invoiceDetail.broughtForward.title')}
        </h2>
      </div>
      <div className={row}>
        <span className="text-[rgb(var(--text-secondary))]">{t('invoiceDetail.broughtForward.thisInvoice')}</span>
        <span className="font-mono text-xs tabular-nums">{format(invoice.grandTotal)}</span>
      </div>
      <div className={row}>
        <span className="text-[rgb(var(--text-secondary))]">{t('invoiceDetail.broughtForward.balance')}</span>
        <span className="font-mono text-xs tabular-nums">{format(broughtForward)}</span>
      </div>
      <div className={`${row} border-t border-[rgb(var(--border-primary))] font-semibold text-[rgb(var(--text-primary))]`}>
        <span>{t('invoiceDetail.broughtForward.totalDue')}</span>
        <span className="font-mono tabular-nums" data-testid="invoice-total-due-at-issue">
          {format(totalAtIssue)}
        </span>
      </div>
      <p className="border-t border-[rgb(var(--border-primary))] px-4 py-2.5 text-xs text-[rgb(var(--text-tertiary))]">
        {t('invoiceDetail.broughtForward.note')}
      </p>
    </section>
  )
}
