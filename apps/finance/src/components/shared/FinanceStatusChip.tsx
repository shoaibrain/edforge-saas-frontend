/**
 * FinanceStatusChip — status chip for invoices, payments, and ledger entries.
 *
 * Thin wrapper over the design-system StatusBadge: maps each domain status to a
 * semantic tone and renders the canonical dotted pill. The `size` prop is kept
 * for call-site compatibility (the badge renders at a single compact size).
 */

import { StatusBadge } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { financeStatusTone, normalizeFinanceStatus } from './finance-status'

export interface FinanceStatusChipProps {
  status: string
  size?: 'xs' | 'sm'
}

const STATUS_LABELS: Record<string, string> = {
  partially_paid: 'Partial',
  partially_refunded: 'Partial refund',
  written_off: 'Written off',
}

function getStatusLabel(normalized: string, original: string): string {
  return STATUS_LABELS[normalized] ?? original.replace(/_/g, ' ')
}

export function FinanceStatusChip({ status }: FinanceStatusChipProps) {
  const { t } = useTranslation('payments')
  const normalized = normalizeFinanceStatus(status)
  const tone = financeStatusTone(status)
  const label = t(`status.${normalized}`, {
    defaultValue: getStatusLabel(normalized, status),
  })

  return (
    <StatusBadge tone={tone} dot size="sm" className="capitalize">
      {label}
    </StatusBadge>
  )
}
