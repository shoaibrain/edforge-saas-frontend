import { describe, it, expect } from 'vitest'
import type { FeeStructure } from '@edforge/types'
import { catalogEntries, costByGrade, gradesWithoutTuition, priceHistory, sheetCell, usageById, yearlyOf, type FeeUsageItem } from '../fee-catalog'

const fee = (id: string, over: Partial<FeeStructure> = {}): FeeStructure => ({
  id, schoolId: 's', name: id, academicYear: '2083', academicYearId: 'y', feeType: 'tuition', amount: 1000, currency: 'NPR', taxRate: 0, taxType: 'none',
  frequency: 'monthly', gradeLevels: [], isActive: true, effectiveFrom: '2026-04-14', createdAt: '2026-04-01T00:00:00Z', updatedAt: '', ...over,
})

describe('yearlyOf and sheetCell', () => {
  it('counts a year of bills with tax, and never divides a yearly fee', () => {
    expect(yearlyOf(fee('t', { amount: 2800 }))).toBe(33600)
    expect(yearlyOf(fee('x', { amount: 1500, frequency: 'quarterly', feeType: 'exam' }))).toBe(6000)
    expect(yearlyOf(fee('v', { amount: 1000, frequency: 'annual', feeType: 'misc' as never, taxType: 'VAT', taxRate: 13 }))).toBe(1130)
    expect(sheetCell(fee('t', { amount: 2800 }), '1', 'month')).toEqual({ amount: 2800, whole: false })
    expect(sheetCell(fee('l', { amount: 600, frequency: 'annual', feeType: 'library' }), '1', 'month')).toEqual({ amount: 600, whole: true })
    expect(sheetCell(fee('t', { amount: 2800, gradeLevels: ['1'] }), '9', 'year')).toBeNull()
  })

  it.each([
    ['monthly', 1000, { year: [12000, false], term: [4000, false], month: [1000, false] }],
    ['quarterly', 9000, { year: [36000, false], term: [9000, true], month: [9000, true] }],
    ['annual', 600, { year: [600, false], term: [600, true], month: [600, true] }],
    ['one_time', 20000, { year: [20000, false], term: [20000, true], month: [20000, true] }],
  ] as const)('shows a %s fee of %i as a family is billed it', (frequency, amount, cells) => {
    for (const per of ['year', 'term', 'month'] as const) {
      const c = sheetCell(fee('f', { amount, frequency }), '1', per)!
      expect([c.amount, c.whole]).toEqual(cells[per])
      expect(!!c.quarter).toBe(frequency === 'quarterly' && per !== 'year')
    }
  })
})

describe('costByGrade', () => {
  it('adds the fees every child of a grade pays; admission, transport and opt-in fees stay out', () => {
    const fees = [
      fee('pri', { amount: 2800, gradeLevels: ['1', '2'] }),
      fee('exam', { amount: 1500, frequency: 'quarterly', feeType: 'exam' }),
      fee('lib', { amount: 600, frequency: 'annual', feeType: 'library' }),
      fee('adm', { amount: 20000, frequency: 'one_time', feeType: 'admission' }),
      fee('bus', { amount: 900, feeType: 'transport' }),
      fee('new', { amount: 500, feeType: 'lab', enrollmentTypes: ['new_admission'] }),
      fee('club', { amount: 300, feeType: 'miscellaneous', assignmentMode: 'opt_in' }),
    ]
    expect(costByGrade(fees, ['1', '11'])).toEqual([
      { grade: '1', tuition: 33600, exam: 6000, other: 600, total: 40200 },
      { grade: '11', tuition: 0, exam: 6000, other: 600, total: 6600 },
    ])
    expect(gradesWithoutTuition(catalogEntries(fees, null), ['1', '2', '11'])).toEqual(['11'])
  })
})

describe('catalogEntries and usageById', () => {
  const v1 = fee('pri-v1', { amount: 2500, isActive: false, version: 1 })
  const v2 = fee('pri-v2', { amount: 2800, version: 2, versionParentId: 'pri-v1' })
  const copyA = fee('st-a', { name: 'Stationery Supply Fee', feeType: 'miscellaneous', frequency: 'annual', amount: 4000 })
  const copyB = fee('st-b', { name: 'Stationery Supply Fee', feeType: 'miscellaneous', frequency: 'annual', amount: 4000, createdAt: '2026-05-01T00:00:00Z' })
  const smoke = fee('smk', { name: 'New Admission Fee #pe38qm', feeType: 'admission', frequency: 'one_time' })
  const sports = fee('spt', { name: 'Sports Fee', feeType: 'miscellaneous', frequency: 'annual' })
  const hostel = fee('hst', { name: 'Hostel Fee', feeType: 'hostel', isActive: false })
  const fees = [v1, v2, copyA, copyB, smoke, sports, hostel]
  const item = (familyId: string, ids: string[], over: Partial<FeeUsageItem> = {}): FeeUsageItem => ({ familyId, feeStructureIds: ids, invoices: 0, students: 0, billed: 0, paid: 0, drafts: 0, draftTotal: 0, agreements: 0, neverBilled: true, ...over })
  // As `fee-structures/usage` sends it: one item per fee family, unbilled ones included.
  const usage = usageById([
    item('pri-v1', ['pri-v1', 'pri-v2'], { invoices: 2, students: 2, billed: 5300, paid: 3900, drafts: 1, draftTotal: 2800, agreements: 1, neverBilled: false }),
    item('st-a', ['st-a']),
    item('st-b', ['st-b'], { invoices: 1, students: 1, billed: 4000, neverBilled: false }),
    item('smk', ['smk']),
    item('spt', ['spt']),
    item('hst', ['hst'], { invoices: 1, students: 1, billed: 900, paid: 900, neverBilled: false }),
  ])

  it('finds a family by any of its ids', () => {
    expect(usage.get('pri-v2')?.billed).toBe(5300)
    expect(usage.get('pri-v1')).toBe(usage.get('pri-v2'))
  })

  it('folds versions into the active one and copies into one row, and says where each stands', () => {
    const rows = catalogEntries(fees, usage)
    const by = (name: string) => rows.find((r) => r.fee.name === name)!
    expect(rows).toHaveLength(5)
    expect(by('pri-v2').fee.id).toBe('pri-v2')
    expect(by('pri-v2').versions.map((v) => v.id)).toEqual(['pri-v2', 'pri-v1'])
    expect(by('pri-v2').standing).toBe('in_use')
    // The family counted once, though both of its ids are on the row.
    expect(by('pri-v2').usage).toEqual({ billed: 5300, paid: 3900, invoices: 2, students: 2, drafts: 1, draftTotal: 2800, agreements: 1 })
    expect(by('Stationery Supply Fee').copies).toBe(2)
    expect(by('Stationery Supply Fee').fee.id).toBe('st-a')
    expect(by('Stationery Supply Fee').usage?.billed).toBe(4000)
    expect(by('Stationery Supply Fee').standing).toBe('in_use')
    expect(by('New Admission Fee #pe38qm').standing).toBe('test')
    expect(by('Sports Fee').standing).toBe('never_billed')
    expect(by('Hostel Fee').standing).toBe('retired')
  })

  it('says nothing billed without the summary, or for a fee the summary does not list', () => {
    const none = catalogEntries(fees, null)
    expect(none.every((r) => r.usage === null)).toBe(true)
    expect(none.find((r) => r.fee.name === 'Sports Fee')?.standing).toBe('in_use')
    const unlisted = catalogEntries(fees, usageById([]))
    expect(unlisted.find((r) => r.fee.name === 'Sports Fee')).toMatchObject({ standing: 'in_use', usage: null })
  })

  it('leaves agreements unknown when the server could not read them', () => {
    const rows = catalogEntries([sports], usageById([item('spt', ['spt'], { agreements: undefined })]))
    expect(rows[0]?.usage?.agreements).toBeUndefined()
  })
})

describe('priceHistory', () => {
  it('lists versions newest first and numbers them by place, not by the server counter', () => {
    const h = priceHistory([
      { id: 'a', version: 2, createdAt: '2026-11-20T10:00:00Z' },
      { id: 'b', version: 3, createdAt: '2026-11-20T10:05:00Z' },
    ])
    expect(h.map((v) => [v.id, v.n])).toEqual([['b', 2], ['a', 1]])
    expect(priceHistory([{ id: 'a', version: 3, createdAt: '' }])[0].n).toBe(1)
  })
})
