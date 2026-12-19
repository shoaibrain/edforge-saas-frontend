import { describe, it, expect } from 'vitest'
import type { Invoice } from '@edforge/types'
import { draftAges, onceFeeIds } from '../invoice-view'

const inv = (o: Partial<Invoice> & { gradeLevel?: string }): Invoice =>
  ({
    id: o.id ?? 'i',
    invoiceNumber: o.invoiceNumber ?? `INV-${o.id}`,
    studentId: 's-1',
    studentName: 'Aashik Chaudhary',
    billingPeriod: 'Mangsir 2083',
    status: 'issued',
    grandTotal: 1000,
    amountPaid: 0,
    amountDue: 1000,
    dueDate: '2026-11-18',
    issuedDate: '2026-11-01',
    lineItems: [],
    ...o,
  }) as Invoice

const today = '2026-11-20'

const year = [
  inv({ id: 'late', dueDate: '2026-11-18', gradeLevel: '2' }),
  inv({ id: 'part', status: 'partially_paid', amountPaid: 3000, amountDue: 5000, grandTotal: 8000, dueDate: '2026-12-01', gradeLevel: '8' }),
  inv({ id: 'draft', status: 'draft', dueDate: '2026-12-01', gradeLevel: '8' }),
  inv({ id: 'paid', status: 'paid', amountPaid: 900, amountDue: 0, grandTotal: 900, dueDate: '2026-11-18' }),
  inv({ id: 'gone', status: 'cancelled', dueDate: '2026-11-18' }),
  inv({ id: 'ashwin', dueDate: '2026-10-05', amountDue: 20000, grandTotal: 20000, studentId: 's-2', studentName: 'Aarohi Jaiswal' }),
]

describe('draft ages', () => {
  it('counts drafts by school-calendar days since they were made, ignoring other invoices', () => {
    const drafts = [
      inv({ id: 'a', status: 'draft', createdAt: '2026-11-19T20:00:00.000Z' }),
      inv({ id: 'b', status: 'draft', createdAt: '2026-11-13T04:00:00.000Z' }),
      inv({ id: 'c', status: 'draft', createdAt: '2026-10-21T04:00:00.000Z' }),
      inv({ id: 'd', status: 'draft', createdAt: '2026-08-01T04:00:00.000Z' }),
      inv({ id: 'e', status: 'issued', createdAt: '2026-04-20T04:00:00.000Z' }),
    ]
    expect(draftAges(drafts, today, 'Asia/Kathmandu')).toEqual({ oldestDays: 111, atLeast: { 7: 3, 30: 2, 90: 1 } })
  })

  it('reads a late-evening UTC time as the next day in the school time zone', () => {
    expect(draftAges([inv({ status: 'draft', createdAt: '2026-11-19T20:00:00.000Z' })], today, 'Asia/Kathmandu').oldestDays).toBe(0)
    expect(draftAges([inv({ status: 'draft', createdAt: '2026-11-19T20:00:00.000Z' })], today, 'UTC').oldestDays).toBe(1)
  })

  it('has no oldest age without drafts', () => {
    expect(draftAges(year.filter((i) => i.status !== 'draft'), today, 'Asia/Kathmandu')).toEqual({ oldestDays: null, atLeast: { 7: 0, 30: 0, 90: 0 } })
  })
})

describe('onceFeeIds (S3-12, W2-D3): the once-a-year fees every list reads', () => {
  const fee = (id: string, frequency: string, over: Record<string, unknown> = {}) => ({ id, schoolId: 's', name: 'Admission', feeType: 'admission', frequency, amount: 5000, currency: 'NPR', isActive: true, academicYearId: 'y', academicYear: '2083', gradeLevels: ['5'], taxRate: 0, taxType: 'none', effectiveFrom: '2026-04-14', createdAt: '', updatedAt: '', ...over })

  it('keeps one-time and annual fees, every copy of each, and leaves out monthly and inactive ones', () => {
    const ids = onceFeeIds(
      [
        fee('adm', 'annual'),
        fee('adm-v2', 'annual', { versionParentId: 'adm', effectiveFrom: '2026-10-01' }),
        fee('uni', 'one_time', { name: 'Uniform', feeType: 'uniform' }),
        fee('tui', 'monthly', { name: 'Tuition', feeType: 'tuition' }),
        fee('old', 'annual', { name: 'Old', isActive: false }),
      ] as never,
      '2026-11-22',
    )
    expect([...ids].sort()).toEqual(['adm', 'adm-v2', 'uni'])
  })

  it('reads nothing from a catalog that is not loaded yet', () => {
    expect(onceFeeIds(undefined, '2026-11-22').size).toBe(0)
  })
})
