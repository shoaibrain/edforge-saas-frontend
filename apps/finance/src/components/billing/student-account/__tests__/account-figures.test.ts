import { describe, it, expect } from 'vitest'
import type { Invoice } from '@edforge/types'
import { invoiceLabel, openInvoicesOf, owedBreakdown, owedItems, previousBalanceOf } from '../account-figures'

function invoice(overrides: Partial<Invoice>): Invoice {
  return {
    id: 'inv',
    invoiceNumber: 'INV-1',
    studentAccountId: 'acc',
    studentId: 'stu',
    studentName: 'Aarohi Jaiswal',
    schoolId: 'school-a',
    schoolName: 'School',
    academicYear: '2083',
    lineItems: [],
    subtotal: 0,
    taxTotal: 0,
    discountTotal: 0,
    grandTotal: 0,
    amountPaid: 0,
    amountDue: 0,
    status: 'issued',
    dueDate: '2026-12-12',
    ...overrides,
  } as Invoice
}

const NOW = new Date('2026-11-12T10:00:00Z')

describe('what a student owes', () => {
  const invoices = [
    invoice({ id: 'later', invoiceNumber: 'INV-0046', dueDate: '2026-12-12', grandTotal: 4000, amountDue: 4000 }),
    invoice({ id: 'draft', status: 'draft', amountDue: 2000 }),
    invoice({ id: 'paid', status: 'paid', amountDue: 0 }),
    invoice({ id: 'other-school', schoolId: 'school-b', amountDue: 900 }),
    invoice({ id: 'old', invoiceNumber: 'INV-0029', dueDate: '2026-06-11', grandTotal: 20000, amountPaid: 500, amountDue: 19500, status: 'overdue' }),
    invoice({ id: 'part', invoiceNumber: 'INV-0045', dueDate: '2026-12-12', grandTotal: 4000, amountPaid: 1, amountDue: 3999, status: 'partially_paid' }),
  ]
  const previous = { remaining: 2000, amount: 2000, asOf: '2026-10-29' }

  it('keeps payable invoices at this school, oldest due first', () => {
    expect(openInvoicesOf(invoices, 'school-a').map((i) => i.id)).toEqual(['old', 'part', 'later'])
  })

  it('lists previous dues first, then invoices oldest first: the order Take a payment fills them', () => {
    const items = owedItems(openInvoicesOf(invoices, 'school-a'), previous, NOW)
    expect(items.map((i) => i.key)).toEqual(['previous-balance', 'old', 'part', 'later'])
    expect(items.map((i) => i.state)).toEqual(['due', 'late', 'part', 'due'])
    expect(items[1].daysLate).toBe(154)
  })

  it('splits the total into overdue, not yet due and previous balance', () => {
    expect(owedBreakdown(openInvoicesOf(invoices, 'school-a'), previous, NOW)).toEqual({
      total: 29499,
      overdue: 19500,
      overdueCount: 1,
      oldestDaysLate: 154,
      notYetDue: 7999,
      previous: 2000,
      invoiceCount: 3,
    })
  })

  it('reads the previous balance as Record Payment does, and none when it was never set', () => {
    expect(previousBalanceOf({ openingBalance: 5000, openingBalanceRemaining: 0 })).toMatchObject({ remaining: 0, amount: 5000 })
    expect(previousBalanceOf({ openingBalance: 5000 })).toMatchObject({ remaining: 0 })
    expect(previousBalanceOf({})).toBeNull()
  })

  it('labels an invoice by its period and first two fees', () => {
    const lines = ['Tuition Fee', 'Bus Fee', 'Exam Fee'].map((description) => ({ description }))
    expect(invoiceLabel(invoice({ billingPeriod: 'First Term', lineItems: lines as Invoice['lineItems'] }))).toBe(
      'First Term · Tuition Fee, Bus Fee +1',
    )
  })
})
