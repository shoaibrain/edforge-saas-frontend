import { describe, it, expect } from 'vitest'
import type { FeeStructure } from '@edforge/types'
import { catalogEntries, usageById, type FeeUsageItem } from '../../../../lib/finance'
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
// The server's usage summary (`fee-structures/usage`): every fee family of the year, unbilled ones included.
const item = (familyId: string, ids: string[], billed = 0, paid = 0): FeeUsageItem => ({ familyId, feeStructureIds: ids, invoices: billed ? 1 : 0, students: billed ? 1 : 0, billed, paid, drafts: 0, draftTotal: 0, agreements: 0, neverBilled: billed === 0 })
const usage = usageById([
  item('pri0', ['pri0', 'pri'], 2500, 2500),
  item('adm', ['adm'], 20000),
  item('exam', ['exam'], 1500),
  item('hst', ['hst'], 900, 900),
  item('pp', ['pp']),
  item('st1', ['st1']),
  item('st2', ['st2']),
  item('st3', ['st3']),
  item('smk', ['smk']),
])
const entries = catalogEntries(fees, usage)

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

  it('without the usage summary, no fee is never billed and the billed total is not known', () => {
    const v = buildFeesView({ entries: catalogEntries(fees, null), grades: GRADES, search: {} })
    expect(v.chips.never_billed).toBe(0)
    expect(v.band.known).toBe(false)
    expect(buildFeesView({ entries, grades: GRADES, search: {} }).band.known).toBe(true)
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
