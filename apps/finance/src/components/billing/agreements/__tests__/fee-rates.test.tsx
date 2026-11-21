import { describe, it, expect } from 'vitest'
import type { FeeStructure } from '@edforge/types'
import { looksLikeBsYear, splitEvenly, standardRate } from '../fee-rates'
import { suggestTitle } from '../wizard-types'


const fee = (over: Partial<FeeStructure>) => ({ isActive: true, taxRate: 0, gradeLevels: [], frequency: 'monthly', amount: 1000, ...over }) as FeeStructure

describe('standard rates and taxed fees', () => {
  const structures = [
    fee({ feeType: 'transport', amount: 900, gradeLevels: ['2', '3'] }),
    fee({ feeType: 'transport', amount: 1200, gradeLevels: ['9'] }),
    // Taxed for grade 10 only: the server still refuses tuition for every agreement.
    fee({ feeType: 'tuition', amount: 4000, gradeLevels: ['10'], taxRate: 13 }),
    fee({ feeType: 'tuition', amount: 3000, gradeLevels: ['2'] }),
    fee({ feeType: 'lab', amount: 500, isActive: false, taxRate: 13 }),
  ]

  it("gives the rate for the students' grades", () => {
    expect(standardRate(structures, 'transport', ['2'])).toEqual({ amounts: [900], frequency: 'monthly', taxed: false })
    expect(standardRate(structures, 'transport', ['2', '9']).amounts).toEqual([900, 1200])
  })

  it('treats a fee type as taxed when any active structure taxes it, whatever the grade (the server rule)', () => {
    expect(standardRate(structures, 'tuition', ['2']).taxed).toBe(true)
    expect(standardRate(structures, 'lab', ['2']).taxed).toBe(false)
  })
})

describe('form helpers', () => {
  it('splits evenly to the paisa, the remainder on the first shares', () => {
    expect(splitEvenly(30000, 3)).toEqual([10000, 10000, 10000])
    expect(splitEvenly(100, 3)).toEqual([33.34, 33.33, 33.33])
  })

  it('spots a BS year typed as AD', () => {
    expect(looksLikeBsYear('2083-07-23')).toBe(true)
    expect(looksLikeBsYear('2026-11-08')).toBe(false)
  })

  it('suggests a name only when it is safe: a linked family, or one student', () => {
    const a = { studentId: 'a', studentName: 'Abishek Kumar Thakur' }
    const b = { studentId: 'b', studentName: 'Aman Thakur' }
    expect(suggestTitle([a, b], '2083/84')).toBe('')
    expect(suggestTitle([a, b], '2083/84', 'Thakur')).toBe('Thakur family 2083/84')
    expect(suggestTitle([a], '2083/84')).toBe('Abishek Kumar Thakur 2083/84')
    expect(suggestTitle([a, b], '2083/84', 'Chaudhary family (E2E)')).toBe('Chaudhary family (E2E) 2083/84')
  })
})
