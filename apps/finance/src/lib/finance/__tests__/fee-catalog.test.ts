import { describe, it, expect } from 'vitest'
import type { FeeStructure } from '@edforge/types'
import { catalogEntries, costByGrade, gradesWithoutTuition, priceHistory, sheetCell, usageByFamily, yearlyOf } from '../fee-catalog'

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
    ]
    expect(costByGrade(fees, ['1', '11'])).toEqual([
      { grade: '1', tuition: 33600, exam: 6000, other: 600, total: 40200 },
      { grade: '11', tuition: 0, exam: 6000, other: 600, total: 6600 },
    ])
    expect(gradesWithoutTuition(catalogEntries(fees, new Map()), ['1', '2', '11'])).toEqual(['11'])
  })
})

describe('catalogEntries and usageByFamily', () => {
  const v1 = fee('pri-v1', { amount: 2500, isActive: false, version: 1 })
  const v2 = fee('pri-v2', { amount: 2800, version: 2, versionParentId: 'pri-v1' })
  const copyA = fee('st-a', { name: 'Stationery Supply Fee', feeType: 'miscellaneous', frequency: 'annual', amount: 4000 })
  const copyB = fee('st-b', { name: 'Stationery Supply Fee', feeType: 'miscellaneous', frequency: 'annual', amount: 4000, createdAt: '2026-05-01T00:00:00Z' })
  const smoke = fee('smk', { name: 'New Admission Fee #pe38qm', feeType: 'admission', frequency: 'one_time' })
  const sports = fee('spt', { name: 'Sports Fee', feeType: 'miscellaneous', frequency: 'annual' })
  const hostel = fee('hst', { name: 'Hostel Fee', feeType: 'hostel', isActive: false })
  const inv = (id: string, status: string, paid: number, lines: [string, number][]) => ({ id, studentId: 'k' + id, status, grandTotal: lines.reduce((n, l) => n + l[1], 0), amountPaid: paid, lineItems: lines.map(([feeStructureId, total]) => ({ feeStructureId, total })) })
  const usage = usageByFamily(
    [inv('1', 'paid', 2500, [['pri-v1', 2500]]), inv('2', 'issued', 1400, [['pri-v2', 2800]]), inv('3', 'draft', 0, [['pri-v2', 2800]]), inv('4', 'cancelled', 0, [['spt', 1000]]), inv('5', 'issued', 0, [['st-b', 4000]]), inv('6', 'paid', 900, [['hst', 900]])],
    [v1, v2, copyA, copyB, smoke, sports, hostel],
  )

  it('sums a fee family across its versions, drafts and cancelled invoices apart', () => {
    expect(usage.get('pri-v1')).toEqual({ billed: 5300, paid: 3900, invoices: 2, students: 2, drafts: 1, draftTotal: 2800 })
    expect(usage.has('spt')).toBe(false)
  })

  it('folds versions into the active one and copies into one row, and says where each stands', () => {
    const rows = catalogEntries([v1, v2, copyA, copyB, smoke, sports, hostel], usage)
    const by = (name: string) => rows.find((r) => r.fee.name === name)!
    expect(rows).toHaveLength(5)
    expect(by('pri-v2').fee.id).toBe('pri-v2')
    expect(by('pri-v2').versions.map((v) => v.id)).toEqual(['pri-v2', 'pri-v1'])
    expect(by('pri-v2').standing).toBe('in_use')
    expect(by('Stationery Supply Fee').copies).toBe(2)
    expect(by('Stationery Supply Fee').fee.id).toBe('st-a')
    expect(by('Stationery Supply Fee').usage.billed).toBe(4000)
    expect(by('New Admission Fee #pe38qm').standing).toBe('test')
    expect(by('Sports Fee').standing).toBe('never_billed')
    expect(by('Hostel Fee').standing).toBe('retired')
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
