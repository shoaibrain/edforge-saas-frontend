/**
 * Line-items card: 5-column table (description / amount / tax / discount /
 * total, zeros dimmed to an em dash; a phone shows description and total, with
 * any discount or tax under the description) + right-aligned totals stack with the
 * highlighted amount-due row (warning when owing, danger when late,
 * neutral when settled; hidden for cancelled invoices).
 */

import { List } from 'lucide-react'
import { cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { Invoice } from '@edforge/types'
import { overdueDaysOf } from './invoice-detail-utils'
import { useSchoolToday } from '../../../hooks/useSchoolToday'

export interface InvoiceLineItemsCardProps {
  invoice: Invoice
  format: (amount: number) => string
}

export function InvoiceLineItemsCard({ invoice, format }: InvoiceLineItemsCardProps) {
  const { t } = useTranslation('payments')
  const lineItems = invoice.lineItems ?? []
  const schoolToday = useSchoolToday()
  // The due date's day is read in the workspace zone (the default), like today.
  const late = overdueDaysOf(invoice, schoolToday) > 0
  const amountDue = invoice.amountDue ?? 0
  const amountPaid = invoice.amountPaid ?? 0

  const dim = (n: number) =>
    n ? (
      <span className="text-xs tabular-nums">{format(n)}</span>
    ) : (
      <span className="text-[rgb(var(--text-tertiary))]">—</span>
    )

  const headerCell =
    'px-4 py-2.5 text-left text-xs font-semibold text-[rgb(var(--text-tertiary))] bg-[rgb(var(--background-secondary))] border-b border-[rgb(var(--border-primary))] whitespace-nowrap'

  return (
    <section className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]">
      <div className="flex items-center gap-2 border-b border-[rgb(var(--border-primary))] px-4 py-3">
        <List className="h-4 w-4 text-[rgb(var(--text-tertiary))]" />
        <h2 className="text-sm font-semibold text-[rgb(var(--text-primary))]">
          {t('invoiceDetail.sections.lineItems')}
        </h2>
        <span className="ml-auto text-xs text-[rgb(var(--text-tertiary))]">
          {lineItems.length}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr>
              <th className={headerCell}>{t('lineItems.description')}</th>
              <th className={cn(headerCell, 'text-right phone:hidden print:table-cell!')}>{t('lineItems.amount')}</th>
              <th className={cn(headerCell, 'text-right phone:hidden print:table-cell!')}>{t('lineItems.tax')}</th>
              <th className={cn(headerCell, 'text-right phone:hidden print:table-cell!')}>{t('lineItems.discount')}</th>
              <th className={cn(headerCell, 'text-right')}>{t('lineItems.total')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[rgb(var(--border-primary))]">
            {lineItems.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-4 py-6 text-center text-sm text-[rgb(var(--text-tertiary))]"
                >
                  {t('invoiceDetail.empty.noLineItems')}
                </td>
              </tr>
            ) : (
              lineItems.map((item, idx) => (
                <tr key={item.id || idx}>
                  <td className="px-4 py-3 text-sm">
                    <span className="block font-medium text-[rgb(var(--text-primary))]">
                      {item.description}
                    </span>
                    {item.quantity > 1 && (
                      <span className="mt-0.5 block text-xs text-[rgb(var(--text-tertiary))]">
                        {t('invoiceDetail.lineItems.qtyAt', {
                          quantity: item.quantity,
                          amount: format(item.amount),
                        })}
                      </span>
                    )}
                    {!!item.discount && (
                      <span className="mt-0.5 hidden text-xs text-[rgb(var(--text-secondary))] phone:block print:hidden!">
                        {t('lineItems.discount')} − {format(item.discount)}
                      </span>
                    )}
                    {!!item.taxAmount && (
                      <span className="mt-0.5 hidden text-xs text-[rgb(var(--text-secondary))] phone:block print:hidden!">
                        {t('lineItems.tax')} {format(item.taxAmount)}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right text-sm text-[rgb(var(--text-secondary))] phone:hidden print:table-cell!">
                    <span className="text-xs tabular-nums">
                      {format(item.amount * item.quantity)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right text-sm text-[rgb(var(--text-secondary))] phone:hidden print:table-cell!">
                    {dim(item.taxAmount || 0)}
                  </td>
                  <td className="px-4 py-3 text-right text-sm text-[rgb(var(--text-secondary))] phone:hidden print:table-cell!">
                    {dim(item.discount || 0)}
                  </td>
                  <td className="px-4 py-3 text-right text-sm font-semibold text-[rgb(var(--text-primary))]">
                    <span className="text-xs tabular-nums">{format(item.total)}</span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Totals stack */}
      <div className="flex justify-end px-4 pb-4 pt-3.5">
        <div className="w-80 max-w-full space-y-1">
          <TotalRow label={t('summary.subtotal')} value={format(invoice.subtotal ?? 0)} />
          {(invoice.discountTotal ?? 0) > 0 && (
            <TotalRow
              label={t('summary.discountTotal')}
              value={`− ${format(invoice.discountTotal)}`}
            />
          )}
          {(invoice.taxTotal ?? 0) > 0 && (
            <TotalRow label={t('summary.taxTotal')} value={format(invoice.taxTotal)} />
          )}
          <div className="flex items-baseline justify-between border-t border-[rgb(var(--border-secondary))] pt-2 text-sm font-semibold text-[rgb(var(--text-primary))]">
            <span>{t('summary.grandTotal')}</span>
            <span className="tabular-nums">{format(invoice.grandTotal)}</span>
          </div>
          {amountPaid > 0 && (
            <div className="flex items-baseline justify-between text-sm text-[rgb(var(--text-secondary))]">
              <span>{t('summary.amountPaid')}</span>
              <span className="text-xs tabular-nums text-[rgb(var(--state-success-fg))]">
                − {format(amountPaid)}
              </span>
            </div>
          )}
          {(invoice.amountCredited ?? 0) > 0 && (
            <div className="flex items-baseline justify-between text-sm text-[rgb(var(--text-secondary))]" data-testid="line-items-credited">
              <span>{t('summary.chargeReduced')}</span>
              <span className="text-xs tabular-nums text-[rgb(var(--state-info-fg))]">
                − {format(invoice.amountCredited ?? 0)}
              </span>
            </div>
          )}
          {invoice.status !== 'cancelled' && (
            <div className="flex items-baseline justify-between border-t border-[rgb(var(--border-secondary))] pt-2 text-sm font-semibold text-[rgb(var(--text-primary))]">
              <span>{t('summary.amountDue')}</span>
              <span
                className={cn(
                  'text-base tabular-nums',
                  amountDue > 0 &&
                    (late
                      ? 'text-[rgb(var(--state-danger-fg))]'
                      : 'text-[rgb(var(--state-warning-fg))]')
                )}
              >
                {format(amountDue)}
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function TotalRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between text-sm text-[rgb(var(--text-secondary))]">
      <span>{label}</span>
      <span className="text-xs tabular-nums text-[rgb(var(--text-primary))]">
        {value}
      </span>
    </div>
  )
}
