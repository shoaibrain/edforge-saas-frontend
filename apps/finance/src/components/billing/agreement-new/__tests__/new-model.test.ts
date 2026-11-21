import { describe, it, expect } from 'vitest'
import type { FeeStructure } from '@edforge/types'
import { nameFor, priceView, splitTotal, termChoices } from '../new-model'
import { initialWizardState } from '../../agreements/wizard-types'

const year = { name: '2083', startDate: '2026-04-14', endDate: '2027-04-13' }

describe('termChoices', () => {
  it('offers the rest of the year, the whole year and the terms not yet over', () => {
    const c = termChoices(year, [
      { id: 't1', name: 'First term', startDate: '2026-04-14', endDate: '2026-07-31' },
      { id: 't2', name: 'Second term', startDate: '2026-08-01', endDate: '2026-12-15' },
    ], '2026-11-21')
    expect(c.map((x) => x.id)).toEqual(['rest', 'year', 'term:t2'])
    expect(c[0]).toMatchObject({ from: '2026-11-21', to: '2027-04-13' })
  })

  it('offers nothing without a year', () => {
    expect(termChoices(undefined, [], '2026-11-21')).toEqual([])
  })
})

describe('splitTotal', () => {
  it('splits like standard, giving the rounding paisa to the largest share', () => {
    expect(splitTotal(20000, [17400, 12000], 'standard')).toEqual([11836.74, 8163.26])
    expect(splitTotal(100, [1, 1, 1], 'standard').reduce((a, b) => a + b, 0)).toBeCloseTo(100, 2)
  })

  it('splits equally, and equally when there is no standard to follow', () => {
    expect(splitTotal(10000, [3, 1], 'equal')).toEqual([5000, 5000])
    expect(splitTotal(10000, [0, 0], 'standard')).toEqual([5000, 5000])
  })
})

describe('priceView', () => {
  const structures = [
    { id: 'ex', feeType: 'exam', name: 'Examination', amount: 2000, frequency: 'quarterly', isActive: true, gradeLevels: [] },
    { id: 'tr', feeType: 'transport', name: 'Transport', amount: 900, frequency: 'monthly', isActive: true, gradeLevels: [] },
  ] as unknown as FeeStructure[]

  it('sets each child against standard for the term, and the whole agreement', () => {
    const state = {
      ...initialWizardState(),
      members: [{ studentId: 'a', studentName: 'Aadesh Chaudhary', gradeLevel: '3' }, { studentId: 'b', studentName: 'Aashik Chaudhary', gradeLevel: '2' }],
      coveredFeeTypes: ['exam', 'transport'],
      effectiveFrom: '2026-04-14',
      effectiveTo: '2027-04-13',
      totalAmount: '20000',
      allocation: { a: '10000', b: '10000' },
    } as typeof initialWizardState extends () => infer S ? S : never
    const v = priceView(state, structures, 'ad')
    expect(v.children.every((c) => c.standard > 0 && !c.noStandard)).toBe(true)
    expect(v.agreedTotal).toBe(20000)
    expect(v.off).toBe(v.standardTotal - 20000)
  })
})

describe('nameFor', () => {
  it('names siblings by their surname and the year', () => {
    expect(nameFor([{ studentId: 'a', studentName: 'Aadesh Chaudhary' }, { studentId: 'b', studentName: 'Aashik Chaudhary' }], '2083')).toBe('Chaudhary siblings 2083')
  })
  it('falls back to the family or the one child', () => {
    expect(nameFor([{ studentId: 'a', studentName: 'Aadesh Chaudhary' }], '2083')).toBe('Aadesh Chaudhary 2083')
    expect(nameFor([{ studentId: 'a', studentName: 'Ram Thapa' }, { studentId: 'b', studentName: 'Sita Rai' }], '2083', 'Thapa')).toBe('Thapa family 2083')
  })
})
