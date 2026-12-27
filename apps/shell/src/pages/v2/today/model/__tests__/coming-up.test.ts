import { describe, expect, it } from 'vitest'
import { comingUp, type UpEvent } from '../coming-up'

const ev = (key: string, o: Partial<UpEvent>): UpEvent => ({ eventKey: key, eventType: 'other', description: key, audience: 'all', ...o })
const EVENTS = new Map<string, UpEvent[]>([
  ['2027-02-10', [
    ev('Morning briefing', { startTime: '09:00', audience: 'faculty', location: 'Staff room' }),
    ev('Lunch duty', { startTime: '11:45', audience: 'faculty', responsibleStaffIds: ['paul'] }),
    ev('Staff meeting', { startTime: '15:30', audience: 'faculty', location: 'Staff room' }),
  ]],
  ['2027-02-11', [
    ev('Hearing screening, Grade 9', { startTime: '12:15', gradeLevelScope: ['9'] }),
    ev('Parent-teacher meetings, Grades 8 to 12', { eventType: 'conference_day', startTime: '13:00', gradeLevelScope: ['8', '9', '10', '11', '12'] }),
    ev('Exams due from teachers', { startTime: '16:00', audience: 'faculty', location: 'Exams office' }),
  ]],
  ['2027-02-12', [
    ev('Proctors’ briefing', { startTime: '09:15', audience: 'faculty' }),
    ev('Exams, Grades 9 to 12', { eventType: 'exam_window', startTime: '10:00', gradeLevelScope: ['9', '10', '11', '12'] }),
    ev('Exams, Grades 6 to 8', { eventType: 'exam_window', startTime: '13:00', gradeLevelScope: ['6', '7', '8'] }),
  ]],
])
const BASE = {
  today: '2027-02-10', now: '10:48', events: EVENTS, staffId: 'claire', grades: new Set(['8', '9', '10', '11']),
  exams: [{ examId: 'x', examName: 'Winter term exams', startDate: '2027-02-12', endDate: '2027-02-22', gradeLevels: ['6', '7', '8', '9', '10', '11', '12'] }],
  homeroom: { name: 'Grade 8 B', studentCount: 17 },
  periodAt: (t: string) => (t === '15:30' ? 'Period 8' : undefined),
}
const MEETING = { date: '2027-02-11', times: [{ startTime: '13:00', endTime: '13:10', location: 'Room 203' }, { startTime: '15:50', endTime: '16:00', location: 'Room 203' }], booked: 14 }

describe('comingUp', () => {
  it('gives the homeroom meeting and the exams before staff events, in the approved words', () => {
    const v = comingUp({ ...BASE, meeting: MEETING })!
    expect(v.summary).toBe('Your next 3 things outside class.')
    expect(v.rows.map((r) => [r.time, r.per, r.title, r.sub])).toEqual([
      ['3:30 PM', 'Period 8', 'Staff meeting', 'Staff room'],
      ['1:00 PM', 'Thursday', 'Parent-teacher meetings, Grade 8 B', 'Room 203, until 4:00 PM · 14 of 17 families booked'],
      ['10:00 AM', 'Friday', 'Winter term exams begin', undefined],
    ])
    expect(v.count).toBe(9)
  })

  it('leaves out families booked when the school doesn’t book meetings, and never an event someone else runs', () => {
    const v = comingUp({ ...BASE, meeting: { ...MEETING, booked: undefined } })!
    expect(v.rows[1].sub).toBe('Room 203, until 4:00 PM')
    expect(v.rows.map((r) => r.title)).not.toContain('Lunch duty')
  })

  it('keeps an event that names the teacher above staff events', () => {
    const events = new Map(EVENTS)
    events.set('2027-02-13', [ev('Science club', { startTime: '10:00', responsibleStaffIds: ['claire'], location: 'Lab' })])
    const v = comingUp({ ...BASE, events, exams: [] })!
    expect(v.rows.map((r) => r.title)).toEqual(['Staff meeting', 'Exams due from teachers', 'Science club'])
  })

  it('says where the teacher proctors when their own duties read answers for the exam day (#2534)', () => {
    const duties = new Map([['2027-02-12', [
      { examId: 'x', startTime: '13:00', room: 'Room 203', gradeLevel: '8', subject: 'English' },
      { examId: 'x', startTime: '10:00', room: 'Room 208', gradeLevel: '10', subject: 'English' },
      { examId: 'other', startTime: '09:00', room: 'Hall', gradeLevel: '12', subject: 'Art' },
    ]]])
    const v = comingUp({ ...BASE, meeting: MEETING, duties })!
    expect(v.rows[2]).toMatchObject({ title: 'Winter term exams begin', sub: 'You proctor Room 208 · Grade 10 English' })
    expect(comingUp({ ...BASE, meeting: MEETING, duties: new Map() })!.rows[2].sub).toBeUndefined()
  })
})
