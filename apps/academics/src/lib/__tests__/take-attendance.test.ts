import { describe, expect, it } from 'vitest'
import { classCode, descriptorOf, lostMarks, parseTakeAttendanceSearch, rollEntries, statusOf } from '../take-attendance'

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
    expect(descriptorOf(null)).toBe('In Attendance')
    expect(statusOf('Tardy')).toBe('late')
    expect(statusOf('Unexcused Absence')).toBe('absent')
    expect(statusOf('In Attendance')).toBe('present')
  })

  it('builds seats in roll order, leaves students on approved leave off, and keeps the arrival time', () => {
    const rows = rollEntries(S, { a: { status: 'late', reason: '', note: '' } }, { a: '2027-02-10T15:12:00.000Z' }, new Set(['c']))
    expect(rows.map((r) => r.name)).toEqual(['Owen Wright', 'Simon Myers'])
    expect(rows[0]).toMatchObject({ firstName: 'Owen', attendanceEventCategoryDescriptor: 'Tardy', arrivalTime: '2027-02-10T15:12:00.000Z', rollNumber: '6' })
    expect(rows[1].attendanceEventCategoryDescriptor).toBe('In Attendance')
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
  })
})
