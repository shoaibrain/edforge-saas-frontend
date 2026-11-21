import { describe, it, expect } from 'vitest'
import type { AgreementDetail, FeeStructure, Payment } from '@edforge/types'
import { nextSteps, pageStandard, paymentsOn } from '../page-model'

const fee = (o: Partial<FeeStructure>): FeeStructure => ({ id: 'f', name: 'Fee', feeType: 'exam', amount: 0, frequency: 'monthly', gradeLevels: [], isActive: true, taxRate: 0, ...o }) as FeeStructure
const fees = [fee({ id: 'exam', name: 'Examination', feeType: 'exam', amount: 2000, frequency: 'quarterly' }), fee({ id: 'r1', name: 'Route 1', feeType: 'transport', amount: 900, gradeLevels: ['3'] }), fee({ id: 'r2', name: 'Route 2', feeType: 'transport', amount: 840, gradeLevels: ['2'] })]
const detail = {
  status: 'active', effectiveFrom: '2026-09-01', effectiveTo: '2027-06-30', studentIds: ['a', 'b'], coveredFeeTypes: ['exam', 'transport'],
  terms: { agreementType: 'fixed_total', totalAmount: 20000, allocation: [{ studentId: 'a', amount: 12000 }, { studentId: 'b', amount: 8000 }] },
  students: [
    { studentId: 'a', name: 'Aadesh Chaudhary', gradeLevel: '3', resolved: true, progress: { allocation: 12000, billed: 12000, paid: 12000, outstanding: 0, notYetBilled: 0, invoiceCount: 1 } },
    { studentId: 'b', name: 'Aashik Chaudhary', gradeLevel: '2', resolved: true, progress: { allocation: 8000, billed: 8000, paid: 5000, outstanding: 3000, notYetBilled: 0, invoiceCount: 1 } },
  ],
  relatedInvoices: [{ invoiceId: 'i1', invoiceNumber: 'INV-1', status: 'paid', amount: 12900, issuedDate: '2026-09-06' }, { invoiceId: 'i2', invoiceNumber: 'INV-2', status: 'partially_paid', amount: 8000, issuedDate: '2026-09-06' }],
} as unknown as AgreementDetail

describe('pageStandard', () => {
  it('sets each child\'s share against the standard for their grade over the term (AD months here)', () => {
    const s = pageStandard(detail, fees, 'ad')
    expect(s.children.map((c) => [c.name, c.share, c.standard, c.off.percent])).toEqual([['Aadesh Chaudhary', 12000, 17000, 29], ['Aashik Chaudhary', 8000, 16400, 51]])
    expect(s).toMatchObject({ agreed: 20000, standard: 33400, partial: false })
    expect(s.off).toEqual({ off: 13400, percent: 40 })
  })
  it('says the estimate is partial when a child has no standard fee for a covered type', () => {
    expect(pageStandard(detail, fees.filter((f) => f.id !== 'r2'), 'ad').partial).toBe(true)
  })
})

describe('paymentsOn', () => {
  const pay = (o: Partial<Payment>): Payment => ({ id: 'p', amount: 0, gateway: 'cash', status: 'completed', paidAt: '2026-10-02', createdAt: '2026-10-02T05:00:00Z', ...o }) as Payment
  it('keeps payments on its invoices, newest first, counting only the part that landed on them', () => {
    const list = paymentsOn(detail, [
      pay({ id: 'old', invoiceId: 'i1', amount: 12000, paidAt: '2026-10-02', receiptNumber: 'R1' }),
      pay({ id: 'new', amount: 6000, paidAt: '2026-10-27', targets: [{ kind: 'invoice', invoiceId: 'i2', amount: 5000, studentId: 'b' }, { kind: 'invoice', invoiceId: 'other', amount: 1000, studentId: 'b' }] } as Partial<Payment>),
      pay({ id: 'elsewhere', invoiceId: 'zzz', amount: 900 }),
      pay({ id: 'void', invoiceId: 'i2', amount: 900, status: 'cancelled', metadata: { voidedAt: '2026-10-03' } } as Partial<Payment>),
    ])
    expect(list.map((p) => [p.id, p.amount])).toEqual([['new', 5000], ['old', 12000]])
  })
})

describe('nextSteps', () => {
  it('collects what is owed, says nothing is left to bill, and gives the end date', () => {
    const steps = nextSteps(detail, pageStandard(detail, fees, 'ad'), '2026-11-21')
    expect(steps.map((s) => s.kind)).toEqual(['collect', 'billed', 'runs'])
    expect(steps[0]).toMatchObject({ amount: 3000, student: 'Aashik Chaudhary' })
  })
  it('asks for a renewal only inside the last 30 days', () => {
    const late = nextSteps(detail, pageStandard(detail, fees, 'ad'), '2027-06-10')
    expect(late.at(-1)).toMatchObject({ kind: 'ends', daysLeft: 20 })
  })
  it('a draft only waits for approval; an ended one has no next step', () => {
    expect(nextSteps({ ...detail, status: 'draft' }, pageStandard(detail, fees, 'ad'), '2026-11-21')).toEqual([{ kind: 'approve' }])
    expect(nextSteps({ ...detail, status: 'cancelled' }, pageStandard(detail, fees, 'ad'), '2026-11-21')).toEqual([])
  })
})
