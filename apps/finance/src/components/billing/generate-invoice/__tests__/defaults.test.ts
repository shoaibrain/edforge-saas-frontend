import { describe, it, expect } from 'vitest'
import { defaultAcademicYear, defaultDetails } from '../types'

describe('defaultAcademicYear', () => {
  it('picks the current year even when the API lists another year first', () => {
    expect(
      defaultAcademicYear([
        { name: '2027-2028', isCurrent: false },
        { name: '2026-2027', isCurrent: true },
      ]),
    ).toBe('2026-2027')
  })

  it('falls back to the first year when none is marked current', () => {
    expect(defaultAcademicYear([{ name: '2027-2028' }, { name: '2026-2027' }])).toBe('2027-2028')
  })

  it('is empty when the school has no academic years', () => {
    expect(defaultAcademicYear([])).toBe('')
  })
})

describe('defaultDetails', () => {
  it('states the balance brought forward on issued invoices unless turned off', () => {
    expect(defaultDetails().includeBalanceBroughtForward).toBe(true)
  })
})
