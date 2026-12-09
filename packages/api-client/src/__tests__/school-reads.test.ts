import { describe, it, expect } from 'vitest'
import { currentAcademicYearKey, schoolConfigurationKey, SCHOOL_READ_STALE_MS } from '../school-reads'

describe('school reads', () => {
  it('keeps the keys the shell context has always used', () => {
    expect(currentAcademicYearKey('s-1')).toEqual(['currentAcademicYear', 's-1'])
    expect(schoolConfigurationKey('s-1')).toEqual(['schoolConfiguration', 's-1'])
  })

  it('holds both reads fresh for ten minutes', () => {
    expect(SCHOOL_READ_STALE_MS).toBe(600_000)
  })
})
