/**
 * Finance's words for a row (F-1): a payment method by its name, how late a
 * bill is, and the state of a bill or a payment as a StatusWord. Ordinary
 * states are plain words; only an exception (late, failed, voided, bounced)
 * is a chip. Every Finance list, record and quick look reads these.
 */
import type { StatusWordTone } from '@edforge/ui'
import type { InvoiceStatus, Payment, PaymentGateway } from '@edforge/types'

type T = (key: string, options?: Record<string, unknown>) => string

export interface FinanceWord {
  tone: StatusWordTone
  label: string
  /** True for an exception, drawn as a chip; false for a plain word. */
  chip: boolean
}

const METHOD_KEYS: Record<PaymentGateway, string> = {
  cash: 'words.method.cash',
  esewa: 'words.method.esewa',
  khalti: 'words.method.khalti',
  fonepay: 'words.method.fonepay',
  connectips: 'words.method.connectips',
  bank_transfer: 'words.method.bank',
  cheque: 'words.method.cheque',
  stripe: 'words.method.card',
}

/** A payment method by its name ("Fonepay QR", "Bank transfer"); never a glyph. */
export function methodName(gateway: PaymentGateway | string, t: T): string {
  const key = METHOD_KEYS[gateway as PaymentGateway]
  return key ? t(key) : gateway
}

/** More than this many days late is the danger tone (the review's `f-late`). */
const LATE_DANGER_DAYS = 30

/** "12 days late" in warning ink, past 30 days in danger ink; "Not late" when it isn't. */
export function lateWord(days: number | null | undefined, t: T): FinanceWord {
  if (!days || days <= 0) return { tone: 'neutral', label: t('words.notLate'), chip: false }
  return { tone: days > LATE_DANGER_DAYS ? 'danger' : 'warning', label: t('words.daysLate', { count: days }), chip: true }
}

/** Whole days from `dueDate` to the school's `today` (both YYYY-MM-DD); 0 when not yet due. */
export function daysPastDue(dueDate: string | null | undefined, today: string): number {
  if (!dueDate) return 0
  const due = Date.parse(`${dueDate.slice(0, 10)}T00:00:00Z`)
  const now = Date.parse(`${today.slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(due) || Number.isNaN(now)) return 0
  return Math.max(0, Math.round((now - due) / 86_400_000))
}

/**
 * A bill's state. Late is read from the due date and what is left (ED-4: time
 * is dates), so an `issued` bill past its date reads late even before the
 * server's nightly status change.
 */
export function invoiceWord(
  invoice: { status: InvoiceStatus; dueDate?: string | null; amountDue?: number },
  today: string,
  t: T,
): FinanceWord {
  const { status } = invoice
  if (status === 'cancelled') return { tone: 'neutral', label: t('words.invoice.voided'), chip: true }
  if (status === 'written_off') return { tone: 'neutral', label: t('words.invoice.writtenOff'), chip: true }
  if (status === 'draft') return { tone: 'neutral', label: t('words.invoice.draft'), chip: false }
  if (status === 'paid' || (invoice.amountDue !== undefined && invoice.amountDue <= 0)) {
    return { tone: 'success', label: t('words.invoice.paid'), chip: false }
  }
  const late = daysPastDue(invoice.dueDate, today)
  if (status === 'overdue' || late > 0) return lateWord(Math.max(late, 1), t)
  if (status === 'partially_paid') return { tone: 'neutral', label: t('words.invoice.partPaid'), chip: false }
  return { tone: 'neutral', label: t('words.invoice.due'), chip: false }
}

/** A payment's state: nothing to say for an ordinary payment, a chip for a reversal, failure or cheque. */
export function paymentWord(
  payment: Pick<Payment, 'status' | 'gateway' | 'clearance'>,
  t: T,
): FinanceWord | null {
  if (payment.gateway === 'cheque' && payment.clearance === 'bounced') {
    return { tone: 'danger', label: t('words.payment.bounced'), chip: true }
  }
  switch (payment.status) {
    case 'cancelled':
      return { tone: 'neutral', label: t('words.payment.voided'), chip: true }
    case 'refunded':
      return { tone: 'neutral', label: t('words.payment.refunded'), chip: true }
    case 'partially_refunded':
      return { tone: 'neutral', label: t('words.payment.partRefunded'), chip: true }
    case 'failed':
      return { tone: 'danger', label: t('words.payment.failed'), chip: true }
    case 'pending':
    case 'processing':
      return { tone: 'warning', label: t('words.payment.checking'), chip: true }
  }
  if (payment.gateway === 'cheque' && payment.clearance === 'pending') {
    return { tone: 'warning', label: t('words.payment.chequeNotCleared'), chip: true }
  }
  return null
}

/** The Late column's word without "late", which its head already says ("45 days"). */
export function lateDays(days: number, t: T): string {
  return t('words.days', { count: days })
}

/** A receipt's own state, as its record draws it: "Paid" when nothing happened to it. */
export function receiptWord(payment: Pick<Payment, 'status' | 'gateway' | 'clearance'>, t: T): FinanceWord {
  return paymentWord(payment, t) ?? { tone: 'success', label: t('words.invoice.paid'), chip: true }
}

/** A refund's state: done is a plain word, waiting or failed is a chip. */
export function refundWord(status: 'pending' | 'completed' | 'failed' | string, t: T): FinanceWord {
  if (status === 'pending') return { tone: 'warning', label: t('words.refund.waiting'), chip: true }
  if (status === 'failed') return { tone: 'danger', label: t('words.payment.failed'), chip: true }
  return { tone: 'neutral', label: t('words.payment.refunded'), chip: false }
}

/** A payment plan's state: only a cancelled plan is an exception. */
export function planWord(status: string, t: T): FinanceWord {
  switch (status) {
    case 'draft':
      return { tone: 'neutral', label: t('words.invoice.draft'), chip: false }
    case 'active':
      return { tone: 'neutral', label: t('words.plan.active'), chip: false }
    case 'expired':
      return { tone: 'neutral', label: t('words.plan.ended'), chip: false }
    case 'superseded':
      return { tone: 'neutral', label: t('words.plan.replaced'), chip: false }
    case 'cancelled':
      return { tone: 'neutral', label: t('words.plan.cancelled'), chip: true }
    default:
      return { tone: 'neutral', label: status, chip: false }
  }
}
