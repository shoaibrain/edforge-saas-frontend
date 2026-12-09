import { describe, expect, it } from 'vitest'
import { CANT_SIGN_IN_STATES, cantSignIn, staffCantSignInFromSummary } from './staff-utils'

describe('staffCantSignInFromSummary (#777 QA 2)', () => {
  it('no login, invited and login off, when everyone on the summary is on staff', () => {
    expect(staffCantSignInFromSummary({ byEmploymentStatus: { active: 18, on_leave: 1, suspended: 1 }, byAccessStatus: { none: 3, invited: 2, active: 14, disabled: 1 } })).toBe(6)
  })

  it('unknown while anyone on it has left: the access counts include them', () => {
    expect(staffCantSignInFromSummary({ byEmploymentStatus: { active: 19, terminated: 6 }, byAccessStatus: { none: 3, invited: 12, active: 6, disabled: 4 } })).toBeUndefined()
    expect(staffCantSignInFromSummary({ byEmploymentStatus: { active: 5, resigned: 1 }, byAccessStatus: { none: 1 } })).toBeUndefined()
    expect(staffCantSignInFromSummary({ byEmploymentStatus: { active: 5, retired: 1 }, byAccessStatus: { none: 1 } })).toBeUndefined()
  })

  it('unknown without access or employment counts, and zero for an empty school', () => {
    expect(staffCantSignInFromSummary(undefined)).toBeUndefined()
    expect(staffCantSignInFromSummary({ byEmploymentStatus: { active: 4 } })).toBeUndefined()
    expect(staffCantSignInFromSummary({ byAccessStatus: { none: 1 } })).toBeUndefined()
    expect(staffCantSignInFromSummary({ byEmploymentStatus: {}, byAccessStatus: { none: 0, invited: 0, active: 0, disabled: 0 } })).toBe(0)
  })
  it("with the server's on-staff scope, exact whoever has left (#1612)", () => {
    expect(staffCantSignInFromSummary({ byEmploymentStatus: { active: 19, terminated: 6 }, byAccessStatus: { none: 3, invited: 11, active: 5, disabled: 0 }, byAccessStatusScope: 'on_staff' })).toBe(14)
    expect(staffCantSignInFromSummary({ byEmploymentStatus: { active: 18, on_leave: 1, suspended: 1 }, byAccessStatus: { none: 3, invited: 2, active: 14, disabled: 1 }, byAccessStatusScope: 'on_staff' })).toBe(6)
    expect(staffCantSignInFromSummary({ byAccessStatus: { none: 1 }, byAccessStatusScope: 'on_staff' })).toBe(1)
    expect(staffCantSignInFromSummary({ byAccessStatusScope: 'on_staff' })).toBeUndefined()
  })

  it('an unknown scope keeps the old rule', () => {
    expect(staffCantSignInFromSummary({ byEmploymentStatus: { active: 19, terminated: 6 }, byAccessStatus: { none: 3 }, byAccessStatusScope: 'all' })).toBeUndefined()
  })
})

describe('cantSignIn (W2-E1, S3-15)', () => {
  it('no login, invited and login off cannot sign in', () => {
    expect(['none', 'invited', 'disabled'].map(cantSignIn)).toEqual([true, true, true])
    expect([...CANT_SIGN_IN_STATES]).toEqual(['none', 'invited', 'disabled'])
  })

  it('an active login can, and an unknown one is not counted', () => {
    expect([cantSignIn('active'), cantSignIn('unknown'), cantSignIn(undefined), cantSignIn(null)]).toEqual([false, false, false, false])
  })

  it('the summary figure counts the same states', () => {
    const byAccessStatus = { none: 2, invited: 3, active: 9, disabled: 4 }
    const expected = Object.entries(byAccessStatus).filter(([k]) => cantSignIn(k)).reduce((n, [, v]) => n + v, 0)
    expect(staffCantSignInFromSummary({ byAccessStatus, byAccessStatusScope: 'on_staff' })).toBe(expected)
  })
})
