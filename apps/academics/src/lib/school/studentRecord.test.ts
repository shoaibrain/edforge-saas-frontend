import { describe, expect, it } from 'vitest'
import { homeClassroom, longestAbsentRun, todayMark } from './studentRecord'

describe('the student record glance (S8-10)', () => {
  it("reads today's school mark over a period mark, and null when unmarked", () => {
    const records = [
      { date: '2026-12-01', status: 'late', sectionId: 'maths' },
      { date: '2026-12-01T00:00:00Z', status: 'present' },
    ]
    expect(todayMark(records, '2026-12-01')).toBe('present')
    expect(todayMark(records, '2026-12-02')).toBeNull()
    expect(todayMark(undefined, '2026-12-01')).toBeNull()
  })

  it('counts absences in a row across unmarked days, broken only by a marked day', () => {
    expect(longestAbsentRun([])).toBe(0)
    expect(
      longestAbsentRun([
        { date: '2026-11-30', status: 'absent' },
        { date: '2026-11-27', status: 'absent' },
        { date: '2026-11-26', status: 'present' },
        { date: '2026-12-01', status: 'absent' },
      ]),
    ).toBe(3)
    expect(
      longestAbsentRun([
        { date: '2026-11-27', status: 'absent' },
        { date: '2026-11-30', status: 'excused' },
        { date: '2026-12-01', status: 'absent' },
      ]),
    ).toBe(1)
  })

  it('finds the classroom without a subject, or the only one, and never guesses', () => {
    const home = { classroomId: 'h', name: 'Grade 5 A' }
    const maths = { classroomId: 'm', name: '5 A Maths', subject: 'Maths' }
    const english = { classroomId: 'e', name: '5 A English', subject: 'English' }
    expect(homeClassroom([maths, home])).toBe(home)
    expect(homeClassroom([maths])).toBe(maths)
    expect(homeClassroom([maths, english])).toBeNull()
    expect(homeClassroom(undefined)).toBeNull()
  })
})
