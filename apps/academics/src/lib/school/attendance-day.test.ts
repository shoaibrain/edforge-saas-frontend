import { describe, expect, it } from 'vitest'
import { isSchoolDay } from './attendance-day'

const saturdayOff = [6]

describe('isSchoolDay', () => {
  it('the calendar decides when it knows the day', () => {
    expect(isSchoolDay('2026-11-14', new Map([['2026-11-14', true]]), saturdayOff)).toBe(true)
    expect(isSchoolDay('2026-11-13', new Map([['2026-11-13', false]]), saturdayOff)).toBe(false)
  })
  it('otherwise the weekend does', () => {
    expect(isSchoolDay('2026-11-14', new Map(), saturdayOff)).toBe(false)
    expect(isSchoolDay('2026-11-15', new Map(), saturdayOff)).toBe(true)
  })
})
