/**
 * At risk is below 90 % term to date, and the attendance target is the same
 * line (S3-01, owner decision Q7).
 */
import { describe, expect, it } from 'vitest'
import { ATTENDANCE_TARGET, LOW_ATTENDANCE_THRESHOLD, atRiskWindow } from '../attendance'

const atRisk = (rate: number) => rate < LOW_ATTENDANCE_THRESHOLD

const TERMS = [
  { startDate: '2026-04-14', endDate: '2026-07-15' },
  { startDate: '2026-07-16', endDate: '2026-10-15' },
  { startDate: '2026-10-25', endDate: '2027-01-13' },
]

describe('at risk (S3-01)', () => {
  it('counts 89.9 % as at risk and 90 % as not', () => {
    expect(atRisk(89.9)).toBe(true)
    expect(atRisk(90)).toBe(false)
  })

  it('draws the target on the same line', () => {
    expect(LOW_ATTENDANCE_THRESHOLD).toBe(90)
    expect(ATTENDANCE_TARGET).toBe(LOW_ATTENDANCE_THRESHOLD)
  })
})

describe('atRiskWindow', () => {
  it('runs from the start of the term holding today to today', () => {
    expect(atRiskWindow('2026-08-20', TERMS)).toEqual({ from: '2026-07-16', to: '2026-08-20' })
    expect(atRiskWindow('2026-07-16', TERMS)).toEqual({ from: '2026-07-16', to: '2026-07-16' })
  })

  it('keeps the term that ended last between terms', () => {
    expect(atRiskWindow('2026-10-20', TERMS)).toEqual({ from: '2026-07-16', to: '2026-10-20' })
  })

  it('reads the terms in any order', () => {
    expect(atRiskWindow('2026-11-30', [...TERMS].reverse())).toEqual({ from: '2026-10-25', to: '2026-11-30' })
  })

  it('falls back to the year so far before the first term or with no terms', () => {
    expect(atRiskWindow('2026-04-10', TERMS, '2026-04-01')).toEqual({ from: '2026-04-01', to: '2026-04-10' })
    expect(atRiskWindow('2026-05-01', [], '2026-04-14')).toEqual({ from: '2026-04-14', to: '2026-05-01' })
  })

  it('is null with no term begun and no year start', () => {
    expect(atRiskWindow('2026-05-01', [])).toBeNull()
    expect(atRiskWindow('2026-04-01', TERMS)).toBeNull()
    expect(atRiskWindow('2026-04-01', undefined, '2026-04-14')).toBeNull()
  })
})
