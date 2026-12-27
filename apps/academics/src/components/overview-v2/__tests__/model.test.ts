import { describe, expect, it } from 'vitest'
import { classList, firstPeriodEnded, headline, missingClasses, nextExam, openInquiries, track, homeroomLine } from '../model'
import { english, wordsFor } from '../words'

const today = '2027-02-10'
const winter = { name: 'Winter term', start: '2027-02-12', end: '2027-02-22' }

describe('leader overview model', () => {
  it('leads with exams only when they are within two weeks and not yet begun', () => {
    const exams = [
      { examName: 'Finals', startDate: '2027-05-20', endDate: '2027-05-28' },
      { examName: 'Winter term', startDate: '2027-02-12', endDate: '2027-02-22' },
      { examName: 'Unit test', startDate: '2027-02-01', endDate: '2027-02-12' },
    ]
    expect(nextExam(exams, today)).toEqual(winter)
    expect(nextExam(exams.slice(0, 1), today)).toBeNull()
  })

  it('says how many things need you, with the day exams start', () => {
    expect(headline(2, winter, today)).toBe('Exams start Friday. 2 things need you first.')
    expect(headline(1, null, today)).toBe('1 thing needs you today.')
    expect(headline(0, null, today)).toBe('Nothing needs you today.')
  })

  it('draws a day a cell from today to the day after the last paper', () => {
    expect(track(winter, today)).toEqual({ days: 15, exam: [3, 14], says: 'Winter term exams, Friday Feb 12 to Monday Feb 22', brief: 'Exams, Feb 12 to 22' })
  })

  it('names only the classes due to take attendance', () => {
    const missing = missingClasses([
      { sectionId: 'a', courseName: 'Grade 7', sectionNumber: 'A', isComplete: false },
      { sectionId: 'b', courseName: 'Grade 9', sectionNumber: 'B', isComplete: false, expected: true },
      { sectionId: 'c', courseName: 'Art', sectionNumber: '1', isComplete: false, expected: false },
      { sectionId: 'd', courseName: 'Grade 8', sectionNumber: 'B', isComplete: true },
    ])
    expect(classList(missing)).toBe('7 A and 9 B.')
    expect(classList([{ key: 'a', name: 'Grade 7 A, Bella Rivera' }, { key: 'b', name: 'Grade 9 B, Richard Brennan' }])).toBe('7 A, Bella Rivera, and 9 B, Richard Brennan.')
  })

  it('says when first period ended, only once it has', () => {
    const periods = [{ endTime: '11:10' }, { endTime: '10:15' }, { endTime: '09:00', isAcademic: false }]
    expect(firstPeriodEnded(periods, '10:48')).toBe('First period ended at 10:15 AM.')
    expect(firstPeriodEnded(periods, '09:30')).toBeNull()
  })

  it('counts inquiries that are still open', () => {
    expect(openInquiries({ new: 2, visit: 1, admitted: 4, lost: 2 })).toBe(3)
  })
})

describe('the homeroom line', () => {
  const marks = (...absent: string[]) => [...absent.map((studentName) => ({ studentId: studentName, status: 'absent', studentName })), { studentId: 'late', status: 'late' }]

  it('names the absent and counts the late', () => {
    expect(homeroomLine(17, marks('Simon Myers', 'Zoe Morris'))).toBe('17 students · 2 absent today, Simon Myers and Zoe Morris, and 1 came in late.')
  })

  it('gives a number when there are many, and says when the roll is not taken', () => {
    expect(homeroomLine(17, marks('A', 'B', 'C', 'D'))).toBe('17 students · 4 absent today and 1 came in late.')
    expect(homeroomLine(17, [])).toBe('17 students · attendance isn’t taken yet.')
    const present = (n: number) => Array.from({ length: n }, (_, i) => ({ studentId: `s${i}`, status: 'present' }))
    expect(homeroomLine(17, present(17))).toBe('17 students · all here today.')
    expect(homeroomLine(17, present(1))).toBe('17 students.')
    expect(homeroomLine(17, [...present(16), { studentId: 'x', status: 'tardy' }])).toBe('17 students · 1 came in late.')
    expect(homeroomLine(17, null)).toBe('17 students.')
  })

  it('writes the time as the school reads it', () => {
    expect(english.clock('13:00')).toBe('1:00 PM')
  })
})

describe('in Nepali on a Bikram Sambat school', () => {
  const ne = wordsFor((_key, text, values) => text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(values?.[name] ?? '')), 'ne', 'bikram_sambat')

  it('writes dates in the school’s calendar with Nepali weekdays and digits', () => {
    expect(ne.long('2027-02-10')).toBe('बुधबार, २७ माघ २०८३')
    expect(ne.short('2027-02-10')).toBe('२७ माघ')
    expect(ne.num(17)).toBe('१७')
  })
})
