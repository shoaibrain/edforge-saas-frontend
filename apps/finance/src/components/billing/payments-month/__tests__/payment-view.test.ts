import { describe, it, expect } from 'vitest'
import type { Payment } from '@edforge/types'
import { yearMonths } from '../../../../lib/finance'
import { buildPaymentsView, paymentTwins } from '../payment-view'

const pay = (o: Partial<Payment>): Payment =>
  ({ id: 'p', schoolId: 's', currency: 'NPR', gateway: 'cash', status: 'completed', amount: 100, paidAt: '2026-06-01T04:00:00Z', createdAt: '2026-06-01T04:00:00Z', refunds: [], invoiceId: 'inv-1', ...o }) as Payment

const months = yearMonths('2026-04-14', 'bs')
const build = (payments: Payment[], search = {}) =>
  buildPaymentsView({ payments, months, search, calendar: 'bs', timeZone: 'Asia/Kathmandu', schoolToday: '2026-06-01', twins: paymentTwins(payments), matches: (p, q) => (p.receiptNumber ?? '').toLowerCase().includes(q) })

describe('buildPaymentsView', () => {
  const rows = [
    pay({ id: 'c1', receiptNumber: 'R1', amount: 500 }),
    pay({ id: 'b1', receiptNumber: 'R2', gateway: 'bank_transfer', amount: 1000, invoiceId: 'inv-2' }),
    pay({ id: 'v1', receiptNumber: 'R3', status: 'cancelled', metadata: { voidedAt: '2026-06-01T05:00:00Z' }, amount: 300, invoiceId: 'inv-3' }),
  ]

  it('counts methods in scope and keeps voided money out of the totals', () => {
    const v = build(rows)
    expect(v.methods).toMatchObject({ all: 3, cash: 2, bank_transfer: 1 })
    expect(v.year.kept).toBe(1500)
    expect(v.voided).toBe(1)
  })

  it("the year adds up the year's months, not every payment the school has", () => {
    const v = build([...rows, pay({ id: 'old', receiptNumber: 'R0', amount: 7000, paidAt: '2025-06-01T04:00:00Z', createdAt: '2025-06-01T04:00:00Z' })])
    expect(v.year).toMatchObject({ kept: 1500, count: 2, cash: 500, bank_transfer: 1000 })
  })

  it('a method narrows the rows but not the chip counts', () => {
    const v = build(rows, { method: 'bank_transfer' })
    expect(v.rowCount).toBe(1)
    expect(v.methods.all).toBe(3)
  })

  it('today counts received payments and the non-cash part', () => {
    const v = build(rows)
    expect(v.todayCount).toBe(2)
    expect(v.todayOtherMethods).toBe(1000)
  })

  it('a picked month scopes the rows; a month with none is empty', () => {
    const later = months[5]!
    expect(build(rows, { month: `${later.year}-${String(later.month).padStart(2, '0')}` }).rowCount).toBe(0)
  })

  it('a search finds a receipt in any month, not just the picked one', () => {
    const later = months[5]!
    const v = build(rows, { month: `${later.year}-${String(later.month).padStart(2, '0')}`, q: 'r2' })
    expect(v.searching).toBe(true)
    expect(v.rowCount).toBe(1)
    expect(v.days[0]!.payments[0]!.id).toBe('b1')
  })

  it('flags a same-invoice same-amount pair within minutes as one twin pair', () => {
    const twins = [pay({ id: 'a' }), pay({ id: 'b', paidAt: '2026-06-01T04:05:00Z' })]
    const v = build(twins, { flag: 'twice' })
    expect(v.twicePairs).toBe(1)
    expect(v.rowCount).toBe(2)
  })

  it('largest sorts each day by amount', () => {
    const v = build(rows, { sort: 'largest' })
    expect(v.days[0]!.payments.map((p) => p.id)).toEqual(['b1', 'c1', 'v1'])
  })
})
