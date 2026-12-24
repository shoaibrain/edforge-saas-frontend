import { describe, expect, it } from 'vitest'
import { checkInClock, checkInInstant, classCode, descriptorOf, leaveGroups, lostMarks, onLeaveToday, parseTakeAttendanceSearch, rollEntries, statusOf, untilWords } from '../take-attendance'

const S = [
  { studentId: 'a', name: 'Owen Wright', number: 'SR 2024-0101', roll: '6' },
  { studentId: 'b', name: 'Simon Myers', number: 'SR 2024-0102', roll: '8' },
  { studentId: 'c', name: 'Zoe Morris', number: 'SR 2024-0103', roll: '3' },
]

describe('take attendance', () => {
  it('maps the stored statuses to Ed-Fi attendance categories and back', () => {
    expect(descriptorOf('present')).toBe('In Attendance')
    expect(descriptorOf('late')).toBe('Tardy')
    expect(descriptorOf('absent')).toBe('Unexcused Absence')
    expect(descriptorOf('excused')).toBe('Excused Absence')
    expect(descriptorOf(null)).toBeNull()
    expect(statusOf('Tardy')).toBe('late')
    expect(statusOf('Unexcused Absence')).toBe('absent')
    expect(statusOf('In Attendance')).toBe('present')
  })

  it('builds seats in roll order, leaves students on approved leave off, and keeps the arrival time', () => {
    const rows = rollEntries(S, { a: { status: 'late', reason: '', note: '' } }, { a: '2027-02-10T15:12:00.000Z' }, new Set(['c']))
    expect(rows.map((r) => r.name)).toEqual(['Owen Wright', 'Simon Myers'])
    expect(rows[0]).toMatchObject({ firstName: 'Owen', attendanceEventCategoryDescriptor: 'Tardy', arrivalTime: '2027-02-10T15:12:00.000Z', rollNumber: '6' })
    // No mark is no mark, never here by assumption.
    expect(rows[1].attendanceEventCategoryDescriptor).toBeNull()
  })

  it('names only the marks Cancel would lose: on a day with nothing saved, here loses nothing', () => {
    const entries = { a: { status: 'late' as const, reason: '', note: '' }, b: { status: 'absent' as const, reason: '', note: '' }, c: { status: 'present' as const, reason: '', note: '' } }
    expect(lostMarks(S, ['a', 'b', 'c'], entries, true)).toEqual([
      { name: 'Owen Wright', status: 'late' },
      { name: 'Simon Myers', status: 'absent' },
    ])
    expect(lostMarks(S, ['c'], entries, true)).toEqual([])
    expect(lostMarks(S, ['c'], entries, false)).toEqual([{ name: 'Zoe Morris', status: 'present' }])
  })

  it('shortens the class name for the phone title and reads the saved page from the address', () => {
    expect(classCode('Grade 8 B', 'Grade')).toBe('8 B')
    expect(classCode('Kindergarten', 'Grade')).toBe('Kindergarten')
    expect(parseTakeAttendanceSearch({ saved: '1' })).toEqual({ saved: 1 })
    expect(parseTakeAttendanceSearch({ saved: 'x' })).toEqual({})
    expect(parseTakeAttendanceSearch({ day: '2027-02-09' })).toEqual({ day: '2027-02-09' })
    expect(parseTakeAttendanceSearch({ day: 'yesterday' })).toEqual({})
  })
})

describe('check-in times', () => {
  it('reads a saved "09:36" as that time on the school day, in the school zone', () => {
    expect(checkInInstant('2027-02-10', '09:36', 'America/Denver')).toBe('2027-02-10T16:36:00.000Z')
    expect(checkInClock('2027-02-10T16:36:00.000Z', 'America/Denver')).toBe('09:36')
  })
  it('gives nothing for a missing or odd time', () => {
    expect(checkInInstant('2027-02-10', undefined, 'America/Denver')).toBeNull()
    expect(checkInInstant('2027-02-10', 'soon', 'America/Denver')).toBeNull()
  })
})

describe('leave on the day', () => {
  const roster = new Set(['zoe', 'owen'])
  const base = { fromDate: '2027-02-10', toDate: '2027-02-12', category: 'sick' }
  it('keeps asked and granted leave covering the day, for students on this roll only', () => {
    const got = onLeaveToday(
      [
        { ...base, studentId: 'zoe', status: 'pending' },
        { ...base, studentId: 'owen', status: 'rejected' },
        { ...base, studentId: 'other', status: 'approved' },
        { ...base, studentId: 'owen', status: 'approved', fromDate: '2027-02-11' },
      ],
      '2027-02-10',
      roster,
    )
    expect(got.map((l) => l.studentId)).toEqual(['zoe'])
  })
  it('says the last day as a weekday within the week', () => {
    expect(untilWords('2027-02-12', '2027-02-10', 'en-US')).toBe('Friday')
    expect(untilWords('2027-02-22', '2027-02-10', 'en-US')).toBe('Feb 22')
  })
  it('groups by kind, end day and whether it is only asked', () => {
    const g = leaveGroups([
      { ...base, studentId: 'zoe', status: 'pending' },
      { ...base, studentId: 'owen', status: 'pending' },
      { ...base, studentId: 'ann', status: 'approved' },
    ])
    expect(g).toEqual([
      { asked: true, category: 'sick', toDate: '2027-02-12', ids: ['zoe', 'owen'] },
      { asked: false, category: 'sick', toDate: '2027-02-12', ids: ['ann'] },
    ])
  })
})

describe('the day in the address', () => {
  it('keeps a real day and drops one that is not', () => {
    expect(parseTakeAttendanceSearch({ day: '2027-02-09' }).day).toBe('2027-02-09')
    for (const day of ['2027-00-00', '2027-02-30', '2027-13-01', 'yesterday']) expect(parseTakeAttendanceSearch({ day }).day).toBeUndefined()
  })
})
