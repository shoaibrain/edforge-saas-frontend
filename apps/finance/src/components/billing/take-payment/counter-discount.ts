/**
 * Discounts given at the counter while taking a payment: an amount off one or
 * more fee lines of an invoice being paid, with the reason printed on the
 * receipt. A line's discount is at most what that line charges; an invoice's
 * discounts are at most what is still owed on it. The owed lines are shown
 * and paid net of them, oldest first, as before.
 */
import type { Invoice } from '@edforge/types'
import { roundMoney } from '../../../utils/amount'
import type { OwedLine } from './pay-model'

export interface DiscountItem {
  id: string
  description: string
  /** What the line charges now, after any discount it was billed with. */
  total: number
}

export interface InvoiceDiscount {
  /** Line item id → amount off. */
  byItem: Readonly<Record<string, number>>
  reason: string
}

export type Discounts = ReadonlyMap<string, InvoiceDiscount>

export const REASON_MIN = 3
export const REASON_MAX = 200

export function discountItems(inv: Pick<Invoice, 'lineItems'>): DiscountItem[] {
  return (inv.lineItems ?? []).filter((i) => i.id && i.total > 0).map((i) => ({ id: i.id, description: i.description, total: roundMoney(i.total) }))
}

export function discountTotal(d: InvoiceDiscount | undefined): number {
  if (!d) return 0
  return roundMoney(Object.values(d.byItem).reduce((n, v) => n + (v > 0 ? v : 0), 0))
}

export type DiscountProblem = { kind: 'item'; itemId: string; max: number } | { kind: 'owed'; max: number } | { kind: 'reason' }

/** Why this invoice's discount cannot go out as typed, or null when it can (or there is none). */
export function discountProblem(owed: number, items: readonly DiscountItem[], d: InvoiceDiscount | undefined): DiscountProblem | null {
  const total = discountTotal(d)
  if (!d || total <= 0) return null
  for (const item of items) {
    const v = d.byItem[item.id] ?? 0
    if (v > item.total) return { kind: 'item', itemId: item.id, max: item.total }
  }
  if (total > roundMoney(owed)) return { kind: 'owed', max: roundMoney(owed) }
  if (d.reason.trim().length < REASON_MIN) return { kind: 'reason' }
  return null
}

/** The owed lines with each invoice's discount taken off what is owed; `gross` keeps the amount before it. */
export function withDiscounts(lines: readonly OwedLine[], discounts: Discounts): OwedLine[] {
  return lines.map((l) => {
    const off = l.invoiceId ? discountTotal(discounts.get(l.invoiceId)) : 0
    if (off <= 0) return l
    return { ...l, gross: l.owed, discount: Math.min(off, l.owed), owed: roundMoney(Math.max(0, l.owed - off)) }
  })
}

export interface DiscountLine {
  lineItemId: string
  amount: number
}

/** What an invoice's application carries to the server: the lines and one reason. */
export function discountPayload(d: InvoiceDiscount | undefined): { discounts: DiscountLine[]; discountReason: string } | null {
  if (!d || discountTotal(d) <= 0) return null
  const discounts = Object.entries(d.byItem)
    .filter(([, v]) => v > 0)
    .map(([lineItemId, amount]) => ({ lineItemId, amount: roundMoney(amount) }))
  return { discounts, discountReason: d.reason.trim() }
}

export function hasDiscounts(discounts: Discounts): boolean {
  return [...discounts.values()].some((d) => discountTotal(d) > 0)
}
