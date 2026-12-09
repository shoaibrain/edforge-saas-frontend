import { describe, expect, it } from 'vitest'
import { backlogDaysOf, backlogDaysValid } from '../backlog'

describe('the attendance backlog window (R4B-4)', () => {
  it('takes whole school days from 1 to 30', () => {
    expect(['1', '5', '30', ' 12 '].map(backlogDaysValid)).toEqual([true, true, true, true])
    expect(['0', '31', '2.5', '', 'x', '-3'].map(backlogDaysValid)).toEqual([false, false, false, false, false, false])
  })
  it("reads the school's own window, else the server's default of 5", () => {
    expect(backlogDaysOf({ attendanceBacklogDays: 12 })).toBe(12)
    expect(backlogDaysOf({})).toBe(5)
    expect(backlogDaysOf({ attendanceBacklogDays: 99 })).toBe(5)
    expect(backlogDaysOf(null)).toBe(5)
  })
})
