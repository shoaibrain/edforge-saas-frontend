import { describe, expect, it } from 'vitest'
import { absencesByStudent, attendanceTaken, noWord, telHref } from './absent-today'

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

  it('counts the classes due today and those still to take attendance', () => {
    expect(
      attendanceTaken([
        { sectionId: '1', isComplete: true },
        { sectionId: '2', isComplete: false },
        { sectionId: '3', isComplete: false, expected: false },
        { sectionId: '4', isComplete: false, keepsDailyRegister: false },
      ]),
    ).toEqual({ due: 2, waiting: ['2'] })
  })
})
