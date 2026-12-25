import { describe, expect, it } from 'vitest'
import type { Invoice, Payment } from '@edforge/types'
import { childFeesOf, familyOwedOf, paidOn, receiptsOf } from '../model'

const ethan = { studentId: 'a', firstName: 'Ethan', lastName: 'Carter' }
const anna = { studentId: 'b', firstName: 'Anna', lastName: 'Carter' }
const invoice = (id: string, over: Partial<Invoice> = {}) =>
  ({ id, invoiceNumber: id, status: 'issued', amountDue: 4500, amountPaid: 0, dueDate: '2027-01-30', lineItems: [{ id: 'l', description: 'January tuition', total: 4500 }], ...over }) as Invoice

describe('a child’s bills', () => {
  it('shows what is still due, with what was paid and credited taken off as their own lines', () => {
    const fees = childFeesOf(ethan, [
      invoice('one', { status: 'partially_paid', amountPaid: 1000, amountCredited: 200, amountDue: 3300 }),
      invoice('paid', { status: 'paid', amountPaid: 4500, amountDue: 0 }),
      invoice('void', { status: 'cancelled' }),
    ], '2027-02-10')
    expect(fees.total).toBe(3300)
    expect(fees.bills).toHaveLength(1)
    expect(fees.bills[0].lines.map((l) => [l.kind, l.amount])).toEqual([['fee', 4500], ['paid', -1000], ['credit', -200]])
    expect(fees.bills[0].daysLate).toBe(11)
  })
})

describe('the family’s line', () => {
  it('adds what each child owes and names the bill that has waited longest', () => {
    const cards = [
      childFeesOf(anna, [invoice('b1', { amountDue: 350, dueDate: '2027-02-26' })], '2027-02-10'),
      childFeesOf(ethan, [invoice('a1')], '2027-02-10'),
    ]
    const owed = familyOwedOf(cards)!
    expect(owed.total).toBe(4850)
    expect(owed.children.map((c) => c.firstName)).toEqual(['Anna', 'Ethan'])
    expect(owed.first.child.firstName).toBe('Ethan')
  })

  it('is nothing when no child owes', () => {
    expect(familyOwedOf([childFeesOf(ethan, [], '2027-02-10')])).toBeNull()
  })
})

describe('receipts', () => {
  const payment = (id: string, over: Partial<Payment> = {}) =>
    ({ id, receiptNumber: `R-${id}`, amount: 100, paidAt: '2027-01-28T10:00:00Z', gateway: 'cash', status: 'completed', ...over }) as Payment

  it('looks at the bills something was paid on, newest first', () => {
    const bills = [invoice('old', { amountPaid: 1, dueDate: '2026-11-30' }), invoice('none'), invoice('new', { amountPaid: 1 })]
    expect(paidOn(bills, 5).map((i) => i.id)).toEqual(['new', 'old'])
    expect(paidOn(bills, 1).map((i) => i.id)).toEqual(['new'])
  })

  it('draws one receipt for a payment over two children’s bills, and none for a payment that did not go through', () => {
    const rows = receiptsOf([
      { studentId: 'a', payments: [payment('1'), payment('2', { status: 'failed' }), payment('3', { receiptNumber: null })] },
      { studentId: 'b', payments: [payment('1'), payment('4', { paidAt: '2027-02-01T10:00:00Z' })] },
    ])
    expect(rows.map((r) => [r.paymentId, r.studentIds])).toEqual([['4', ['b']], ['1', ['a', 'b']]])
  })
})
