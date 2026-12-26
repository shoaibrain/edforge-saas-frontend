import { describe, expect, it } from 'vitest'
import { comingUpFor, dueSoonOf, examDayOf, markOf, owedOf } from '../model/parent-today'

const TODAY = '2027-02-10'
const exam = (date: string, gradeLevelScope: string[] = []) => ({ date, events: [{ eventType: 'exam_window', description: 'Winter term exams', gradeLevelScope }] })

describe('markOf', () => {
  const record = (status: string, date = TODAY) => ({ date, status, checkInTime: '10:05' })

  it('says today’s mark, and not marked only on a school day', () => {
    expect(markOf([record('late')], TODAY, true)).toEqual({ kind: 'late', time: '10:05' })
    expect(markOf([record('present', '2027-02-09')], TODAY, true)).toEqual({ kind: 'notMarked' })
    expect(markOf([], TODAY, false)).toBeNull()
  })
})

describe('owedOf', () => {
  const invoice = (status: string, amountDue: number, dueDate: string) => ({ status, amountDue, dueDate, billingPeriod: 'January 2027', lineItems: [{ description: 'January tuition' }] })

  it('adds what is open and names the oldest, with the days it is late', () => {
    expect(owedOf([invoice('overdue', 4500, '2027-01-30'), invoice('paid', 0, '2026-12-30'), invoice('draft', 900, '2027-01-01')], TODAY)).toMatchObject({ amount: 4500, what: 'January tuition', daysLate: 11 })
    expect(owedOf([invoice('paid', 0, '2026-12-30')], TODAY)).toBeNull()
  })
})

describe('the calendar', () => {
  it('counts what is due after today and within the week, with its day when it is one day', () => {
    const dates = ['2027-02-10', '2027-02-11', '2027-02-11', '2027-02-18'].map((d) => `${d}T23:59:00.000-07:00`)
    expect(dueSoonOf(dates, TODAY, 'America/Denver')).toEqual({ count: 2, day: '2027-02-11' })
  })

  it('says exams begin on their first day, and not once they are under way', () => {
    expect(examDayOf([exam('2027-02-12', ['8'])], '8', TODAY, '2027-02-16')).toEqual({ date: '2027-02-12', begins: true })
    expect(examDayOf([exam('2027-02-09'), exam('2027-02-10')], '8', TODAY, '2027-02-16')).toMatchObject({ date: '2027-02-10', begins: false })
    expect(examDayOf([exam('2027-02-12', ['5'])], '8', TODAY, '2027-02-16')).toBeNull()
  })

  it('leaves out an event for a grade none of the children are in', () => {
    const days = [{ date: '2027-02-11', events: [{ eventType: 'school_event', description: 'Grade 12 leavers’ photo', gradeLevelScope: ['12'] }] }]
    expect(comingUpFor({ days, kids: [{ id: 'e', name: 'Ethan', gradeLevel: '8' }], today: TODAY, now: '10:48', until: '2027-02-16', meeting: null }).rows).toEqual([])
  })

  it('shows a whole-school event when nothing else is coming, rather than an empty calendar', () => {
    const club = { eventType: 'school_event', description: 'Science club' }
    const photo = { eventType: 'school_event', description: 'Grade 8 photo', gradeLevelScope: ['8'] }
    const kids = [{ id: 'e', name: 'Ethan', gradeLevel: '8' }]
    const up = (events: (typeof club)[]) => comingUpFor({ days: [{ date: '2027-02-11', events }], kids, today: TODAY, now: '10:48', until: '2027-02-16' })
    expect(up([club, { eventType: 'instructional_day', description: 'School day' }])).toMatchObject({ rows: [{ title: 'Science club' }], inWeek: 1 })
    expect(up([club, photo]).rows.map((r) => r.title)).toEqual(['Grade 8 photo'])
  })
})
