/** The invoice's history in words, newest first: one source for the timeline card and the record page. */
import { useTranslation } from '@edforge/i18n'
import type { Invoice, Payment } from '@edforge/types'
import { useUserDisplayNames } from '@edforge/finance-services'
import { formatPaymentGateway } from './gateway-label'
import { buildInvoiceTimeline, type InvoiceTimelineEvent } from './build-invoice-timeline'

const ADJUSTMENT_SOURCES = new Set<string>(['charge_adjustment', 'refund', 'credit_note'])

export function useInvoiceEvents(invoice: Invoice, payments: Payment[], format: (amount: number) => string) {
  const { t } = useTranslation('payments')
  const events = buildInvoiceTimeline(invoice, payments)
  const names = useUserDisplayNames(events.map((e) => e.by))
  const byLine = (by: string | undefined): string | null => {
    if (!by) return null
    return t('invoiceDetail.timeline.by', { name: names[by] ?? t('auditTrail.unknownUser') })
  }

  const titleOf = (e: InvoiceTimelineEvent): string => {
    switch (e.kind) {
      case 'created':
        return t('invoiceDetail.timeline.created')
      case 'issued':
        return t('invoiceDetail.timeline.issued')
      case 'overdue':
        return t('invoiceDetail.timeline.overdue')
      case 'payment':
        return t('invoiceDetail.timeline.payment', { amount: format(e.amount ?? 0) })
      case 'voided':
        return t('invoiceDetail.timeline.voided', { amount: format(e.amount ?? 0) })
      case 'paid':
        return t('invoiceDetail.timeline.paid')
      case 'cancelled':
        return t('invoiceDetail.timeline.cancelled')
      case 'written_off':
        return t('invoiceDetail.timeline.writtenOff')
      case 'adjusted':
        return t(
          `invoiceDetail.timeline.adjusted.${e.source && ADJUSTMENT_SOURCES.has(e.source) ? e.source : 'charge_adjustment'}`,
          { amount: format(e.amount ?? 0) },
        )
    }
  }

  const subOf = (e: InvoiceTimelineEvent): string | null => {
    switch (e.kind) {
      case 'created':
        return byLine(e.by)
      case 'issued':
        return byLine(e.by)
      case 'overdue':
        return t('invoiceDetail.timeline.overdueSub')
      case 'payment': {
        const gateway = formatPaymentGateway(e.gateway, t)
        return e.receiptNumber
          ? t('invoiceDetail.timeline.paymentSub', { gateway, receipt: e.receiptNumber })
          : gateway
      }
      case 'paid':
        return t('invoiceDetail.timeline.paidSub')
      case 'cancelled':
        return [e.reason, byLine(e.by)]
          .filter(Boolean)
          .join(' · ') || null
      case 'voided':
      case 'written_off':
      case 'adjusted':
        return [e.reason, byLine(e.by)]
          .filter(Boolean)
          .join(' · ') || null
    }
  }

  return events.map((e, i) => ({
    key: `${e.kind}-${e.at}-${i}`,
    kind: e.kind,
    at: e.at,
    title: titleOf(e),
    sub: subOf(e),
    strong: e.kind === 'issued' || e.kind === 'payment' || e.kind === 'voided' || e.kind === 'paid' || e.kind === 'cancelled',
  }))
}
