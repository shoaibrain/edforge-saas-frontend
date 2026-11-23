/**
 * Paying: spread money over owed rows, oldest first, and shape what is sent.
 *
 * The amount sent is always the sum applied to invoices and balances, never
 * the cash handed over: cash beyond what is owed is change to give back,
 * shown and not sent; other methods cannot pay more than is owed.
 */
import { roundMoney } from '../../utils/amount'
import type { PaymentMethod } from './payments'

export interface OwedRow {
  key: string
  owed: number
  dueDate: string
  /** Tie-break after the due date, e.g. the invoice number. */
  order: string
}

/** Oldest due first: earliest due date, then `order`. */
export function oldestFirst<R extends OwedRow>(rows: readonly R[]): R[] {
  return [...rows].sort((a, b) => (a.dueDate === b.dueDate ? a.order.localeCompare(b.order) : a.dueDate < b.dueDate ? -1 : 1))
}

/** How much of `amount` each row takes, oldest first. Rows left at 0 are included. */
export function spreadOldestFirst(rows: readonly OwedRow[], amount: number): Map<string, number> {
  const out = new Map<string, number>()
  let left = roundMoney(Math.max(0, amount))
  for (const row of oldestFirst(rows)) {
    const take = roundMoney(Math.min(row.owed, left))
    out.set(row.key, take)
    left = roundMoney(left - take)
  }
  return out
}

export interface TenderResult {
  /** Applied to rows: what is sent as the payment amount. */
  applied: number
  /** Cash to hand back. Always 0 for other methods. */
  change: number
  /** More than is owed by a method that cannot give change: Record is blocked. */
  overpaid: boolean
}

export function tender(received: number, owed: number, method: PaymentMethod): TenderResult {
  const r = roundMoney(Math.max(0, received))
  const o = roundMoney(Math.max(0, owed))
  const applied = Math.min(r, o)
  const extra = roundMoney(r - applied)
  if (method === 'cash') return { applied, change: extra, overpaid: false }
  return { applied, change: 0, overpaid: extra > 0 }
}

export type PaymentEntry =
  /** `keep`: send it even with nothing paid (a counter discount clears it). */
  | { kind: 'invoice'; invoiceId: string; amount: number; keep?: boolean }
  | { kind: 'opening_balance'; studentId: string; amount: number }

/** Counter discount on one invoice: amounts off its fee lines, and why. */
export interface DiscountFields {
  discounts?: Array<{ lineItemId: string; amount: number }>
  discountReason?: string
}

export type PaymentRequest =
  | ({ invoiceId: string; amount: number } & DiscountFields)
  | {
      applications: Array<({ invoiceId: string; amount: number } & DiscountFields) | { targetType: 'opening_balance'; studentId: string; amount: number }>
      amount: number
    }

export const MAX_ENTRIES_PER_REQUEST = 20

/**
 * The requests one Record sends, in order. Entries with nothing paid are
 * dropped. One invoice alone uses the `invoiceId` shape; any other set of up
 * to 20 entries (opening balances included) uses `applications`; more go in
 * chunks of 20, and a chunk holding a single invoice uses `invoiceId`.
 * Invoice entries go first and carry no `targetType`, as the server reads
 * them; earlier balances follow. Each request needs its own idempotency key.
 */
export function planRequests(entries: readonly PaymentEntry[]): PaymentRequest[] {
  // The server settles invoice debt before earlier balances: every invoice entry comes first.
  const positive = entries.filter((e) => roundMoney(e.amount) > 0 || (e.kind === 'invoice' && e.keep))
  const paid = [...positive.filter((e) => e.kind === 'invoice'), ...positive.filter((e) => e.kind !== 'invoice')]
  const chunks: PaymentEntry[][] = []
  for (let i = 0; i < paid.length; i += MAX_ENTRIES_PER_REQUEST) chunks.push(paid.slice(i, i + MAX_ENTRIES_PER_REQUEST))
  return chunks.map((chunk) => {
    const amount = roundMoney(chunk.reduce((n, e) => n + e.amount, 0))
    const only = chunk[0]
    // An invoice its counter discount clears goes as an `applications` entry with amount 0:
    // the server refuses a single-invoice body that leaves nothing due.
    const clearedByDiscount = !!only && only.kind === 'invoice' && !!only.keep && roundMoney(only.amount) === 0
    if (chunk.length === 1 && only && only.kind === 'invoice' && !clearedByDiscount) return { invoiceId: only.invoiceId, amount }
    return {
      amount,
      applications: chunk.map((e) =>
        e.kind === 'invoice'
          ? { invoiceId: e.invoiceId, amount: roundMoney(e.amount) }
          : { targetType: 'opening_balance' as const, studentId: e.studentId, amount: roundMoney(e.amount) },
      ),
    }
  })
}
