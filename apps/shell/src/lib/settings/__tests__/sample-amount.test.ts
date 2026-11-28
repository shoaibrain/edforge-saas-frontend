import { describe, expect, it } from 'vitest'
import { sampleAmount } from '../sample-amount'
import { countedSchools, SCHOOL_PAGE_SIZE } from '../school-count'

describe('sampleAmount', () => {
  it("prints the workspace's currency and grouping, in the reader's digits", () => {
    expect(sampleAmount('NPR', 'south_asian', 'en')).toBe('NPR 1,25,000.00')
    expect(sampleAmount('USD', 'international', 'en')).toBe('USD 125,000.00')
    expect(sampleAmount('NPR', 'south_asian', 'ne')).toBe('NPR १,२५,०००.००')
  })
})

describe('countedSchools', () => {
  it('gives no number when the list may be short (a full page) or failed', () => {
    expect(countedSchools([1, 2, 3], false)).toBe(3)
    expect(countedSchools([1, 2, 3], true)).toBeNull()
    expect(countedSchools(Array.from({ length: SCHOOL_PAGE_SIZE }), false)).toBeNull()
  })
})
