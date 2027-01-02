/**
 * Refunds sent and not yet answered, kept for the tab: closing the sheet, or
 * reloading, must not give the same refund a new idempotency key. The server
 * then posts it once, or refuses the key if the words changed.
 */
export interface SentRefund {
  amount: number
  mode: string
  /** The bills it was for, when the request named them. */
  bills?: string
  key: string
  /** The completed refunds on the payment when it was sent. */
  before: string[]
}

const storageKey = (paymentId: string) => `finance.refund-sent.${paymentId}`

/** Held here only when the tab's storage can't be written: a second press must still find its key. */
const unwritten = new Map<string, SentRefund[]>()

export function sentRefunds(paymentId: string): SentRefund[] {
  const held = unwritten.get(paymentId)
  if (held) return held
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(storageKey(paymentId)) ?? '[]')
    return Array.isArray(stored) ? (stored as SentRefund[]) : []
  } catch {
    return []
  }
}

export function keepSentRefunds(paymentId: string, refunds: SentRefund[]): void {
  try {
    if (refunds.length) sessionStorage.setItem(storageKey(paymentId), JSON.stringify(refunds))
    else sessionStorage.removeItem(storageKey(paymentId))
    unwritten.delete(paymentId)
  } catch {
    unwritten.set(paymentId, refunds)
  }
}
