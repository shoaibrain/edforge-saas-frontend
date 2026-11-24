/**
 * A payment that is not simply completed: voided (status `cancelled`),
 * refunded, part-refunded, or never completed. `PaymentStateBanner` says
 * what happened and `PaymentRefundsCard` lists the refunds; the receipt page
 * shows both above a voided or refunded payment's receipt. When there is no
 * receipt to show (a pending or failed payment, or the receipt did not load)
 * `PaymentStateDetail` shows the payment record on its own: what was paid,
 * when, how, what it went to and what was refunded. A part-refunded payment
 * still holds money.
 */

import { AlertTriangle, Banknote, Calendar, RotateCcw, Undo2, Wallet } from 'lucide-react'
import { StatBand, type StatMetric } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { Payment, Receipt } from '@edforge/types'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { FinanceStatusChip } from '../../shared'
import { formatDate } from '../../../utils/format-date'
import { bsSubOf } from '../invoice-detail/invoice-detail-utils'
import { formatPaymentGateway } from '../invoice-detail/gateway-label'
import { ReceiptSharesCard } from './ReceiptSharesCard'
import { paymentShareRows } from './receipt-shape'
import { paymentStudentLine } from '../../../lib/payment-targets'

type Translate = (key: string, options?: Record<string, unknown>) => string

function refundedOf(payment: Payment): number {
  const refunds = payment.refunds ?? []
  return Math.round(refunds.filter((r) => r.status !== 'failed').reduce((sum, r) => sum + r.amount, 0) * 100) / 100
}

function voidReasonOf(payment: Payment, receipt?: Receipt | null): string | null {
  if (typeof payment.metadata?.voidReason === 'string') return payment.metadata.voidReason as string
  return receipt?.voidReason || null
}

function stateMessage(
  payment: Payment,
  receipt: Receipt | null | undefined,
  t: Translate,
  settings: ResolvedSettings,
  format: (amount: number) => string,
): { title: string; body: string } {
  const refunded = Math.max(refundedOf(payment), receipt?.refundedAmount ?? 0)
  const held = Math.max(0, Math.round((payment.amount - refunded) * 100) / 100)
  const voidReason = voidReasonOf(payment, receipt)
  const voidedOn = formatDate(receipt?.voidedAt ?? payment.updatedAt, settings)
  if (payment.status === 'cancelled') {
    return {
      title: t('receiptDetail.state.voidedTitle'),
      body: voidReason
        ? t('receiptDetail.state.voidedBody', { date: voidedOn, reason: voidReason })
        : t('receiptDetail.state.voidedBodyNoReason', { date: voidedOn }),
    }
  }
  if (payment.status === 'refunded') {
    return { title: t('receiptDetail.state.refundedTitle'), body: t('receiptDetail.state.refundedBody') }
  }
  if (payment.status === 'partially_refunded') {
    return {
      title: t('receiptDetail.state.partialTitle', { refunded: format(refunded), amount: format(payment.amount) }),
      body: t('receiptDetail.state.partialBody', { held: format(held) }),
    }
  }
  const statusLabel = t(`status.${payment.status}`, { defaultValue: payment.status.replace(/_/g, ' ') })
  return { title: t('receiptDetail.state.otherTitle', { status: statusLabel }), body: t('receiptDetail.state.otherBody') }
}

/** What happened to the payment, in one warning line. `receipt` fills in state fields the payment lacks. */
export function PaymentStateBanner({
  payment,
  receipt,
  settings,
  format,
}: {
  payment: Payment
  receipt?: Receipt | null
  settings: ResolvedSettings
  format: (amount: number) => string
}) {
  const { t } = useTranslation('payments')
  const { title, body } = stateMessage(payment, receipt, t, settings, format)
  return (
    <div
      role="status"
      data-testid="payment-state-banner"
      className="flex items-start gap-3 rounded-xl border border-[rgb(var(--state-warning-border)/0.4)] bg-[rgb(var(--state-warning-bg)/0.5)] px-4 py-3 text-[rgb(var(--state-warning-fg))]"
    >
      <AlertTriangle className="mt-0.5 h-5 w-5 flex-none" />
      <p className="text-sm">
        <span className="font-semibold">{title}</span> {body}
      </p>
    </div>
  )
}

export function PaymentRefundsCard({
  payment,
  settings,
  format,
}: {
  payment: Payment
  settings: ResolvedSettings
  format: (amount: number) => string
}) {
  const { t } = useTranslation('payments')
  const refunds = payment.refunds ?? []
  if (refunds.length === 0) return null
  return (
    <section className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]">
      <div className="flex items-center gap-2 border-b border-[rgb(var(--border-primary))] px-4 py-3">
        <RotateCcw className="h-4 w-4 text-[rgb(var(--text-tertiary))]" />
        <h2 className="text-sm font-semibold text-[rgb(var(--text-primary))]">{t('receiptDetail.state.refunds')}</h2>
      </div>
      {refunds.map((refund) => (
        <div
          key={refund.id}
          className="flex items-start justify-between gap-3 border-b border-[rgb(var(--border-primary))] px-4 py-2.5 text-sm last:border-b-0"
        >
          <span className="min-w-0">
            <span className="block text-[rgb(var(--text-primary))]">
              {formatDate(refund.refundedAt ?? refund.createdAt, settings)}
            </span>
            {refund.reason && <span className="block text-xs text-[rgb(var(--text-tertiary))]">{refund.reason}</span>}
          </span>
          <span className="text-right">
            <span className="block whitespace-nowrap font-mono text-xs font-semibold tabular-nums text-[rgb(var(--text-primary))]">
              − {format(refund.amount)}
            </span>
            <FinanceStatusChip status={refund.status} />
          </span>
        </div>
      ))}
    </section>
  )
}

interface PaymentStateDetailProps {
  payment: Payment
  schoolId: string
  settings: ResolvedSettings
  format: (amount: number) => string
  /** Shown under the heading, e.g. why the receipt is not shown. */
  notice?: string
}

export function PaymentStateDetail({ payment, schoolId, settings, format, notice }: PaymentStateDetailProps) {
  const { t } = useTranslation('payments')
  const paidOn = payment.paidAt ?? payment.createdAt
  const paidBs = bsSubOf(paidOn, settings)
  const refunded = refundedOf(payment)
  const held = Math.max(0, Math.round((payment.amount - refunded) * 100) / 100)
  const voidReason = voidReasonOf(payment)

  const metrics: StatMetric[] = [
    {
      label: t('receiptDetail.band.amountReceived'),
      value: format(payment.amount),
      icon: <Wallet className="h-4 w-4" />,
      state: 'muted',
    },
    {
      label: t('receiptDetail.band.datePaid'),
      value: formatDate(paidOn, settings),
      icon: <Calendar className="h-4 w-4" />,
      hue: 'blue',
      sub: paidBs ? `BS ${paidBs}` : undefined,
    },
    {
      label: t('receiptDetail.band.method'),
      value: formatPaymentGateway(payment.gateway, t),
      icon: <Banknote className="h-4 w-4" />,
      hue: 'violet',
    },
  ]
  if (payment.status === 'cancelled') {
    metrics.push({
      label: t('receiptDetail.state.voided'),
      value: formatDate(payment.updatedAt, settings),
      icon: <Undo2 className="h-4 w-4" />,
      state: 'critical',
      sub: voidReason ?? undefined,
    })
  } else if (refunded > 0) {
    metrics.push({
      label: t('receiptDetail.state.refunded'),
      value: format(refunded),
      icon: <RotateCcw className="h-4 w-4" />,
      state: 'warn',
      sub: t('receiptDetail.state.stillHeld', { amount: format(held) }),
    })
  }

  const rows = paymentShareRows(payment)
  const studentLine = paymentStudentLine(payment, t)

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-mono text-2xl font-semibold tracking-tight text-[rgb(var(--text-primary))]">
          {payment.receiptNumber ?? t('receiptDetail.state.payment')}
        </h1>
        <FinanceStatusChip status={payment.status} />
        {studentLine && <span className="text-sm text-[rgb(var(--text-secondary))]">{studentLine}</span>}
      </div>

      {notice && <p className="text-sm text-[rgb(var(--text-secondary))]">{notice}</p>}

      <PaymentStateBanner payment={payment} settings={settings} format={format} />

      <StatBand metrics={metrics} ariaLabel={t('receiptDetail.band.region')} />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          {rows.length > 0 && (
            <ReceiptSharesCard rows={rows} total={payment.amount} schoolId={schoolId} settings={settings} format={format} />
          )}
        </div>
        <PaymentRefundsCard payment={payment} settings={settings} format={format} />
      </div>
    </>
  )
}
