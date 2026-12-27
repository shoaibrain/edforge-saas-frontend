import { describe, expect, it } from 'vitest'
import { countdownWords, morningWords, seatsSaid, signedIn, teacherDay } from '../first-days'

const person = (staffId: string, accessStatus: string, over = {}) => ({ staffId, firstName: staffId, lastSurname: 'Cooper', accessStatus, ...over })

describe('the countdown', () => {
  const staff = [
    person('a', 'active'),
    person('b', 'invited', { telephones: [{ telephoneNumber: '555-0100', telephoneNumberTypeDescriptor: 'mobile' }] }),
    person('c', 'none'),
    person('d', 'invited', { employmentStatus: 'terminated' }),
  ]
  const homerooms = [{ name: '11 A', teacherId: 'b' }, { name: '6 B', teacherId: 'a' }]

  it('counts who has signed in, homeroom teachers first among those who have not', () => {
    const got = signedIn(staff, homerooms)
    expect([got.total, got.signed.length]).toEqual([3, 1])
    expect(got.waiting.map((p) => [p.staffId, p.line, p.phone])).toEqual([['b', 'Homeroom 11 A', '555-0100'], ['c', '', undefined]])
  })

  it('names the weekday within a week, the date before that', () => {
    const got = signedIn(staff, homerooms)
    expect(countdownWords('2026-08-21', '2026-08-24', homerooms, got.total, got.signed)).toEqual({
      headline: 'Monday is the first day',
      line: '1 of 3 staff have signed in, and 1 of 2 homerooms are ready.',
    })
    expect(countdownWords('2026-08-01', '2026-08-24', [], 3, []).headline).toBe('August 24 is the first day')
  })
})

describe('the first morning', () => {
  it('counts the classes in and the students here', () => {
    expect(
      morningWords([
        { sectionId: 'a', studentCount: 17, recordedCount: 17, presentCount: 16 },
        { sectionId: 'b', studentCount: 18, recordedCount: 0 },
      ]),
    ).toEqual({ waiting: ['b'], headline: '1 of 2 classes are in', line: '16 of 35 students are here so far.' })
  })
})

describe('a teacher before the first day', () => {
  it('lists their lessons in order, attendance first in their own class', () => {
    const got = teacherDay('2026-08-21', '2026-08-24', 'Grade 8 B', [
      { sectionName: 'Grade 10 A', courseName: 'Science', room: 'Room 208', startTime: '11:00' },
      { sectionName: 'Grade 8 B', courseName: 'Math', room: 'Room 203', startTime: '09:30' },
    ])
    expect([got.when, got.title]).toEqual(['Monday', 'Your Monday'])
    expect(got.rows.map((r) => [r.time, r.what, r.where])).toEqual([
      ['09:30', 'Grade 8 B', 'Attendance, then Math · Room 203'],
      ['11:00', 'Grade 10 A', 'Science · Room 208'],
    ])
    expect([seatsSaid(17, 0), seatsSaid(17, 2)]).toEqual(['All 17 are here', '15 here, 2 absent'])
  })
})
