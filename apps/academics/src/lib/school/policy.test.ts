import { describe, expect, it } from 'vitest'
import { defaultPolicy, isPrePrimary, isPrePrimaryCourse, letterBands, letterFor, passMark, roundPercent, type PolicyLike } from './policy'

const neb: PolicyLike = {
  isDefault: true,
  minimumPassingGrade: 35,
  roundingRule: 'nearest',
  letterGrades: [
    { letter: 'A+', minPercentage: 90, maxPercentage: 100, gpaPoints: 4 },
    { letter: 'A', minPercentage: 80, maxPercentage: 89.99, gpaPoints: 3.6 },
    { letter: 'B+', minPercentage: 70, maxPercentage: 79.99, gpaPoints: 3.2 },
    { letter: 'B', minPercentage: 60, maxPercentage: 69.99, gpaPoints: 2.8 },
    { letter: 'C+', minPercentage: 50, maxPercentage: 59.99, gpaPoints: 2.4 },
    { letter: 'C', minPercentage: 40, maxPercentage: 49.99, gpaPoints: 2 },
    { letter: 'D+', minPercentage: 35, maxPercentage: 39.99, gpaPoints: 1.6 },
    { letter: 'D', minPercentage: 20, maxPercentage: 34.99, gpaPoints: 1.2 },
    { letter: 'E', minPercentage: 0, maxPercentage: 19.99, gpaPoints: 0.8 },
    { letter: 'NG', minPercentage: 0, maxPercentage: 0, gpaPoints: 0, isPassing: false, isTerminalFail: true },
  ],
}

describe('defaultPolicy', () => {
  it('picks the default, else the first, else null', () => {
    expect(defaultPolicy([{ id: 1 }, { id: 2, isDefault: true }] as Array<{ id: number; isDefault?: boolean }>)?.id).toBe(2)
    expect(defaultPolicy([{ id: 1 }] as Array<{ id: number; isDefault?: boolean }>)?.id).toBe(1)
    expect(defaultPolicy([])).toBeNull()
    expect(defaultPolicy(undefined)).toBeNull()
  })
})

describe('roundPercent', () => {
  it('rounds to two decimals by the rule', () => {
    expect(roundPercent(79.995)).toBe(80)
    expect(roundPercent(79.994)).toBe(79.99)
    expect(roundPercent(79.991, 'up')).toBe(80)
    expect(roundPercent(79.999, 'down')).toBe(79.99)
    expect(roundPercent(35, 'down')).toBe(35)
  })
})

describe('letterFor', () => {
  it('rounds before matching, so 89.995 is A+', () => {
    expect(letterFor(89.995, neb)?.letter).toBe('A+')
    expect(letterFor(89.994, neb)?.letter).toBe('A')
  })

  it('places the pass mark on the lowest passing letter', () => {
    expect(letterFor(35, neb)).toMatchObject({ letter: 'D+', passing: true })
    expect(letterFor(34.99, neb)).toMatchObject({ letter: 'D', passing: false })
    expect(letterFor(0, neb)?.letter).toBe('E')
  })

  it('never matches a terminal-fail letter by percent', () => {
    expect(letterBands(neb).map((b) => b.letter)).not.toContain('NG')
  })

  it('returns null outside 0–100 or without a scale', () => {
    expect(letterFor(-1, neb)).toBeNull()
    expect(letterFor(101, neb)).toBeNull()
    expect(letterFor(50, null)).toBeNull()
    expect(letterFor(Number.NaN, neb)).toBeNull()
  })

  it('takes isPassing from the policy when it is set', () => {
    const p: PolicyLike = { minimumPassingGrade: 35, letterGrades: [{ letter: 'D', minPercentage: 20, maxPercentage: 100, gpaPoints: 1, isPassing: true }] }
    expect(letterFor(25, p)?.passing).toBe(true)
  })
})

describe('passMark', () => {
  it('reads the policy minimum', () => {
    expect(passMark(neb)).toBe(35)
    expect(passMark({})).toBeNull()
  })
})

describe('isPrePrimary', () => {
  it('knows the operational and canonical pre-primary codes', () => {
    for (const g of ['PG', 'NUR', 'LKG', 'UKG', 'ECD', 'PPC', 'PK', 'K', 'KG', 'ukg', 'k']) expect(isPrePrimary(g)).toBe(true)
    for (const g of ['1', '10', '', undefined]) expect(isPrePrimary(g)).toBe(false)
  })

  it('treats a course as pre-primary only when every grade is', () => {
    expect(isPrePrimaryCourse(['LKG', 'UKG'])).toBe(true)
    expect(isPrePrimaryCourse(['ECD', 'PPC', 'PK', 'K'])).toBe(true)
    expect(isPrePrimaryCourse(['K', '1'])).toBe(false)
    expect(isPrePrimaryCourse(['UKG', '1'])).toBe(false)
    expect(isPrePrimaryCourse([])).toBe(false)
  })
})
