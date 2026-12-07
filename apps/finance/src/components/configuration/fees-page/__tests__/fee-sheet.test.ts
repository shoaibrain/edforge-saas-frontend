import { describe, it, expect } from 'vitest'
import type { FeeStructure } from '@edforge/types'
import { catalogEntries } from '../../../../lib/finance'
import { buildFeesView } from '../fees-view'
import { sheetModel } from '../fee-sheet'

const fee = (id: string, over: Partial<FeeStructure> = {}): FeeStructure => ({
  id, schoolId: 's', name: id, academicYear: '2083', academicYearId: 'y', feeType: 'tuition', amount: 1000, currency: 'NPR', taxRate: 0, taxType: 'none',
  frequency: 'monthly', gradeLevels: [], isActive: true, effectiveFrom: '2026-04-14', createdAt: '2026-04-01T00:00:00Z', updatedAt: '', ...over,
})
const GRADES = ['1', '11']
const view = buildFeesView({
  entries: catalogEntries([
    fee('pri', { name: 'Tuition · Primary', amount: 2800, gradeLevels: ['1'] }),
    fee('exam', { name: 'Examination Fee', feeType: 'exam', frequency: 'quarterly', amount: 1500 }),
    fee('lib', { name: 'Library Fee', feeType: 'library', frequency: 'annual', amount: 600 }),
    fee('bus', { name: 'Transport · Zone A', feeType: 'transport', amount: 900 }),
    fee('adm', { name: 'Admission Fee', feeType: 'admission', frequency: 'one_time', amount: 20000 }),
  ], new Map()),
  grades: GRADES,
  search: {},
})

describe('sheetModel', () => {
  it('lists the fees every child pays plus opt-in transport; admission stays off the sheet', () => {
    const m = sheetModel(view, GRADES, 'year', (e) => e.fee.name)
    expect(m.groups.map((g) => [g.group, g.optIn, g.rows.map((r) => r.name)])).toEqual([
      ['tuition', false, ['Tuition · Primary']],
      ['exam', false, ['Examination Fee']],
      ['transport', true, ['Transport · Zone A']],
      ['other', false, ['Library Fee']],
    ])
    expect(m.totals).toEqual([33600 + 6000 + 600, 6000 + 600])
  })

  it('a month splits recurring fees and keeps a yearly fee whole; the total spreads the year', () => {
    const m = sheetModel(view, GRADES, 'month', (e) => e.fee.name)
    const row = (name: string) => m.groups.flatMap((g) => g.rows).find((r) => r.name === name)!
    expect(row('Tuition · Primary').cells).toEqual([{ amount: 2800, whole: false }, null])
    expect(row('Library Fee').cells[0]).toEqual({ amount: 600, whole: true })
    expect(m.totals[0]).toBeCloseTo(40200 / 12)
  })
})
