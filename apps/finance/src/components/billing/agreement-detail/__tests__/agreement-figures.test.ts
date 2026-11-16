import { describe, it, expect } from 'vitest'
import type { AgreementDetail } from '@edforge/types'
import {
  agreementTotals,
  collectedPercent,
  daysInclusive,
  historyItems,
  lateSummary,
  renewSearch,
  studentDaysLate,
  termStanding,
} from '../agreement-figures'

const progress = (allocation: number, billed: number, paid: number, outstanding: number, invoiceCount = 1) => ({
  allocation, billed, paid, outstanding, notYetBilled: Math.max(0, allocation - billed), invoiceCount,
})

const base = {
  id: 'ag-1',
  schoolId: 's',
  title: 'Chaudhary siblings',
  payer: { name: 'Santosh Chaudhary' },
  studentIds: ['a', 'b'],
  agreementType: 'fixed_total',
  terms: { agreementType: 'fixed_total', totalAmount: 20000, allocation: [{ studentId: 'a', amount: 12000 }, { studentId: 'b', amount: 8000 }] },
  coveredFeeTypes: ['tuition'],
  billingFrequency: 'annual',
  currency: 'NPR',
  effectiveFrom: '2026-09-01',
  effectiveTo: '2027-06-30',
  status: 'active',
  version: 2,
  statusHistory: [{ from: 'draft', to: 'active', changedAt: '2026-09-06T12:45:05.815Z', changedBy: 'u-admin' }],
  createdBy: 'u-admin',
  createdAt: '2026-09-06T12:44:29.771Z',
  updatedAt: '2026-09-06T12:45:05.815Z',
} as unknown as AgreementDetail

const invoices = [
  { invoiceId: 'i1', invoiceNumber: 'INV-0151', studentId: 'a', status: 'paid', isOverdue: false, amount: 12900, issuedDate: '2026-09-06', dueDate: '2026-10-15', amountDue: 0, agreementShare: 12000 },
  { invoiceId: 'i2', invoiceNumber: 'INV-0153', studentId: 'b', status: 'partially_paid', isOverdue: true, amount: 8000, issuedDate: '2026-09-06', dueDate: '2026-10-15', amountDue: 3000, agreementShare: 8000 },
]

describe('agreement figures', () => {
  it('adds up the band from each student\'s progress (the Chaudhary agreement)', () => {
    const totals = agreementTotals({
      ...base,
      students: [
        { studentId: 'a', resolved: true, progress: progress(12000, 12000, 12000, 0) },
        { studentId: 'b', resolved: true, progress: progress(8000, 8000, 5000, 3000) },
      ],
    })
    expect(totals).toEqual({ agreed: 20000, billed: 20000, collected: 17000, outstanding: 3000, notYetBilled: 0, invoiceCount: 2 })
    expect(collectedPercent(totals!)).toBe(85)
  })

  it('has no band when the server sent no progress', () => {
    expect(agreementTotals({ ...base, students: [{ studentId: 'a', resolved: true }, { studentId: 'b', resolved: true }] })).toBeNull()
    expect(agreementTotals(base)).toBeNull()
  })

  it('counts days late from the due date, only for overdue invoices', () => {
    const now = new Date('2026-11-16T06:00:00Z')
    expect(lateSummary(invoices, now)).toEqual({ count: 1, oldestDaysLate: 32 })
    expect(studentDaysLate('b', invoices, now)).toBe(32)
    expect(studentDaysLate('a', invoices, now)).toBe(0)
  })

  it('places today in the term', () => {
    expect(daysInclusive('2026-09-01', '2027-06-30')).toBe(303)
    expect(termStanding('2026-09-01', '2027-06-30', '2026-11-16')).toEqual({ state: 'running', daysLeft: 226, startsIn: 0 })
    expect(termStanding('2026-09-01', '2027-06-30', '2026-08-30').state).toBe('upcoming')
    expect(termStanding('2026-09-01', '2027-06-30', '2027-07-01').state).toBe('ended')
  })

  it('merges the status history (no audit trail) with the invoices issued, newest first', () => {
    const { items, fromStatusHistory } = historyItems({ ...base, relatedInvoices: invoices, auditTrail: [] })
    expect(fromStatusHistory).toBe(true)
    expect(items.map((i) => i.kind)).toEqual(['invoices', 'status'])
  })

  it('uses the audit trail when there is one, and leaves draft and cancelled invoices out', () => {
    const { items, fromStatusHistory } = historyItems({
      ...base,
      relatedInvoices: [{ ...invoices[0], status: 'cancelled' }],
      auditTrail: [
        { action: 'created', actor: 'A', at: '2026-09-06T12:44:29Z' },
        { action: 'activated', actor: 'A', at: '2026-09-06T12:45:05Z' },
      ],
    })
    expect(fromStatusHistory).toBe(false)
    expect(items.map((i) => (i.kind === 'audit' ? i.entry.action : i.kind))).toEqual(['activated', 'created'])
  })

  it('the new-agreement link carries only the agreement id, no payer name or phone', () => {
    expect(renewSearch({ ...base, payer: { name: 'Santosh Chaudhary', phone: '9800000000' } })).toEqual({ from: 'ag-1' })
  })
})
