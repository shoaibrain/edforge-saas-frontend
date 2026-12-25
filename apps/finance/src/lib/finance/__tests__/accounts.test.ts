import { describe, it, expect } from 'vitest'
import { ageBuckets, repeatsOf } from '../accounts'

describe('ageBuckets', () => {
  it('splits what is owed by how late it is and keeps previous dues apart', () => {
    const b = ageBuckets(
      [
        { dueDate: '2026-05-15', amountDue: 20000, status: 'overdue' },
        { dueDate: '2026-10-04', amountDue: 13200, status: 'partially_paid' },
        { dueDate: '2026-11-10', amountDue: 1500, status: 'issued' },
        { dueDate: '2026-12-21', amountDue: 500, status: 'issued' },
        { dueDate: '2026-10-04', amountDue: 20000, status: 'draft' },
        { dueDate: '2026-10-04', amountDue: 0, status: 'paid' },
      ],
      '2026-11-21',
      9000,
    )
    expect(b).toEqual({ notDue: 500, d1_30: 1500, d31_60: 13200, d60plus: 20000, late: 34700, lateForNeedsYou: 33200, oldestDaysLate: 190, previousDues: 9000, total: 44200 })
  })
})

describe('repeatsOf', () => {
  const inv = (id: string, issued: string, paid = 0) => ({ id, invoiceNumber: id, studentId: 'aahil', status: 'issued', billingPeriod: '', issuedDate: issued, amountPaid: paid, amountDue: 20000 - paid, grandTotal: 20000, lineItems: [{ feeStructureId: 'adm', description: 'Admission Fee', total: 20000 }] })
  it('finds the extra copies of a once-ever fee and what they still owe, keeping the paid copy', () => {
    const r = repeatsOf([inv('0004', '2026-05-01'), inv('0003', '2026-10-04', 6800), inv('0064', '2026-10-04'), inv('0094', '2026-10-04'), inv('0124', '2026-10-05')], new Set(['adm']))
    expect(r.count).toBe(4)
    expect(r.owed).toBe(80000)
    expect(r.invoiceIds).not.toContain('0003')
    expect(r.invoiceIds).toContain('0004')
  })

  it('counts a draft copy as a repeat but not as owed', () => {
    const draft = { ...inv('0200', '2026-11-01'), status: 'draft' }
    const r = repeatsOf([inv('0004', '2026-05-01'), draft], new Set(['adm']))
    expect(r).toMatchObject({ count: 1, owed: 0 })
  })
  it('finds nothing when each fee is billed once', () => {
    expect(repeatsOf([inv('0004', '2026-05-01')], new Set(['adm']))).toMatchObject({ count: 0, owed: 0 })
  })
})
