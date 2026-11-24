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
    expect(f.year).toEqual({ billed: 113200, paid: 20000, owed: 93200, invoices: 5 })
  })

  it('says what to check before taking money', () => {
    expect(f.checks).toEqual(['repeats', 'over60'])
    expect(f.over60).toBe(1)
    expect(accountFigures({ invoices: [], previousDues: 9000, lastPaymentDate: null, balance: 9000, onceFees: new Set(), today: '2026-11-21' }).checks).toEqual(['never_paid'])
  })
})
