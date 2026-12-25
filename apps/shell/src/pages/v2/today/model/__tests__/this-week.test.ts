import { describe, expect, it } from 'vitest'
import { thisWeek, weekDays, type WeekEvent } from '../this-week'

const SIZE = new Map(Object.entries({ K: 16, 1: 16, 2: 17, 3: 31, 4: 32, 5: 33, 6: 34, 7: 35, 8: 50, 9: 52, 10: 52, 11: 36, 12: 34 }))
const ev = (key: string, o: Partial<WeekEvent>): WeekEvent => ({ eventKey: key, eventType: 'other', description: key, audience: 'all', ...o })
const EVENTS = new Map<string, WeekEvent[]>([
  ['2027-02-11', [
    ev('Science fair set-up', { startTime: '09:00', gradeLevelScope: ['10'], category: 'academic' }),
    ev('Mock interviews, Grade 12', { startTime: '09:30', gradeLevelScope: ['12'], expectedHeadcount: 34 }),
    ev('Hearing screening, Grade 9', { startTime: '12:15', endTime: '13:45', gradeLevelScope: ['9'], expectedHeadcount: 52, location: 'Health room' }),
    ev('Parent-teacher meetings, Grades 8 to 12', { eventType: 'conference_day', startTime: '13:00', endTime: '16:00', gradeLevelScope: ['8', '9', '10', '11', '12'], expectedHeadcount: 46, location: 'Teachers’ rooms' }),
    ev('Exams due from teachers', { audience: 'faculty', category: 'assessment', startTime: '16:00', endTime: '16:30' }),
  ]],
  ['2027-02-12', [
    ev('Exams, Grades 9 to 12', { eventType: 'exam_window', startTime: '10:00', gradeLevelScope: ['9', '10', '11', '12'], expectedHeadcount: 174 }),
    ev('Clubs: art, chess and coding', { eventType: 'school_program', startTime: '15:30', expectedHeadcount: 96 }),
  ]],
])
const EXAMS = [{ examId: 'x1', examName: 'Winter term exams', startDate: '2027-02-12', endDate: '2027-02-22', gradeLevels: ['10', '6', '12', '7', '8', '9', '11'] }]

describe('thisWeek', () => {
  it('reads the seven days from tomorrow', () => {
    expect(weekDays('2027-02-10')).toEqual(['2027-02-11', '2027-02-12', '2027-02-13', '2027-02-14', '2027-02-15', '2027-02-16', '2027-02-17'])
  })

  it('picks the exam period, then whole grades out of class, in the approved words and date order', () => {
    const w = thisWeek({ today: '2027-02-10', exams: EXAMS, events: EVENTS, gradeSize: SIZE })!
    expect(w.summary).toBe('Exams begin Friday. Teachers hand them in Thursday by 4 PM.')
    expect(w.rows.map((r) => [r.day, r.date, r.title, r.sub])).toEqual([
      ['Thursday', 'Feb 11', 'Parent-teacher meetings, Grades 8 to 12', '1:00 to 4:00 PM in the teachers’ rooms · 46 families'],
      ['Thursday', 'Feb 11', 'Hearing screening, Grade 9', 'Health room, 12:15 PM · 52 students'],
      ['Friday', 'Feb 12', 'Winter term exams begin', 'Grades 6 to 12 · until Feb 22'],
    ])
    expect(w.foot.text).toBe('7 events in the next 7 days')
  })

  it('has no summary without an exam period; whole grades rank by students, part of a grade never shows', () => {
    const w = thisWeek({ today: '2027-02-10', exams: [], events: EVENTS, gradeSize: SIZE })!
    expect(w.summary).toBeUndefined()
    expect(w.rows.map((r) => r.title)).toEqual(['Parent-teacher meetings, Grades 8 to 12', 'Hearing screening, Grade 9', 'Mock interviews, Grade 12'])
    const part = new Map([['2027-02-11', [ev('Mock interviews, Grade 12', { startTime: '09:30', gradeLevelScope: ['12'], expectedHeadcount: 20 })]]])
    expect(thisWeek({ today: '2027-02-10', exams: [], events: part, gradeSize: SIZE })).toBeNull()
  })
})

describe('the calendar’s day markers', () => {
  it('draws no row for them and counts none', () => {
    const e = (eventKey: string, eventType: string, description: string) => ({ eventKey, eventType, description })
    const view = thisWeek({
      today: '2026-12-25', exams: [], gradeSize: new Map(),
      events: new Map([['2026-12-27', [e('a', 'instructional_day', ''), e('s', 'school_program', 'Sports day')]], ['2026-12-28', [e('b', 'instructional_day', '')]]]),
    })
    expect(view?.rows.map((r) => r.title)).toEqual(['Sports day'])
    expect(view?.foot.text).toBe('1 event in the next 7 days')
  })
})
