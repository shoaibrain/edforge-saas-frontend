import { describe, expect, it } from 'vitest'
import { known, UNAVAILABLE } from '@edforge/api-client/hooks'
import { allMarkedSentence, unmarkedStudents, andList, clock, namesLine, coverWords, leadFigures, leadSentence, leaveWords, noTeacherWords, notMarkedWords } from '../words'

// Every expected string is the approved Today's own words (design 2.0.1, Shell 23) at 10:48 AM.
describe('leader Today words', () => {
  it('says the lead only from counts that were read', () => {
    expect(leadSentence(known(412), known(438))).toBe('412 of 438 students are in')
    expect(leadSentence(UNAVAILABLE, known(438))).toBeNull()
  })

  it('keeps the figure line to what was read', () => {
    expect(leadFigures({ collectedWeek: '$273,200', staffIn: [known(44), known(48)], inSession: known(26) })).toEqual([
      { value: '$273,200', label: 'collected this week' },
      { value: '44 of 48', label: 'staff in' },
      { value: '26', label: 'classes in session' },
    ])
    expect(leadFigures({ staffIn: [UNAVAILABLE, known(48)], inSession: known(26) })).toEqual([{ value: '26', label: 'classes in session' }])
  })

  it('names classes that missed attendance', () => {
    const w = notMarkedWords([{ className: 'Grade 9 B', teacher: 'Richard Brennan' }, { className: 'Grade 7 A', teacher: 'Bella Rivera' }], 'Period 1', '10:15')
    expect(w.title).toBe('Grade 9 B and Grade 7 A didn’t take attendance')
    expect(w.sub).toBe('Period 1 ended at 10:15 AM. Their teachers are Richard Brennan and Bella Rivera.')
    expect(w.action).toBe('See the 2 classes')
  })

  it('counts the classes once there are more than three, and says the grade most of them are in', () => {
    const missed = (...grades: (string | undefined)[]) => grades.map((grade, i) => ({ className: `Class ${i + 1}`, teacher: `Teacher ${i + 1}`, grade }))
    expect(notMarkedWords(missed('11', '11', '11', '11', '8', '6'), 'Period 1', '10:15')).toEqual({
      title: '6 classes didn’t take attendance', sub: 'Most are in Grade 11. Period 1 ended at 10:15 AM.', action: 'See the 6 classes',
    })
    // Half of them is not most of them, and a grade nobody recorded is never guessed.
    expect(notMarkedWords(missed('11', '11', '8', '6'), 'Period 1', '10:15').sub).toBe('Period 1 ended at 10:15 AM.')
    expect(notMarkedWords(missed(undefined, undefined, undefined, '6'), 'Period 1').sub).toBe('Period 1 has ended.')
    expect(notMarkedWords(missed('11', '11', '11'), 'Period 1', '10:15').title).toBe('Class 1, Class 2 and Class 3 didn’t take attendance')
  })

  it('names a class with no teacher and a cover', () => {
    expect(noTeacherWords({ className: 'Grade 6 A', subject: 'Art', teacher: 'Paige Lawson', room: 'Room 107', waiting: 17 })).toEqual({
      title: 'Grade 6 A has no teacher for Art', sub: 'Paige Lawson isn’t in yet · Room 107 · 17 children waiting', action: 'Find a cover',
    })
    expect(coverWords({ coverer: 'Walter Lawson', className: 'Grade 11 B', subject: 'Science', away: 'Ryan Doyle', why: 'is at training until Friday', room: 'Room 303' })).toEqual({
      title: 'Walter Lawson is covering Grade 11 B Science', sub: 'Ryan Doyle is at training until Friday · Room 303',
    })
  })

  it('asks for leave decisions before home time', () => {
    expect(leaveWords({ names: ['Angelina Turner', 'Richard Brennan', 'Claire Greene'], count: 3, oldestDays: 2, onExamDays: 2 })).toEqual({
      title: 'Decide 3 staff leave requests before staff go home',
      sub: 'Angelina Turner, Richard Brennan and Claire Greene · oldest 2 days · two fall on exam days',
      action: 'Review 3 leave requests',
    })
  })

  it('reads times and lists as people say them', () => {
    expect(clock('09:30')).toBe('9:30 AM')
    expect(clock('15:30')).toBe('3:30 PM')
    expect(andList(['A'])).toBe('A')
  })
  it('says one of each as the design lane settled it (Shell 23, 21:12)', () => {
    expect(notMarkedWords([{ className: 'Grade 9 B', teacher: 'Richard Brennan' }], 'Period 1', '10:15')).toEqual({
      title: 'Grade 9 B didn’t take attendance', sub: 'Period 1 ended at 10:15 AM. Its teacher is Richard Brennan.', action: 'See Grade 9 B',
    })
    expect(leaveWords({ names: ['Angelina Turner'], count: 1, oldestDays: 1, onExamDays: 1 })).toEqual({
      title: 'Decide 1 staff leave request before staff go home', sub: 'Angelina Turner · waited 1 day · it falls on exam days', action: 'Review the leave request',
    })
    expect(leaveWords({ names: ['Angelina Turner'], count: 1, oldestDays: 1 }).sub).toBe('Angelina Turner · waited 1 day')
  })

  it('names up to three people, then the first two and N more', () => {
    expect(namesLine(['A', 'B', 'C'])).toBe('A, B and C')
    expect(namesLine(['A', 'B', 'C', 'D'])).toBe('A, B and 2 more')
    expect(namesLine(['Angelina Turner', 'Richard Brennan'], 9)).toBe('Angelina Turner, Richard Brennan and 7 more')
  })
})

describe('allMarkedSentence', () => {
  it('says all are marked only once every enrolled student has a mark', () => {
    expect(allMarkedSentence({ in: known(414), absent: known(24), notMarked: known(0) }, known(438))).toBe('All 438 students are marked')
    // Two classes haven't taken attendance: their students aren't counted anywhere yet.
    expect(allMarkedSentence({ in: known(375), absent: known(25), notMarked: known(0) }, known(438))).toBeNull()
    expect(allMarkedSentence({ in: known(414), absent: known(24), notMarked: UNAVAILABLE }, known(438))).toBeNull()
  })
})

describe('students with no mark yet', () => {
  it('leaves out those learning remotely, who are marked', () => {
    expect(unmarkedStudents(known(438), known(400), known(24), known(5))).toBe(9)
    expect(unmarkedStudents(known(438), known(400), known(24), UNAVAILABLE)).toBeUndefined()
  })
})
