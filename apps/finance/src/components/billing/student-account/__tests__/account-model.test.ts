import { describe, it, expect } from 'vitest'
import type { Invoice } from '@edforge/types'
import { accountFigures } from '../account-model'

const inv = (id: string, due: string, total: number, paid: number, extra: Partial<Invoice> = {}) =>
  ({ id, invoiceNumber: id, studentId: 'aahil', status: paid >= total ? 'paid' : 'overdue', dueDate: due, grandTotal: total, amountPaid: paid, amountDue: total - paid, academicYear: '2083', lineItems: [{ feeStructureId: 'adm' }], billingPeriod: id, ...extra }) as unknown as Invoice

describe('accountFigures', () => {
  // Aahil: Admission Fee billed five times; 93,200 owed.
  const invoices = [
    inv('a1', '2026-05-15', 20000, 0),
    inv('a2', '2026-10-05', 20000, 0),
    inv('a3', '2026-10-05', 20000, 0),
    inv('a4', '2026-10-05', 33200, 0),
    inv('a5', '2026-10-05', 20000, 20000),
    inv('old', '2025-05-01', 5000, 5000, { academicYear: '2082', lineItems: [] }),
  ]
  const f = accountFigures({ invoices, previousDues: 0, lastPaymentDate: '2026-11-20', balance: 93200, yearName: '2083', onceFees: new Set(['adm']), today: '2026-11-21' })

  it('ages what is owed and counts the extra copies of a once-a-year fee', () => {
    expect(f.age).toMatchObject({ d31_60: 73200, d60plus: 20000, late: 93200 })
    expect(f.repeats.count).toBe(4)
  })

  it('sets this year billed against collected, leaving other years out', () => {
    expect(f.year).toEqual({ billed: 113200, paid: 20000, invoices: 5 })
  })

  it('takes a credit off what was billed, and counts only what was paid on a written-off bill', () => {
    const credited = inv('c', '2026-10-05', 1000, 200, { amountCredited: 100, amountDue: 700 })
    const writtenOff = inv('w', '2026-10-05', 500, 50, { status: 'written_off', amountDue: 0 })
    const r = accountFigures({ invoices: [credited, writtenOff], previousDues: 0, lastPaymentDate: '2026-11-20', balance: 700, yearName: '2083', onceFees: new Set(), today: '2026-11-21' })
    expect(r.year).toEqual({ billed: 950, paid: 250, invoices: 2 })
    expect(r.age.total).toBe(700)
  })

  it('says what to check before taking money', () => {
    expect(f.checks).toEqual(['repeats', 'over60'])
    expect(f.over60).toBe(1)
    expect(accountFigures({ invoices: [], previousDues: 9000, lastPaymentDate: null, balance: 9000, onceFees: new Set(), today: '2026-11-21' }).checks).toEqual(['never_paid'])
  })
})
