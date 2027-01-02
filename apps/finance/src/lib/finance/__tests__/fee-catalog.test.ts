import { describe, it, expect } from 'vitest'
import type { FeeStructure } from '@edforge/types'
import { catalogEntries, usageById, type FeeUsageItem } from '../fee-catalog'

const fee = (id: string, over: Partial<FeeStructure> = {}): FeeStructure => ({
  id, schoolId: 's', name: id, academicYear: '2083', academicYearId: 'y', feeType: 'tuition', amount: 1000, currency: 'NPR', taxRate: 0, taxType: 'none',
  frequency: 'monthly', gradeLevels: [], isActive: true, effectiveFrom: '2026-04-14', createdAt: '2026-04-01T00:00:00Z', updatedAt: '', ...over,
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
