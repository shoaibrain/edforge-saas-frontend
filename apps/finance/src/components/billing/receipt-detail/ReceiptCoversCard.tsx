/**
 * A one-invoice payment: the invoice's line items, then what the invoice
 * totals, what this payment paid, and what the invoice still owes today.
 * "Owed today" is the invoice as it stands now, not the moment after this
 * payment — the receipt does not carry that figure.
 */

import { Link } from '@tanstack/react-router'
import { ArrowRight, List } from 'lucide-react'
import { cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { Invoice, Receipt } from '@edforge/types'

interface ReceiptCoversCardProps {
  receipt: Receipt
  invoiceId: string | null
  /** The invoice as it stands now; absent until loaded or when unknown. */
  invoice: Invoice | undefined
  format: (amount: number) => string
}

const HEAD =
  'px-4 py-2.5 text-left text-2xs font-medium uppercase tracking-wider text-[rgb(var(--text-tertiary))] bg-[rgb(var(--background-secondary))] border-b border-[rgb(var(--border-primary))] whitespace-nowrap'

export function ReceiptCoversCard({ receipt, invoiceId, invoice, format }: ReceiptCoversCardProps) {
  const { t } = useTranslation('payments')
  const discounts = receipt.discounts ?? []
  const voided = receipt.status === 'cancelled'

  const money = (n: number) =>
    n ? (
      <span className="font-mono text-xs tabular-nums">{format(n)}</span>
    ) : (
      <span className="text-[rgb(var(--text-disabled))]">—</span>
    )

  return (
    <section className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]">
      <div className="flex items-center gap-2 border-b border-[rgb(var(--border-primary))] px-4 py-3">
        <List className="h-4 w-4 text-[rgb(var(--text-tertiary))]" />
        <h2 className="text-sm font-semibold text-[rgb(var(--text-primary))]">{t('receiptDetail.covers.title')}</h2>
        <span className="font-mono text-xs text-[rgb(var(--text-tertiary))]">{receipt.lineItems.length}</span>
        {invoiceId && (
          <Link
            to="/invoices/$invoiceId"
            params={{ invoiceId }}
            className="ml-auto inline-flex items-center gap-1.5 text-sm font-medium text-[rgb(var(--state-success-fg))] hover:underline print:hidden"
          >
            {t('receiptDetail.covers.openInvoice')}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-max">
          <thead>
            <tr>
              <th className={HEAD}>{t('lineItems.description')}</th>
              <th className={cn(HEAD, 'text-right')}>{t('lineItems.amount')}</th>
              <th className={cn(HEAD, 'text-right')}>{t('lineItems.tax')}</th>
              <th className={cn(HEAD, 'text-right')}>{t('lineItems.total')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[rgb(var(--border-primary))]">
            {receipt.lineItems.map((item, idx) => (
              <tr key={idx}>
                <td className="px-4 py-3 text-sm font-medium text-[rgb(var(--text-primary))]">
                  {item.description}
                  {(item.discount ?? 0) > 0 && (
                    <span className="block text-xs font-normal text-[rgb(var(--text-tertiary))]">{t('receiptDetail.covers.lineDiscount', { amount: format(item.discount ?? 0) })}</span>
                  )}
                </td>
                <td className="px-4 py-3 text-right text-sm text-[rgb(var(--text-secondary))]">{money(item.amount)}</td>
                <td className="px-4 py-3 text-right text-sm text-[rgb(var(--text-secondary))]">{money(item.taxAmount)}</td>
                <td className="px-4 py-3 text-right text-sm font-semibold text-[rgb(var(--text-primary))]">
                  <span className="font-mono text-xs tabular-nums">{format(item.total)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4 border-t border-[rgb(var(--border-primary))] px-4 pb-4 pt-3.5">
        <p className="max-w-xs text-xs leading-relaxed text-[rgb(var(--text-tertiary))]">
          {t('receiptDetail.covers.taxNote', {
            taxable: format(receipt.taxBreakdown.taxableAmount),
            tax: format(receipt.taxBreakdown.taxAmount),
          })}
        </p>
        <div className="w-80 max-w-full space-y-1.5">
          <Row label={t('receiptDetail.covers.invoiceTotal')} value={format(receipt.grandTotal)} />
          {receipt.discountTotal > 0 && (
            <Row label={t('summary.discountTotal')} value={`− ${format(receipt.discountTotal)}`} />
          )}
          {discounts.length > 0 && (
            <div className="rounded-lg border border-[rgb(var(--border-primary)/0.5)] px-3 py-2 text-xs">
              <p className="font-semibold text-[rgb(var(--text-secondary))]">{t('receiptDetail.covers.counterDiscounts')}</p>
              {voided && <p className="text-[rgb(var(--text-tertiary))]">{t('receiptDetail.covers.discountsReversed')}</p>}
              <ul className="mt-1 space-y-1">
                {discounts.map((d) => (
                  <li key={`${d.invoiceId}-${d.lineItemId}`} className="flex justify-between gap-3">
                    <span className="min-w-0 text-[rgb(var(--text-secondary))]">
                      {d.description}
                      {d.reason && <span className="block text-[rgb(var(--text-tertiary))]">{d.reason}</span>}
                      {d.invoiceId !== invoiceId && (
                        <Link
                          to="/invoices/$invoiceId"
                          params={{ invoiceId: d.invoiceId }}
                          className="block font-medium text-[rgb(var(--state-success-fg))] hover:underline print:no-underline"
                        >
                          {t('receiptDetail.covers.otherInvoice')}
                        </Link>
                      )}
                    </span>
                    <span className={cn('font-mono tabular-nums text-[rgb(var(--text-primary))]', voided && 'line-through')}>− {format(d.reduction)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex items-baseline justify-between rounded-lg border border-[rgb(var(--state-success-border)/0.35)] bg-[rgb(var(--state-success-bg))] px-3 py-2 text-sm font-semibold text-[rgb(var(--text-primary))]">
            <span>{t('receiptDetail.covers.thisPayment')}</span>
            <span className="font-mono tabular-nums text-[rgb(var(--state-success-fg))]">{format(receipt.amount)}</span>
          </div>
          {invoice && (
            <div className="px-3">
              <Row
                label={t('receiptDetail.covers.owedToday')}
                value={format(invoice.amountDue)}
                strong={invoice.amountDue > 0}
              />
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between text-sm text-[rgb(var(--text-secondary))]">
      <span>{label}</span>
      <span
        className={cn(
          'font-mono text-xs tabular-nums',
          strong ? 'font-semibold text-[rgb(var(--state-warning-fg))]' : 'text-[rgb(var(--text-primary))]',
        )}
      >
        {value}
      </span>
    </div>
  )
}
