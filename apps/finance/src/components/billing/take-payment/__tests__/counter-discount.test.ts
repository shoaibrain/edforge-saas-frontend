import { describe, it, expect } from 'vitest'
import type { Invoice } from '@edforge/types'
import { allocate, owedLines, requestsFor, type Child } from '../pay-model'
import { discountItems, discountPayload, discountProblem, discountTotal, withDiscounts, type InvoiceDiscount } from '../counter-discount'

const items = [
  { id: 'l1', description: 'Tuition', total: 8000 },
  { id: 'l2', description: 'Computer Lab', total: 2000 },
  { id: 'l3', description: 'Transport', total: 900 },
]
const inv = (id: string, studentId: string, due: string, owed: number, extra: Partial<Invoice> = {}): Invoice =>
  ({ id, invoiceNumber: `INV-${id}`, studentId, status: 'issued', dueDate: due, amountDue: owed, amountPaid: 0, grandTotal: 10900, issuedDate: due, lineItems: items.map((i) => ({ ...i, feeStructureId: i.id })), ...extra }) as unknown as Invoice
const child: Child = { studentId: 's', name: 'Aadarsh', invoices: [inv('old', 's', '2026-10-01', 900), inv('new', 's', '2026-12-21', 10900)], openingBalance: 0 }
const lines = owedLines([child], new Set(), '2026-11-21', (i) => i.invoiceNumber)
const d = (byItem: Record<string, number>, reason = 'Sibling concession'): InvoiceDiscount => ({ byItem, reason })

describe('discount rules', () => {
  it('offers the fee lines that still charge something', () => {
    expect(discountItems({ lineItems: [...items, { id: 'z', description: 'Waived', total: 0 }] as never }).map((i) => i.id)).toEqual(['l1', 'l2', 'l3'])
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
