import { describe, expect, it } from 'vitest'
import { evenParts, planWithinWindow } from '../instalment-plan'

describe('evenParts', () => {
  it('splits in whole paisa and the last part takes the rounding', () => {
    const parts = evenParts(100, 3, '2027-01-10', 30)
    expect(parts.map((p) => p.amount)).toEqual([33.33, 33.33, 33.34])
    expect(parts.map((p) => p.dueDate)).toEqual(['2027-01-10', '2027-02-09', '2027-03-11'])
  })
  it('refuses a bad count, interval, date or total', () => {
    expect(evenParts(100, 1, '2027-01-10', 30)).toEqual([])
    expect(evenParts(100, 13, '2027-01-10', 30)).toEqual([])
    expect(evenParts(100, 3, '2027-01-10', 0)).toEqual([])
    expect(evenParts(100, 3, 'soon', 30)).toEqual([])
    expect(evenParts(0.02, 3, '2027-01-10', 30)).toEqual([])
  })
})

describe('planWithinWindow', () => {
  it('needs the first part from today and the last within 180 days', () => {
    const parts = evenParts(900, 3, '2027-01-10', 30)
    expect(planWithinWindow(parts, '2027-01-01')).toBe(true)
    expect(planWithinWindow(parts, '2027-01-11')).toBe(false)
    expect(planWithinWindow(evenParts(900, 12, '2027-01-10', 30), '2027-01-01')).toBe(false)
  })
})
