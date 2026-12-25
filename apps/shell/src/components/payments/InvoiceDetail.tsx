/**
 * InvoiceDetail
 *
 * Full invoice view with line items, amounts, due date, and payment actions.
 */

import type { Invoice } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { useTranslation } from '@edforge/i18n'
import { DateDisplay } from '@edforge/ui'
import { ArrowLeft, FileText } from 'lucide-react'
import { useSettings } from '../../lib/shell-context'
import { InvoiceStatusBadge } from './InvoiceStatusBadge'
import { PaymentSummary } from './PaymentSummary'

interface InvoiceDetailProps {
  invoice: Invoice
  onBack: () => void
  /** Omitted when the school takes no online payments. */
  onPay?: () => void
}

export function InvoiceDetail({ invoice, onBack, onPay }: InvoiceDetailProps) {
  const { t } = useTranslation('payments')
  const settings = useSettings()
  const { format } = useCurrency(settings)
  const canPay = ['issued', 'partially_paid', 'overdue'].includes(invoice.status)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="p-1.5 rounded-lg hover:bg-[rgb(var(--bg-tertiary))] transition-colors"
          aria-label={t('actions.back')}
        >
          <ArrowLeft className="w-5 h-5 text-[rgb(var(--text-secondary))]" />
        </button>
        <div className="min-w-0 flex-1 break-words">
          <div className="flex flex-wrap items-center gap-2">
            <FileText className="hidden w-5 h-5 text-[rgb(var(--text-tertiary))] sm:block" />
            <h2 className="text-lg font-semibold text-[rgb(var(--text-primary))]">
              {t('invoices.invoiceNumber')}{invoice.invoiceNumber}
            </h2>
            <InvoiceStatusBadge status={invoice.status} />
          </div>
          <p className="text-sm text-[rgb(var(--text-tertiary))] mt-0.5">
            {invoice.studentName} &middot; {invoice.schoolName}
          </p>
        </div>
      </div>

      {/* Dates */}
      <div className="flex flex-wrap gap-4 p-4 rounded-xl bg-[rgb(var(--bg-secondary))]">
        <div className="min-w-36 flex-1">
          <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('invoices.issuedDate')}</p>
          <p className="text-sm font-medium text-[rgb(var(--text-primary))] mt-0.5">
            <DateDisplay date={invoice.issuedDate} format="long" showDual />
          </p>
        </div>
        <div className="min-w-36 flex-1">
          <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('invoices.dueDate')}</p>
          <p className="text-sm font-medium text-[rgb(var(--text-primary))] mt-0.5">
            <DateDisplay date={invoice.dueDate} format="long" showDual />
          </p>
        </div>
      </div>

      {/* Line items table */}
      <div className="border border-[rgb(var(--border-primary))] rounded-xl overflow-hidden">
        <table className="w-full text-sm max-[19em]:block">
          <thead className="max-[19em]:hidden">
            <tr className="bg-[rgb(var(--bg-secondary))]">
              <th className="text-left px-3 sm:px-4 py-2.5 text-xs font-medium text-[rgb(var(--text-tertiary))]">
                {t('lineItems.description')}
              </th>
              <th className="hidden sm:table-cell text-right px-3 sm:px-4 py-2.5 text-xs font-medium text-[rgb(var(--text-tertiary))]">
                {t('lineItems.amount')}
              </th>
              <th className="hidden sm:table-cell text-right px-3 sm:px-4 py-2.5 text-xs font-medium text-[rgb(var(--text-tertiary))]">
                {t('lineItems.discount')}
              </th>
              <th className="hidden sm:table-cell text-right px-3 sm:px-4 py-2.5 text-xs font-medium text-[rgb(var(--text-tertiary))]">
                {t('lineItems.tax')}
              </th>
              <th className="text-right px-3 sm:px-4 py-2.5 text-xs font-medium text-[rgb(var(--text-tertiary))]">
                {t('lineItems.total')}
              </th>
            </tr>
          </thead>
          <tbody className="max-[19em]:block">
            {invoice.lineItems.map((item) => (
              <tr
                key={item.id}
                className="border-t border-[rgb(var(--border-primary))] max-[19em]:block max-[19em]:first:border-t-0"
              >
                <td className="px-3 sm:px-4 py-3 text-[rgb(var(--text-primary))] max-[19em]:block max-[19em]:px-2 max-[19em]:pb-1">
                  {item.description}
                  {item.quantity > 1 && (
                    <span className="text-xs text-[rgb(var(--text-tertiary))] ml-1">
                      x{item.quantity}
                    </span>
                  )}
                  {(item.discount > 0 || item.taxAmount > 0) && (
                    <span className="sm:hidden block text-xs text-[rgb(var(--text-tertiary))] mt-0.5">
                      {t('lineItems.amount')} {format(item.amount * item.quantity)}
                      {item.discount > 0 && `, ${t('lineItems.discount')} -${format(item.discount)}`}
                      {item.taxAmount > 0 && `, ${t('lineItems.tax')} ${format(item.taxAmount)}`}
                    </span>
                  )}
                </td>
                <td className="hidden sm:table-cell px-4 py-3 text-right text-[rgb(var(--text-primary))]">
                  {format(item.amount * item.quantity)}
                </td>
                <td className="hidden sm:table-cell px-4 py-3 text-right text-[rgb(var(--text-tertiary))]">
                  {item.discount > 0
                    ? `-${format(item.discount)}`
                    : '-'}
                </td>
                <td className="hidden sm:table-cell px-4 py-3 text-right text-[rgb(var(--text-tertiary))]">
                  {item.taxAmount > 0
                    ? format(item.taxAmount)
                    : '-'}
                </td>
                <td className="px-3 sm:px-4 py-3 text-right font-medium whitespace-nowrap text-[rgb(var(--text-primary))] max-[19em]:block max-[19em]:px-2 max-[19em]:pt-0 max-[19em]:whitespace-normal">
                  {format(item.total)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Summary */}
      <div className="p-4 rounded-xl bg-[rgb(var(--bg-secondary))] max-[19em]:px-2">
        <PaymentSummary invoice={invoice} />
      </div>

      {/* Notes */}
      {invoice.notes && (
        <div className="p-4 rounded-xl bg-[rgb(var(--bg-secondary))]">
          <p className="text-xs text-[rgb(var(--text-tertiary))] mb-1">Notes</p>
          <p className="text-sm text-[rgb(var(--text-primary))]">{invoice.notes}</p>
        </div>
      )}

      {canPay && !onPay && (
        <p className="rounded-xl border border-[rgb(var(--border-primary))] px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">
          {t('parent.payAtSchool')}
        </p>
      )}

      {/* Pay button */}
      {canPay && onPay && (
        <div className="sticky bottom-0 pt-4 pb-2 bg-[rgb(var(--bg-primary))]">
          <button
            type="button"
            onClick={onPay}
            className="w-full py-3 rounded-xl bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] font-semibold text-sm
              hover:bg-[rgb(var(--action-primary-bg-hover))] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] focus-visible:ring-offset-2"
          >
            {t('actions.payNow')} — {format(invoice.amountDue)}
          </button>
        </div>
      )}
    </div>
  )
}
