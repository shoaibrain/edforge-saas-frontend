import { describe, expect, it } from 'vitest'
import { absencesByStudent, attendanceTaken, listGuardian, noWord, telHref } from './absent-today'

describe('absent today', () => {
  it('takes what home said from the reason, else the note, and knows who nobody has explained', () => {
    const out = absencesByStudent([
      { studentId: 'a', status: 'absent' },
      { studentId: 'b', status: 'absent', excuseReason: 'Fever', notes: 'called' },
      { studentId: 'c', status: 'absent', excuseReason: ' ', notes: 'Dentist' },
      { studentId: 'd', status: 'excused' },
    ])
    expect([...out.values()].map((a) => [a.word, noWord(a)])).toEqual([[null, true], ['Fever', false], ['Dentist', false], [null, false]])
  })

  it('dials a whole number only, never a masked one', () => {
    expect(telHref('(970) 555-0110')).toBe('tel:9705550110')
    expect(telHref('+977 98-4100-0000')).toBe('tel:+9779841000000')
    expect(telHref('(970) •••-0110')).toBeNull()
    expect(telHref(null)).toBeNull()
  })

  it('never offers the number of a guardian marked no contact', () => {
    const marked = { id: 'a', isPrimary: true, contactRestricted: true }
    const other = { id: 'b', isPrimary: false }
    expect(listGuardian([marked, other])).toEqual({ guardian: other, mayCall: true })
    expect(listGuardian([marked])).toEqual({ guardian: marked, mayCall: false })
    expect(listGuardian(undefined)).toEqual({ guardian: undefined, mayCall: true })
  })

  it('counts the classes due today and those still to take attendance', () => {
    expect(
      attendanceTaken([
        { sectionId: '1', isComplete: true },
        { sectionId: '2', isComplete: false },
        { sectionId: '3', isComplete: false, expected: false },
        { sectionId: '4', isComplete: false, keepsDailyRegister: false },
      ]),
    ).toEqual({ due: 2, waiting: ['2'], started: false })
  })

  it('knows a day has started from a save in any class, due or not, complete or not', () => {
    const saved = { sectionId: '9', isComplete: false, expected: false, recordedCount: 13 }
    expect(attendanceTaken([{ sectionId: '1', isComplete: false, recordedCount: 0 }, saved]).started).toBe(true)
  })
})

it('a family that asked for leave has sent word; unread requests leave only "no reason"', () => {
  const records = [{ studentId: 'a', status: 'absent' }, { studentId: 'b', status: 'absent', excuseReason: 'Fever' }]
  const asked = absencesByStudent(records, { certain: true, by: new Map([['a', { state: 'asked' }], ['b', { state: 'approved' }]]) })
  expect([asked.get('a')!.leave?.state, noWord(asked.get('a')!), asked.get('b')!.leave]).toEqual(['asked', false, undefined])
  const unread = absencesByStudent(records, { certain: false, by: new Map() })
  expect([unread.get('a')!.unsure, noWord(unread.get('a')!)]).toEqual([true, true])
})

it('keeps the leave request’s reason and day for the row', () => {
  const by = new Map([['a', { state: 'approved' as const, reason: 'College visit', at: '2027-02-03' }]])
  expect(absencesByStudent([{ studentId: 'a', status: 'absent' }], { certain: true, by }).get('a')!.leave).toEqual({ state: 'approved', reason: 'College visit', at: '2027-02-03' })
})

it('lists who came in late once, at their first time, and never as a call to make', () => {
  const by = absencesByStudent([
    { studentId: 'l', status: 'late', checkInTime: '10:05' },
    { studentId: 'l', status: 'tardy', checkInTime: '09:36' },
    { studentId: 'o', status: 'late', checkInTime: '09:50' },
    { studentId: 'o', status: 'absent' },
  ])
  expect(by.get('l')!.late).toEqual({ at: '09:36' })
  expect(noWord(by.get('l')!)).toBe(false)
  expect(by.get('o')!.late).toBeUndefined()
})
