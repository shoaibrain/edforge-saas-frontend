import { describe, it, expect } from 'vitest'
import type { Invoice } from '@edforge/types'
import { allocate, owedLines, requestsFor, type Child } from '../pay-model'
import { discountItems, discountPayload, discountProblem, discountRefusal, discountTotal, invoiceReduction, lineReduction, recordedReduction, withDiscounts, type InvoiceDiscount } from '../counter-discount'

const items = [
  { id: 'l1', description: 'Tuition', total: 8000, max: 8000, taxRate: 0 },
  { id: 'l2', description: 'Computer Lab', total: 2000, max: 2000, taxRate: 0 },
  { id: 'l3', description: 'Transport', total: 900, max: 900, taxRate: 0 },
]
const billed = (i: (typeof items)[number]) => ({ id: i.id, description: i.description, total: i.total, amount: i.total, quantity: 1, discount: 0, taxRate: 0, taxAmount: 0, feeStructureId: i.id })
const inv = (id: string, studentId: string, due: string, owed: number, extra: Partial<Invoice> = {}): Invoice =>
  ({ id, invoiceNumber: `INV-${id}`, studentId, status: 'issued', dueDate: due, amountDue: owed, amountPaid: 0, grandTotal: 10900, issuedDate: due, lineItems: items.map(billed), ...extra }) as unknown as Invoice
const child: Child = { studentId: 's', name: 'Aadarsh', invoices: [inv('old', 's', '2026-10-01', 900), inv('new', 's', '2026-12-21', 10900)], openingBalance: 0 }
const lines = owedLines([child], new Set(), '2026-11-21', (i) => i.invoiceNumber)
const d = (byItem: Record<string, number>, reason = 'Sibling concession'): InvoiceDiscount => ({ byItem, reason })

describe('discount rules', () => {
  it('offers only fee-structure lines that still have something to take off', () => {
    const lineItems = [
      ...items.map(billed),
      { ...billed(items[0]!), id: 'z', amount: 500, discount: 500 },
      { ...billed(items[0]!), id: 'custom', isCustom: true },
      { ...billed(items[0]!), id: 'agreement', agreementId: 'ag-1' },
      { ...billed(items[0]!), id: 'nofee', feeStructureId: '' },
    ]
    expect(discountItems({ lineItems } as never).map((i) => i.id)).toEqual(['l1', 'l2', 'l3'])
  })

  it('sums the amounts off, ignoring blanks', () => {
    expect(discountTotal(d({ l1: 500, l2: 0, l3: 250.5 }))).toBe(750.5)
    expect(discountTotal(undefined)).toBe(0)
  })

  it('refuses more off a line than it charges, more than is owed, or no reason', () => {
    expect(discountProblem(10900, items, d({ l2: 2500 }))).toEqual({ kind: 'item', itemId: 'l2', max: 2000 })
    expect(discountProblem(1000, items, d({ l1: 1500 }))).toEqual({ kind: 'owed', max: 1000 })
    expect(discountProblem(10900, items, d({ l1: 500 }, ' a '))).toEqual({ kind: 'reason' })
    expect(discountProblem(10900, items, d({ l1: 500 }))).toBeNull()
    expect(discountProblem(10900, items, d({}, ''))).toBeNull()
  })

  it('shows and pays the invoice net of its discount, keeping what it was', () => {
    const net = withDiscounts(lines, new Map([['new', d({ l1: 1000, l2: 500 })]]))
    const row = net.find((l) => l.key === 'new')!
    expect(row).toMatchObject({ owed: 9400, gross: 10900, discount: 1500 })
    expect(net.find((l) => l.key === 'old')).toEqual(lines.find((l) => l.key === 'old'))
    const a = allocate(net, new Set(['old', 'new']), 20000, 'cash')
    expect(a.toCollect).toBe(10300)
    expect(a.paying.get('new')).toBe(9400)
  })
})

describe('requests with discounts', () => {
  it('sends the discount lines and reason on the invoice they belong to', () => {
    const discounts = new Map([['new', d({ l1: 1000, l2: 0 })]])
    const net = withDiscounts(lines, discounts)
    const a = allocate(net, new Set(['old', 'new']), 10800, 'cash')
    const [req] = requestsFor(net, a.paying, discounts)
    expect(req).toEqual({
      amount: 10800,
      applications: [
        { invoiceId: 'old', amount: 900 },
        { invoiceId: 'new', amount: 9900, discounts: [{ lineItemId: 'l1', amount: 1000 }], discountReason: 'Sibling concession' },
      ],
    })
  })

  it('uses the one-invoice shape when only one invoice is paid', () => {
    const discounts = new Map([['new', d({ l3: 900 })]])
    const net = withDiscounts(lines, discounts)
    const a = allocate(net, new Set(['new']), 10000, 'cash')
    expect(requestsFor(net, a.paying, discounts)).toEqual([{ invoiceId: 'new', amount: 10000, discounts: [{ lineItemId: 'l3', amount: 900 }], discountReason: 'Sibling concession' }])
  })

  it('keeps an invoice the discount clears even when no money goes to it', () => {
    const discounts = new Map([['old', d({ l3: 900 }, 'Transport not used this month')]])
    const net = withDiscounts(lines, discounts)
    const a = allocate(net, new Set(['old', 'new']), 5000, 'cash')
    expect(a.paying.get('old') ?? 0).toBe(0)
    const [req] = requestsFor(net, a.paying, discounts)
    expect('applications' in req! && req.applications).toEqual([
      { invoiceId: 'old', amount: 0, discounts: [{ lineItemId: 'l3', amount: 900 }], discountReason: 'Transport not used this month' },
      { invoiceId: 'new', amount: 5000 },
    ])
  })

  it('sends nothing extra without a discount', () => {
    expect(discountPayload(d({ l1: 0 }))).toBeNull()
  })
})

/**
 * Shared fixtures: the backend's `planCounterDiscount` numbers (finance
 * counter-discount.ts) run through this page's maths.
 *   cap        = round2(amount × quantity) − discount
 *   tax(x)     = x > 0 ? round2(x × taxRate / 100) : 0
 *   reduction  = (before + tax(before)) − (after + tax(after))
 */
describe('matches the backend counter-discount maths', () => {
  const line = (id: string, amount: number, quantity: number, discount: number, taxRate: number) => {
    const net = Math.round(amount * quantity * 100) / 100 - discount
    const tax = net > 0 ? Math.round(net * taxRate) / 100 : 0
    return { id, description: id, amount, quantity, discount, taxRate, taxAmount: tax, total: net + tax, feeStructureId: `fs-${id}` }
  }
  const one = (l: ReturnType<typeof line>) => discountItems({ lineItems: [l] } as never)[0]!

  it('an untaxed line drops by the discount', () => {
    const it0 = one(line('a', 1000, 1, 0, 0))
    expect(it0.max).toBe(1000)
    expect(lineReduction(it0, 200)).toBe(200)
  })

  it('a taxed line with quantity > 1 drops by the discount plus its tax', () => {
    const it0 = one(line('b', 500, 3, 0, 13))
    expect(it0.max).toBe(1500)
    // before 1500 + 195 tax; after 1200 + 156 tax → 339
    expect(lineReduction(it0, 300)).toBe(339)
  })

  it('a line billed with a discount is capped at what is left before tax', () => {
    const it0 = one(line('c', 2000, 1, 500, 0))
    expect(it0.max).toBe(1500)
    expect(discountProblem(5000, [it0], d({ c: 1600 }))).toEqual({ kind: 'item', itemId: 'c', max: 1500 })
    expect(lineReduction(it0, 1500)).toBe(1500)
  })

  it('two discounted lines on one invoice add up, and the total is checked against what is due', () => {
    const list = discountItems({ lineItems: [line('a', 1000, 1, 0, 0), line('b', 500, 3, 0, 13)] } as never)
    expect(invoiceReduction(list, d({ a: 200, b: 300 }))).toBe(539)
    expect(discountProblem(500, list, d({ a: 200, b: 300 }))).toEqual({ kind: 'owed', max: 500 })
    expect(discountProblem(539, list, d({ a: 200, b: 300 }))).toBeNull()
  })

  it('an invoice its discount clears goes as an applications entry with amount 0, even alone', () => {
    const discounts = new Map([['old', d({ l3: 900 }, 'Transport not used this month')]])
    const net = withDiscounts(lines, discounts)
    const a = allocate(net, new Set(['old']), 0, 'cash')
    expect(requestsFor(net, a.paying, discounts)).toEqual([
      { amount: 0, applications: [{ invoiceId: 'old', amount: 0, discounts: [{ lineItemId: 'l3', amount: 900 }], discountReason: 'Transport not used this month' }] },
    ])
  })
})

describe('counter-discount refusals at the wire shape', () => {
  const t = (key: string, o?: Record<string, unknown>) => `${key}${o ? ' ' + JSON.stringify(o) : ''}`
  const money = (n: number) => `NPR ${n}`
  const wire = (status: number, code: string, params: Record<string, unknown> = {}) => ({ response: { status, data: { statusCode: status, errorCode: 'BAD_REQUEST', code, message: 'm', params } } })

  it('points DISCOUNT_EXCEEDS_LINE at its invoice and fee, with the cap', () => {
    const r = discountRefusal(wire(400, 'DISCOUNT_EXCEEDS_LINE', { invoiceId: 'new', lineItemId: 'l2', max: 2000 }), lines, t, money)
    expect(r).toMatchObject({ invoiceId: 'new', disabled: false, reload: false })
    expect(r?.message).toBe('takePayment.discount.refusal.exceedsLine {"invoice":"INV-new","fee":"Computer Lab","max":"NPR 2000"}')
  })

  it('hides the control on COUNTER_DISCOUNTS_DISABLED and reloads on CONCURRENT_UPDATE', () => {
    expect(discountRefusal(wire(404, 'COUNTER_DISCOUNTS_DISABLED'), lines, t, money)?.disabled).toBe(true)
    expect(discountRefusal(wire(409, 'CONCURRENT_UPDATE', { invoiceId: 'old' }), lines, t, money)?.reload).toBe(true)
    expect(discountRefusal(wire(403, 'APPROVER_REQUIRED'), lines, t, money)?.message).toContain('refusal.approver')
    expect(discountRefusal(wire(400, 'SOMETHING_ELSE'), lines, t, money)).toBeNull()
  })

  it('reads the server reduction from the recorded payments', () => {
    expect(recordedReduction([{ discounts: [{ reduction: 339 }, { reduction: 200 }] }, {}])).toBe(539)
  })
})
