import { describe, it, expect } from 'vitest'
import type { FeeStructure } from '@edforge/types'
import { catalogEntries, usageByFamily } from '../../../../lib/finance'
import { buildFeesView, gradeSpan } from '../fees-view'

const fee = (id: string, over: Partial<FeeStructure> = {}): FeeStructure => ({
  id, schoolId: 's', name: id, academicYear: '2083', academicYearId: 'y', feeType: 'tuition', amount: 1000, currency: 'NPR', taxRate: 0, taxType: 'none',
  frequency: 'monthly', gradeLevels: [], isActive: true, effectiveFrom: '2026-04-14', createdAt: '2026-04-01T00:00:00Z', updatedAt: '', ...over,
})
const GRADES = ['PK', 'K', '1', '2', '11', '12']
const fees = [
  fee('pp', { name: 'Tuition · Pre-primary', amount: 2000, gradeLevels: ['PK', 'K'] }),
  fee('pri', { name: 'Tuition · Primary', amount: 2800, gradeLevels: ['1', '2'], version: 2, versionParentId: 'pri0' }),
  fee('pri0', { name: 'Tuition · Primary', amount: 2500, gradeLevels: ['1', '2'], isActive: false, version: 1 }),
  fee('adm', { name: 'Admission Fee', feeType: 'admission', frequency: 'one_time', amount: 20000, autoApplyOnEnrollment: true }),
  fee('exam', { name: 'Examination Fee', feeType: 'exam', frequency: 'quarterly', amount: 1500 }),
  fee('st1', { name: 'Stationery Supply Fee', feeType: 'miscellaneous', frequency: 'annual', amount: 4000 }),
  fee('st2', { name: 'Stationery Supply Fee', feeType: 'miscellaneous', frequency: 'annual', amount: 4000 }),
  fee('st3', { name: 'Stationery Supply Fee', feeType: 'miscellaneous', frequency: 'annual', amount: 4000 }),
  fee('smk', { name: 'New Admission Fee #pe38qm', feeType: 'admission', frequency: 'one_time' }),
  fee('hst', { name: 'Hostel Fee', feeType: 'hostel', isActive: false }),
]
const invoices = [
  { id: 'i1', studentId: 'a', status: 'paid', grandTotal: 2500, amountPaid: 2500, lineItems: [{ feeStructureId: 'pri0', total: 2500 }] },
  { id: 'i2', studentId: 'b', status: 'issued', grandTotal: 21500, amountPaid: 0, lineItems: [{ feeStructureId: 'adm', total: 20000 }, { feeStructureId: 'exam', total: 1500 }] },
  { id: 'i3', studentId: 'c', status: 'issued', grandTotal: 900, amountPaid: 900, lineItems: [{ feeStructureId: 'hst', total: 900 }] },
]
const entries = catalogEntries(fees, usageByFamily(invoices, fees))

describe('buildFeesView', () => {
  it('counts the chips and tidy-up flags from the rows', () => {
    const v = buildFeesView({ entries, grades: GRADES, search: {} })
    expect(v.chips).toEqual({ in_use: 3, on_enrolment: 1, never_billed: 2, retired: 1, all: 7 })
    expect(v.flags).toEqual({ copies: 2, copyRows: 1, noTuition: ['11', '12'], test: 1 })
    expect(v.rows.map((r) => r.fee.name)).toEqual(['Admission Fee', 'Examination Fee', 'Tuition · Primary'])
    expect(v.groups.map((g) => g.group)).toEqual(['tuition', 'admission', 'exam'])
  })

  it('works out a year at school per grade and what the fees billed', () => {
    const v = buildFeesView({ entries, grades: GRADES, search: {} })
    expect(v.band.cost.find((c) => c.grade === '1')).toEqual({ grade: '1', tuition: 33600, exam: 6000, other: 4000, total: 43600 })
    expect(v.band.low).toBe(34000)
    expect(v.band.high).toBe(43600)
    expect(v.band.billed).toBe(24900)
    expect(v.band.changed).toBe(1)
  })

  it('a flag or a search reaches past the chip; type and grade narrow everything', () => {
    expect(buildFeesView({ entries, grades: GRADES, search: { flag: 'copies' } }).rows.map((r) => r.copies)).toEqual([3])
    expect(buildFeesView({ entries, grades: GRADES, search: { q: 'hostel' } }).rows.map((r) => r.standing)).toEqual(['retired'])
    expect(buildFeesView({ entries, grades: GRADES, search: { grade: 'PK', chip: 'all' } }).rows.map((r) => r.fee.id)).not.toContain('pri')
  })
})

describe('gradeSpan', () => {
  it('reads a run as a range and every grade as all', () => {
    const label = (g: string) => (/^\d+$/.test(g) ? `Grade ${g}` : g)
    expect(gradeSpan({ gradeLevels: ['1', '2'] }, GRADES, label, 'All grades')).toBe('Grade 1 – Grade 2')
    expect(gradeSpan({ gradeLevels: [] }, GRADES, label, 'All grades')).toBe('All grades')
    expect(gradeSpan({ gradeLevels: ['PK', '11'] }, GRADES, label, 'All grades')).toBe('PK, Grade 11')
  })
})
