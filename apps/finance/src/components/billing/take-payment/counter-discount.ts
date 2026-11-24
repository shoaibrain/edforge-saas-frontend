/**
 * Discounts given at the counter while taking a payment: an amount off one or
 * more fee lines of an invoice being paid, with the reason printed on the
 * receipt. A line's discount is at most what it charges before tax; tax is
 * recomputed on what is left, so an invoice drops by its reduction, tax
 * included, and that reduction is at most what is still owed on it. The owed
 * lines are shown and paid net of it, oldest first, as before.
 */
import type { Invoice } from '@edforge/types'
import { roundMoney } from '../../../utils/amount'
import type { OwedLine } from './pay-model'

export interface DiscountItem {
  id: string
  description: string
  /** What the line charges now, tax included, after any discount it was billed with. */
  total: number
  /** The most it can take off, before tax: `round2(amount × quantity) − discount` (the server's cap). */
  max: number
  taxRate: number
}

export interface InvoiceDiscount {
  /** Line item id → amount off. */
  byItem: Readonly<Record<string, number>>
  reason: string
}

export type Discounts = ReadonlyMap<string, InvoiceDiscount>

export const REASON_MIN = 3
export const REASON_MAX = 200

/**
 * The lines a counter discount can go on: fee-structure lines only. Custom lines and lines priced
 * by a family agreement are refused by the server (DISCOUNT_LINE_NOT_ELIGIBLE).
 */
export function discountItems(inv: Pick<Invoice, 'lineItems'>): DiscountItem[] {
  return (inv.lineItems ?? [])
    .filter((i) => i.id && i.feeStructureId && !i.isCustom && !i.agreementId)
    .map((i) => ({
      id: i.id,
      description: i.description,
      total: roundMoney(i.total),
      max: roundMoney(roundMoney((i.amount ?? 0) * (i.quantity ?? 1)) - (i.discount ?? 0)),
      taxRate: i.taxRate ?? 0,
    }))
    .filter((i) => i.max > 0)
}

export function discountTotal(d: InvoiceDiscount | undefined): number {
  if (!d) return 0
  return roundMoney(Object.values(d.byItem).reduce((n, v) => n + (v > 0 ? v : 0), 0))
}

const lineTax = (x: number, taxRate: number) => (x > 0 ? roundMoney((x * taxRate) / 100) : 0)

/** What a discount of `amount` takes off the invoice for one line, tax included (backend `planCounterDiscount`). */
export function lineReduction(item: Pick<DiscountItem, 'max' | 'taxRate'>, amount: number): number {
  if (!(amount > 0)) return 0
  const before = item.max
  const after = roundMoney(before - amount)
  return roundMoney(before + lineTax(before, item.taxRate) - (after + lineTax(after, item.taxRate)))
}

/** What an invoice's discounts take off it, tax included. */
export function invoiceReduction(items: readonly DiscountItem[], d: InvoiceDiscount | undefined): number {
  if (!d) return 0
  return roundMoney(items.reduce((n, item) => n + lineReduction(item, d.byItem[item.id] ?? 0), 0))
}

export type DiscountProblem = { kind: 'item'; itemId: string; max: number } | { kind: 'owed'; max: number } | { kind: 'reason' }

/** Why this invoice's discount cannot go out as typed, or null when it can (or there is none). */
export function discountProblem(owed: number, items: readonly DiscountItem[], d: InvoiceDiscount | undefined): DiscountProblem | null {
  const total = discountTotal(d)
  if (!d || total <= 0) return null
  for (const item of items) {
    const v = d.byItem[item.id] ?? 0
    if (v > item.max) return { kind: 'item', itemId: item.id, max: item.max }
  }
  // DISCOUNT_EXCEEDS_AMOUNT_DUE compares the invoice's reduction, tax included, with what is due.
  if (invoiceReduction(items, d) > roundMoney(owed)) return { kind: 'owed', max: roundMoney(owed) }
  if (d.reason.trim().length < REASON_MIN) return { kind: 'reason' }
  return null
}

/** The owed lines with each invoice's reduction taken off what is owed; `gross` keeps the amount before it. */
export function withDiscounts(lines: readonly OwedLine[], discounts: Discounts): OwedLine[] {
  return lines.map((l) => {
    const off = l.invoiceId ? invoiceReduction(l.items ?? [], discounts.get(l.invoiceId)) : 0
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

/** A refused counter discount, read from the error envelope `{ code, message, params }`. */
export interface DiscountRefusal {
  message: string
  invoiceId?: string
  /** COUNTER_DISCOUNTS_DISABLED: hide the control. */
  disabled: boolean
  /** CONCURRENT_UPDATE: the invoice changed; reload it before trying again. */
  reload: boolean
}

const REFUSAL_KEYS: Readonly<Record<string, string>> = {
  DISCOUNT_LINE_NOT_FOUND: 'lineNotFound',
  DISCOUNT_LINE_NOT_ELIGIBLE: 'lineNotEligible',
  DISCOUNT_EXCEEDS_LINE: 'exceedsLine',
  DISCOUNT_EXCEEDS_AMOUNT_DUE: 'exceedsDue',
  INVOICE_NOT_DISCOUNTABLE: 'notDiscountable',
  APPROVER_REQUIRED: 'approver',
  COUNTER_DISCOUNTS_DISABLED: 'disabled',
  IDEMPOTENCY_KEY_REUSED: 'keyReused',
  CONCURRENT_UPDATE: 'concurrent',
}

/** The copy for a counter-discount refusal, pointing at its invoice and fee line, or null for any other error. */
export function discountRefusal(
  err: unknown,
  lines: readonly OwedLine[],
  t: (key: string, o?: Record<string, unknown>) => string,
  money: (n: number) => string,
): DiscountRefusal | null {
  const data = (err as { response?: { data?: { code?: unknown; params?: Record<string, unknown> } } } | null)?.response?.data
  const code = typeof data?.code === 'string' ? data.code : undefined
  const key = code ? REFUSAL_KEYS[code] : undefined
  if (!key) return null
  const params = data?.params ?? {}
  const invoiceId = typeof params.invoiceId === 'string' ? params.invoiceId : undefined
  const line = invoiceId ? lines.find((l) => l.invoiceId === invoiceId) : undefined
  const item = typeof params.lineItemId === 'string' ? line?.items?.find((i) => i.id === params.lineItemId) : undefined
  const max = typeof params.max === 'number' ? money(params.max) : ''
  return {
    message: t(`takePayment.discount.refusal.${key}`, { invoice: line?.invoiceNumber ?? '', fee: item?.description ?? '', max }),
    invoiceId,
    disabled: code === 'COUNTER_DISCOUNTS_DISABLED',
    reload: code === 'CONCURRENT_UPDATE',
  }
}

/** What the server says came off, tax included, across the payments just recorded. */
export function recordedReduction(payments: ReadonlyArray<{ discounts?: ReadonlyArray<{ reduction: number }> }>): number {
  return roundMoney(payments.reduce((n, p) => n + (p.discounts ?? []).reduce((m, d) => m + d.reduction, 0), 0))
}
