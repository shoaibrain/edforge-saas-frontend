import { describe, expect, it } from 'vitest'
import { schoolDaysIn, schoolDaysInRange } from '../status'

const week = ['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19']

describe('school days in a week or term (SET-B12b/c)', () => {
  it('counts only the days the ledger knows to be instructional', () => {
    expect(
      schoolDaysIn(week, {
        '2026-12-13': { instructional: false, reason: 'weekend' },
        '2026-12-14': { instructional: true },
        '2026-12-15': { instructional: true },
        '2026-12-16': { instructional: false, reason: 'holiday', name: 'Bibah Panchami' },
        '2026-12-17': { instructional: true },
        '2026-12-18': { instructional: true },
        '2026-12-19': { instructional: false, reason: 'weekend' },
      }),
    ).toBe(4)
  })

  it('has no figure when the ledger was not read, and counts a day it does not know as no school day', () => {
    expect(schoolDaysIn(week, undefined)).toBeUndefined()
    expect(schoolDaysIn(week, {})).toBeUndefined()
    expect(schoolDaysIn(week, { '2026-12-14': { instructional: true } })).toBe(1)
  })
})

describe('school days in a term (SET-B12c)', () => {
  it('counts the term span from the year ledger, inclusive', () => {
    const ledger = {
      '2026-10-31': { instructional: true },
      '2026-11-01': { instructional: true },
      '2026-11-02': { instructional: false, reason: 'holiday' as const },
      '2027-01-31': { instructional: true },
      '2027-02-01': { instructional: true },
    }
    expect(schoolDaysInRange('2026-11-01', '2027-01-31', ledger)).toBe(2)
  })

  it('has no figure until the ledger is read', () => {
    expect(schoolDaysInRange('2026-11-01', '2027-01-31', undefined)).toBeUndefined()
    expect(schoolDaysInRange('2026-11-01', '2027-01-31', {})).toBeUndefined()
  })
})
