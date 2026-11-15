/**
 * A payment spread over several invoices and/or previous balances: one row
 * per share, named by the payment's targets, with the invoice as it stands
 * now (what it still owes, status) read live. Previous-balance rows have no
 * live figure.
 */

import { Link } from '@tanstack/react-router'
import { List } from 'lucide-react'
import { cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useInvoice } from '@edforge/finance-services'
import { FinanceStatusChip } from '../../shared'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { formatDateDual } from '../../../utils/format-date'
import type { ReceiptShareRow } from './receipt-shape'

interface ReceiptSharesCardProps {
  rows: ReceiptShareRow[]
  total: number
  schoolId: string
  settings: ResolvedSettings
  format: (amount: number) => string
}

const HEAD =
  'px-4 py-2.5 text-left text-2xs font-medium uppercase tracking-wider text-[rgb(var(--text-tertiary))] bg-[rgb(var(--background-secondary))] border-b border-[rgb(var(--border-primary))] whitespace-nowrap'

export function ReceiptSharesCard({ rows, total, schoolId, settings, format }: ReceiptSharesCardProps) {
  const { t } = useTranslation('payments')
  return (
    <section className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]">
      <div className="flex items-center gap-2 border-b border-[rgb(var(--border-primary))] px-4 py-3">
        <List className="h-4 w-4 text-[rgb(var(--text-tertiary))]" />
        <h2 className="text-sm font-semibold text-[rgb(var(--text-primary))]">{t('receiptDetail.shares.title')}</h2>
        <span className="font-mono text-xs text-[rgb(var(--text-tertiary))]">{rows.length}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-max">
          <thead>
            <tr>
              <th className={HEAD}>{t('receiptDetail.shares.item')}</th>
              <th className={cn(HEAD, 'text-right')}>{t('receiptDetail.shares.thisPayment')}</th>
              <th className={cn(HEAD, 'text-right')}>{t('receiptDetail.shares.owedNow')}</th>
              <th className={cn(HEAD, 'text-right')}>{t('receiptDetail.shares.status')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[rgb(var(--border-primary))]">
            {rows.map((row, idx) =>
              row.kind === 'invoice' && row.invoiceId ? (
                <InvoiceShareRow key={`${row.invoiceId}-${idx}`} row={row} invoiceId={row.invoiceId} schoolId={schoolId} format={format} />
              ) : (
                <tr key={`share-${idx}`}>
                  <td className="px-4 py-3">
                    <span className="block text-sm font-semibold text-[rgb(var(--text-primary))]">
                      {row.kind === 'previous'
                        ? row.asOf
                          ? t('paymentTargets.previousBalanceAsOf', { date: formatDateDual(row.asOf, settings) })
                          : t('recordPayment.allocation.previousBalance')
                        : row.invoiceNumber ?? row.line}
                    </span>
                    {(() => {
                      const who = row.studentName ?? (row.kind === 'previous' ? row.line : undefined)
                      if (!who) return null
                      return row.studentId ? (
                        <Link
                          to="/accounts/$studentId"
                          params={{ studentId: row.studentId }}
                          search={row.studentName ? { studentName: row.studentName } : undefined}
                          className="mt-0.5 block text-xs text-[rgb(var(--text-tertiary))] hover:text-[rgb(var(--state-success-fg))] hover:underline"
                        >
                          {who}
                        </Link>
                      ) : (
                        <span className="mt-0.5 block text-xs text-[rgb(var(--text-tertiary))]">{who}</span>
                      )
                    })()}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-[rgb(var(--state-success-fg))]">
                    {format(row.amount)}
                  </td>
                  <td className="px-4 py-3 text-right text-sm text-[rgb(var(--text-disabled))]">—</td>
                  <td className="px-4 py-3" />
                </tr>
              ),
            )}
          </tbody>
          <tfoot>
            <tr className="bg-[rgb(var(--background-secondary))]">
              <td className="px-4 py-3 text-sm font-semibold text-[rgb(var(--text-primary))]">{t('receiptDetail.shares.total')}</td>
              <td className="px-4 py-3 text-right font-mono text-sm font-bold tabular-nums text-[rgb(var(--state-success-fg))]">
                {format(total)}
              </td>
              <td colSpan={2} />
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  )
}

function InvoiceShareRow({
  row,
  invoiceId,
  schoolId,
  format,
}: {
  row: ReceiptShareRow
  invoiceId: string
  schoolId: string
  format: (amount: number) => string
}) {
  const { data: invoice } = useInvoice(schoolId, invoiceId)
  const studentName = row.studentName ?? invoice?.studentName
  const studentId = row.studentId ?? invoice?.studentId
  return (
    <tr>
      <td className="px-4 py-3">
        <Link
          to="/invoices/$invoiceId"
          params={{ invoiceId }}
          className="font-mono text-sm font-semibold text-[rgb(var(--state-success-fg))] hover:underline"
        >
          {invoice?.invoiceNumber ?? row.invoiceNumber ?? row.line ?? invoiceId}
        </Link>
        {studentName && studentId && (
          <Link
            to="/accounts/$studentId"
            params={{ studentId }}
            search={{ studentName }}
            className="mt-0.5 block text-xs text-[rgb(var(--text-tertiary))] hover:text-[rgb(var(--state-success-fg))] hover:underline"
          >
            {studentName}
          </Link>
        )}
      </td>
      <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-[rgb(var(--state-success-fg))]">
        {format(row.amount)}
      </td>
      <td
        className={cn(
          'px-4 py-3 text-right font-mono text-xs tabular-nums',
          invoice && invoice.amountDue > 0
            ? 'font-semibold text-[rgb(var(--state-warning-fg))]'
            : 'text-[rgb(var(--text-secondary))]',
        )}
      >
        {invoice ? format(invoice.amountDue) : '—'}
      </td>
      <td className="px-4 py-3 text-right">{invoice && <FinanceStatusChip status={invoice.status} />}</td>
    </tr>
  )
}
