import { describe, it, expect } from 'vitest'
import type { FeeStructure } from '@edforge/types'
import { byFeeGroup, needsYou } from '../needs-you'

const age = (late: number, d60 = 0, oldest = 0) => ({ notDue: 0, d1_30: late - d60, d31_60: 0, d60plus: d60, late, oldestDaysLate: oldest, previousDues: 0, total: late })
const row = (id: string, grade: string, over: Record<string, unknown> = {}) => ({ account: { studentId: id }, name: id, grade, owed: 0, previous: 0, other: 0, age: age(0), repeats: { fees: [], count: 0, owed: 0, invoiceIds: [] }, paidYear: 0, onAgreement: false, sameName: 0, open: [], ...over })
const fee = (id: string, over: Partial<FeeStructure> = {}): FeeStructure => ({
  id, schoolId: 's', name: id, academicYear: '2083', academicYearId: 'y', feeType: 'tuition', amount: 2800, currency: 'NPR', taxRate: 0, taxType: 'none',
  frequency: 'monthly', gradeLevels: ['1'], isActive: true, effectiveFrom: '2026-04-14', createdAt: '', updatedAt: '', ...over,
})

describe('needsYou', () => {
  it('lists what to act on, most money first, each counted by its page rule', () => {
    const rows = [
      row('a', '1', { age: age(20000, 20000, 190), previous: 9000, repeats: { fees: [], count: 2, owed: 40000, invoiceIds: [] } }),
      row('b', '1', { age: age(3000, 0, 12) }),
      row('c', '1'),
      row('d', '1', { onAgreement: true }),
    ]
    const invoices = [
      { id: 'i1', studentId: 'c', status: 'issued', issuedDate: '2026-11-18', dueDate: '2026-12-16', grandTotal: 2800, amountPaid: 0, amountDue: 2800 },
      { id: 'i2', studentId: 'a', status: 'draft', issuedDate: null, dueDate: '2026-12-16', grandTotal: 1500, amountPaid: 0, amountDue: 1500 },
    ]
    const needs = needsYou({
      rows: rows as never, invoices: invoices as never, fees: [fee('pri'), fee('bus', { feeType: 'transport' })], agreements: [],
      years: [{ yearId: 'y', name: '2083', status: 'active', isCurrent: true }, { yearId: 'y2', name: '2084', status: 'planning', startDate: '2027-04-14' }], yearId: 'y', today: '2026-11-22', kind: 'bs',
    })
    expect(needs.map((n) => [n.id, n.count, n.money])).toEqual([
      ['twice', 1, 40000],
      ['late', 2, 23000],
      ['unbilled', 2, 5600],
      ['drafts', 1, 1500],
      ['nextYear', 0, 0],
    ])
    expect(needs.find((n) => n.id === 'late')?.extra).toMatchObject({ over60: 1, oldest: 190, previous: 9000, previousCount: 1 })
  })

  it('asks for next year\'s fees only for a planned year that has not started', () => {
    const years = (startDate: string) => [{ yearId: 'y', name: '2083-academic-year', status: 'active', isCurrent: true }, { yearId: 't', name: '2084', status: 'planning', startDate }]
    const run = (startDate: string) => needsYou({ rows: [], invoices: [], fees: [], agreements: [], years: years(startDate), yearId: 'y', today: '2026-11-22', kind: 'bs' }).map((n) => n.id)
    expect(run('2026-05-01')).not.toContain('nextYear')
    expect(run('2099-04-15')).not.toContain('nextYear')
    const real = needsYou({ rows: [], invoices: [], fees: [], agreements: [], years: [{ yearId: 'y', name: '2083', status: 'active' }, { yearId: 'n', name: '2084-academic-year', status: 'planning', startDate: '2027-04-14' }], yearId: 'y', today: '2026-11-22', kind: 'bs' })
    expect(real.find((n) => n.id === 'nextYear')?.extra).toMatchObject({ year: '2084-academic-year' })
  })
})

describe('byFeeGroup', () => {
  it('sums billed invoices by fee group, a line paid in its invoice share', () => {
    const groups = byFeeGroup([
      { id: '1', status: 'partially_paid', grandTotal: 4000, amountPaid: 2000, amountDue: 2000, dueDate: '', lineItems: [{ feeStructureId: 'pri', total: 2800 }, { feeStructureId: 'exam', total: 1200 }] },
      { id: '2', status: 'draft', grandTotal: 2800, amountPaid: 0, amountDue: 2800, dueDate: '', lineItems: [{ feeStructureId: 'pri', total: 2800 }] },
    ] as never, [fee('pri'), fee('exam', { feeType: 'exam' })])
    expect(groups).toEqual([{ group: 'tuition', billed: 2800, paid: 1400 }, { group: 'exam', billed: 1200, paid: 600 }])
  })
})
