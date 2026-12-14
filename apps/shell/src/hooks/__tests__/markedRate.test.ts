import { describe, expect, it } from 'vitest'
import { markedRate } from '../useHomeData'

describe('markedRate (edforge#1769)', () => {
  const base = { attendanceRate: 50, totalStudents: 100, totalRecorded: 50 }

  it('derives it from the day figures when the server sends none', () => {
    expect(markedRate(base)).toBe(100)
    expect(markedRate({ ...base, totalRecorded: 0 })).toBeNull()
  })

  it('takes the server markedRate, including null for a day nobody marked', () => {
    expect(markedRate({ ...base, markedRate: 91.5 })).toBe(91.5)
    expect(markedRate({ ...base, markedRate: null })).toBeNull()
  })
})
