/**
 * One status → tone map for every finance status (invoices, payments, ledger
 * entries, agreements), so the same status reads the same colour on every
 * screen: overdue is danger everywhere (#717 spec §5.2).
 */
import type { StatusTone } from '@edforge/ui'

const STATUS_TONE: Record<string, StatusTone> = {
  // Invoice statuses
  paid: 'success',
  issued: 'info',
  overdue: 'danger',
  draft: 'neutral',
  partially_paid: 'warning',
  cancelled: 'neutral',
  written_off: 'neutral',

  // Payment statuses
  completed: 'success',
  failed: 'danger',
  refunded: 'warning',
  partially_refunded: 'warning',
  pending: 'warning',
  processing: 'info',

  // Ledger entry types
  debit: 'danger',
  credit: 'success',

  // Agreement statuses (draft/cancelled already covered above)
  active: 'success',
  expired: 'neutral',
  superseded: 'neutral',
}

const PILL: Record<StatusTone, string> = {
  neutral: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
  info: 'bg-[rgb(var(--state-info-bg))] text-[rgb(var(--state-info-fg))]',
  success: 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]',
  warning: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  danger: 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]',
}

export function normalizeFinanceStatus(status: string): string {
  return status.toLowerCase().replace(/ /g, '_')
}

export function financeStatusTone(status: string): StatusTone {
  return STATUS_TONE[normalizeFinanceStatus(status)] ?? 'neutral'
}

/** The colours of a hand-sized status pill in a desktop list, from the same map. */
export function statusPillClass(status: string): string {
  return PILL[financeStatusTone(status)]
}

/** Payment methods are words, not colours. */
export const METHOD_CHIP = PILL.neutral
