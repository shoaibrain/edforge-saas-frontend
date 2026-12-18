import { describe, expect, it } from 'vitest'
import { averageOf, markSavedLine } from '../saved-line'

const t = (key: string, v?: Record<string, unknown>) =>
  key === 'p5.marks.savedAt' ? `Saved at ${v?.time}` : `average ${v?.avg} from ${v?.value} ${v?.count === 1 ? 'total' : 'totals'}`

describe('the marks saved line (S11-06)', () => {
  it('averages the entered totals to one decimal, and gives no average for none (never a 0)', () => {
    expect(averageOf([30, 31, 34])).toEqual({ value: 31.7, of: 3 })
    expect(averageOf([])).toBeNull()
  })

  it('says when it was saved and the average it came from', () => {
    const at = new Date('2026-12-07T10:47:00').getTime()
    expect(markSavedLine(at, { value: 31.5, of: 24 }, t, 'en', String)).toMatch(/^Saved at .+ · average 31.5 from 24 totals$/)
    expect(markSavedLine(at, null, t, 'en', String)).toMatch(/^Saved at [^·]+$/)
  })
})
