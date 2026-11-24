/**
 * Review repeats, the rules: pairs of student and fee across the school, the
 * copy kept (the paid one, else the oldest), what each other copy can do, and
 * the band's counts, each invoice counted once.
 */
import { describe, it, expect } from 'vitest'
import type { Invoice } from '@edforge/types'
import { cancellableOf, reviewRepeats } from '../repeats-view'

const line = (fee: string, description: string, total = 5000) => ({ id: `${fee}-l`, feeStructureId: fee, description, amount: total, quantity: 1, discount: 0, taxRate: 0, taxAmount: 0, total })
const inv = (o: Partial<Invoice> & { id: string }): Invoice =>
  ({
    invoiceNumber: `INV-${o.id}`,
    studentId: 'st-a',
    studentName: 'Bina Rai',
    status: 'issued',
    billingPeriod: 'First Term 2083',
    issuedDate: '2026-04-20',
    createdAt: '2026-04-20T00:00:00Z',
    grandTotal: 5000,
    amountPaid: 0,
    amountDue: 5000,
    lineItems: [line('adm', 'Admission Fee')],
    ...o,
  }) as Invoice

const ONCE = new Set(['adm'])

describe('reviewRepeats', () => {
  it('lays out each student and fee billed more than once, by student name, with the paid copy kept', () => {
    const r = reviewRepeats(
      [
        inv({ id: 'b1', studentId: 'st-b', studentName: 'Aarav Shah' }),
        inv({ id: 'b2', studentId: 'st-b', studentName: 'Aarav Shah', billingPeriod: 'Second Term 2083', issuedDate: '2026-08-20' }),
        inv({ id: 'a1' }),
        inv({ id: 'a2', issuedDate: '2026-05-01', amountPaid: 5000, amountDue: 0, status: 'paid' }),
        inv({ id: 'c1', studentId: 'st-c', studentName: 'Chandra' }),
      ],
      ONCE,
      false,
    )
    expect(r.pairs.map((p) => [p.studentName, p.feeName, p.copies.map((c) => [c.invoice.id, c.kept, c.hold ?? null])])).toEqual([
      ['Aarav Shah', 'Admission Fee', [['b1', true, null], ['b2', false, null]]],
      ['Bina Rai', 'Admission Fee', [['a1', false, null], ['a2', true, null]]],
    ])
    expect(r).toMatchObject({ students: 2, extras: 2 })
    expect(r.cancellable.map((i) => i.id).sort()).toEqual(['a1', 'b2'])
    expect(r.pairs[0]!.extraAmount).toBe(5000)
  })

  it('never offers a copy holding a payment, and says why each other copy stays', () => {
    const r = reviewRepeats(
      [
        inv({ id: '1' }),
        inv({ id: '2', issuedDate: '2026-05-01', amountPaid: 1000, amountDue: 4000, status: 'partially_paid' }),
        inv({ id: '3', issuedDate: '2026-06-01', amountPaid: 500, amountDue: 4500, status: 'partially_paid' }),
        inv({ id: '4', issuedDate: '2026-08-20', billingPeriod: 'Second Term 2083', lineItems: [line('adm', 'Admission Fee'), line('tui', 'Tuition')] }),
        inv({ id: '5', issuedDate: '2026-09-01', status: 'overdue' }),
      ],
      ONCE,
      false,
    )
    const [pair] = r.pairs
    expect(pair!.copies.map((c) => [c.invoice.id, c.kept, c.hold ?? null, c.otherFees])).toEqual([
      ['1', false, null, []],
      ['2', true, null, []],
      ['3', false, 'paid', []],
      ['4', false, 'otherFees', ['Tuition']],
      ['5', false, 'approver', []],
    ])
    expect(cancellableOf(pair!).map((i) => i.id)).toEqual(['1'])
    expect(r.held).toEqual({ paid: 1, otherFees: 1, approver: 1 })
    expect(r.cancellable.some((i) => i.amountPaid > 0)).toBe(false)
  })

  it('counts an invoice repeating two fees once, naming both fees', () => {
    const both = [line('adm', 'Admission Fee'), line('exam', 'Exam Fee')]
    const r = reviewRepeats([inv({ id: '1', lineItems: both }), inv({ id: '2', issuedDate: '2026-05-01', lineItems: both })], ONCE, true)
    expect(r.pairs).toHaveLength(2)
    expect(r.extras).toBe(1)
    expect(r.cancellable.map((i) => i.id)).toEqual(['2'])
    expect(r.copyFees.get('2')?.sort()).toEqual(['Admission Fee', 'Exam Fee'])
  })

  it('leaves cancelled invoices and fees billed once out', () => {
    const r = reviewRepeats([inv({ id: '1' }), inv({ id: '2', status: 'cancelled' }), inv({ id: '3', studentId: 'st-z', lineItems: [line('tui', 'Tuition')] })], ONCE, true)
    expect(r.pairs).toEqual([])
    expect(r).toMatchObject({ students: 0, extras: 0, cancellable: [] })
  })
})
