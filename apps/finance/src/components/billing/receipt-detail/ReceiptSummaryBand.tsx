/**
 * Four figures for a receipt: the amount received (with the amount in
 * words), when, how, and what it was applied to.
 */

import { Banknote, Calendar, FileText, Wallet } from 'lucide-react'
import { StatBand, type StatMetric } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { Invoice, Receipt } from '@edforge/types'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { formatDate } from '../../../utils/format-date'
import { amountInWords } from '../../../utils/amount-in-words'
import { bsSubOf } from '../invoice-detail/invoice-detail-utils'
import { formatPaymentGateway } from '../invoice-detail/gateway-label'
import type { ReceiptShape } from './receipt-shape'

interface ReceiptSummaryBandProps {
  receipt: Receipt
  shape: ReceiptShape
  /** The paid invoice as it stands now, for a one-invoice payment. */
  invoice: Invoice | undefined
  settings: ResolvedSettings
  format: (amount: number) => string
}

export function ReceiptSummaryBand({ receipt, shape, invoice, settings, format }: ReceiptSummaryBandProps) {
  const { t, i18n } = useTranslation('payments')
  const paidBs = bsSubOf(receipt.paidDate, settings)

  const invoiceNumber = invoice?.invoiceNumber ?? receipt.invoiceNumber
  const appliedTo: StatMetric =
    shape.kind === 'invoice'
      ? invoice
        ? {
            label: t('receiptDetail.band.invoiceBalance'),
            value: format(invoice.amountDue),
            icon: <FileText className="h-4 w-4" />,
            state: invoice.amountDue > 0 ? 'warn' : 'normal',
            sub: `${invoiceNumber} · ${t(
              invoice.amountDue > 0 ? 'receiptDetail.band.stillOwingShort' : 'receiptDetail.band.settled',
            )}`,
          }
        : {
            label: t('receiptDetail.band.invoiceTotal'),
            value: format(receipt.grandTotal),
            icon: <FileText className="h-4 w-4" />,
            hue: 'gold',
            sub: invoiceNumber,
          }
      : {
          label: t('receiptDetail.band.appliedTo'),
          value: t('receiptDetail.shareCount', { count: shape.rows.length }),
          icon: <FileText className="h-4 w-4" />,
          hue: 'blue',
          sub: shape.rows.some((r) => r.kind === 'previous')
            ? t('receiptDetail.band.withPrevious')
            : t('receiptDetail.band.invoicesOnly'),
        }

  const metrics: StatMetric[] = [
    {
      label: t('receiptDetail.band.amountReceived'),
      value: format(receipt.amount),
      icon: <Wallet className="h-4 w-4" />,
      state: 'good',
      emphasizeValue: true,
      sub: amountInWords(receipt.amount, i18n.language === 'ne' ? 'ne' : 'en'),
    },
    {
      label: t('receiptDetail.band.datePaid'),
      value: formatDate(receipt.paidDate, settings),
      icon: <Calendar className="h-4 w-4" />,
      hue: 'blue',
      sub: paidBs ? `BS ${paidBs}` : undefined,
    },
    {
      label: t('receiptDetail.band.method'),
      value: formatPaymentGateway(receipt.gateway, t),
      icon: <Banknote className="h-4 w-4" />,
      hue: 'violet',
      sub: receipt.paidBy ? t('receiptDetail.band.recordedBy', { name: receipt.paidBy }) : undefined,
    },
    appliedTo,
  ]

  return <StatBand metrics={metrics} ariaLabel={t('receiptDetail.band.region')} />
}
