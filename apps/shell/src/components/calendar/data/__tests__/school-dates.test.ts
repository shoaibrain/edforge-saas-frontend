import { describe, expect, it } from 'vitest'
import { closuresOf } from '../closures'
import { examsOf, examWindowsOf } from '../exams'
import { bellOf, ownLessons } from '../lessons'
import { termAt } from '../term'
import { daysOf, winter } from './year.fixture'

describe('closuresOf', () => {
  it('gives each closed run once, by its own name', () => {
    expect(closuresOf(winter())).toEqual([
      { id: 'closure:b1', title: 'Winter break', start: '2026-12-21', end: '2027-01-01', common: true },
      { id: 'closed:2027-01-18', title: 'Martin Luther King Jr. Day', start: '2027-01-18' },
      { id: 'closed:2027-02-15', title: 'Presidents’ Day', start: '2027-02-15' },
      { id: 'closure:b2', title: 'Staff learning day', start: '2027-02-19', common: true, staffIn: true },
    ])
  })

  it('keeps a break over a weekend whole, and two breaks apart', () => {
    const closed = { '2027-03-25': 'Spring break', '2027-03-26': 'Spring break', '2027-03-29': 'Spring break', '2027-03-31': 'Spring break' }
    expect(closuresOf({ days: daysOf('2027-03-22', '2027-04-02', closed), blocks: [] })).toEqual([
      { id: 'closed:2027-03-25', title: 'Spring break', start: '2027-03-25', end: '2027-03-29' },
      { id: 'closed:2027-03-31', title: 'Spring break', start: '2027-03-31' },
    ])
  })

  it('says only that there is no school when the day has no name', () => {
    expect(closuresOf({ days: daysOf('2027-03-22', '2027-03-23', { '2027-03-22': '' }), blocks: [] })[0]!.title).toBe('No school')
  })
})

describe('exam dates', () => {
  it('speaks once for a term’s exams, and never of a draft', () => {
    expect(examsOf(winter()).map((exam) => exam.title)).toEqual(['Winter term exams, Grades 6 to 8'])
    expect(examWindowsOf(winter())).toEqual([])
  })

  it('goes by the term’s dates until its exams are set up, then by a block', () => {
    expect(examWindowsOf(winter({ exams: [] }))).toEqual([{ id: 'term-exams:t1', title: 'Winter term exams', start: '2027-02-12', end: '2027-02-18' }])
    expect(examWindowsOf(winter({ exams: [], terms: [] })).map((each) => each.id)).toEqual(['exam-block:b6'])
  })
})

describe('termAt', () => {
  it('counts the weeks with school in them, so a break is no week of the term', () => {
    expect(termAt(winter(), '2026-11-30', 0)).toEqual({ id: 't1', name: 'Winter term', start: '2026-11-30', end: '2027-02-26', week: 1 })
    expect(termAt(winter(), '2026-12-18', 0)!.week).toBe(3)
    expect(termAt(winter(), '2027-02-10', 0)!.week).toBe(9)
    expect(termAt(winter(), '2027-02-08', 1)!.week).toBe(9)
  })

  it('has no term between terms', () => {
    expect(termAt(winter(), '2026-11-28', 0)).toBeNull()
    expect(termAt(winter({ terms: undefined }), '2027-02-10', 0)).toBeNull()
  })
})

describe('the bell and lessons', () => {
  it('orders the bell by time, draws lunch as a break and leaves out passing time', () => {
    const period = (id: string, startTime: string, endTime: string, periodType: string) => ({ id, name: id, startTime, endTime, periodType })
    expect(bellOf([period('p2', '10:15', '11:00', 'instructional'), period('lunch', '11:45', '12:15', 'lunch'), period('pass', '10:10', '10:15', 'passing'), period('p1', '09:30', '10:10', 'homeroom')])).toEqual([
      { id: 'p1', name: 'p1', start: 570, end: 610 },
      { id: 'p2', name: 'p2', start: 615, end: 660 },
      { id: 'lunch', name: 'lunch', start: 705, end: 735, isBreak: true },
    ])
  })

  it('names a lesson by its class and says the rest aloud; one with no time has no place', () => {
    const meeting = { order: 1, date: '2027-02-10', classPeriodId: 'p1', periodName: 'Period 1', startTime: '09:30', endTime: '10:15', sectionId: 's1', sectionName: 'Grade 10 A', courseName: 'Math', room: 'Room 208', staff: [], cover: null, attendanceTaken: null }
    expect(ownLessons([meeting, { ...meeting, classPeriodId: 'p2', startTime: null }], (minute) => `at ${minute}`)).toEqual([
      { id: 'lesson:2027-02-10:p1:s1', date: '2027-02-10', period: 'p1', start: 570, end: 615, title: 'Grade 10 A', subject: 'Math', where: 'Room 208', label: 'Math, Grade 10 A, at 570 to at 615, Room 208' },
    ])
  })
})
