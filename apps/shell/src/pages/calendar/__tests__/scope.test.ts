import { describe, expect, it } from 'vitest'
import { schoolDaysInRange } from '../status'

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
