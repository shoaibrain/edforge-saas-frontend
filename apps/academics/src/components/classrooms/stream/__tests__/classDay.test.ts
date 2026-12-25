import { describe, expect, it } from 'vitest'
import { classComingUp, type ComingSources } from '../classComingUp'
import { classPeriods, nowAndNext, periodsUsed, taughtOn, weekCourses } from '../classTimetable'

const BELL = [
  { periodId: 'p1', classPeriodName: 'Period 1', startTime: '09:30', endTime: '10:15' },
  { periodId: 'lunch', classPeriodName: 'Lunch', startTime: '10:15', endTime: '10:45', isAcademic: false },
  { periodId: 'p2', classPeriodName: 'Period 2', startTime: '10:45', endTime: '11:30' },
  { periodId: 'other', classPeriodName: 'Another grade', startTime: '11:30', endTime: '12:15' },
  { periodId: 'activity', classPeriodName: 'After school', startTime: '15:00', endTime: '16:00', isAcademic: false },
]
const rows = [
  { id: 'eng', subject: 'English', teacher: 'Angelina Turner', meetings: [{ dayOfWeek: 3, classPeriodId: 'p1' }, { dayOfWeek: 4, classPeriodId: 'p1' }] },
  { id: 'sci', subject: 'Science', teacher: 'Walter Lawson', meetings: [{ dayOfWeek: 3, classPeriodId: 'p2' }] },
]
const WEEK = [1, 2, 3, 4, 5]

describe('the class day', () => {
  const day = classPeriods(BELL, periodsUsed(rows, WEEK), taughtOn(rows, 3), 'en')

  it('keeps the periods the class meets in and the breaks between them, no other grade’s', () => {
    expect(day.map((p) => p.classPeriodName)).toEqual(['Period 1', 'Lunch', 'Period 2'])
    expect(day.map((p) => p.courseTitle)).toEqual(['English', undefined, 'Science'])
  })

  it('names what is on and what is next, and nothing as current in a break', () => {
    expect(nowAndNext(day, 9 * 60 + 40)).toMatchObject({ current: { courseTitle: 'English' }, next: { courseTitle: 'Science' } })
    expect(nowAndNext(day, 10 * 60 + 30).current).toBeUndefined()
    expect(nowAndNext(day, 12 * 60)).toEqual({ current: undefined, next: undefined })
  })

  it('counts each subject’s periods a day over the school week', () => {
    expect(weekCourses(rows, WEEK)).toEqual([
      { courseTitle: 'English', staffName: 'Angelina Turner', periodsPerDay: [0, 0, 1, 1, 0] },
      { courseTitle: 'Science', staffName: 'Walter Lawson', periodsPerDay: [0, 0, 1, 0, 0] },
    ])
  })
})

describe('coming up for a class', () => {
  const sources: ComingSources = {
    homework: [{ postId: 'h', title: 'Fractions worksheet', due: '2027-02-12' }, { postId: 'old', title: 'Old', due: '2027-02-01' }],
    exams: [
      { examId: 'x', examName: 'Winter term exams', startDate: '2027-02-12', gradeLevels: ['8'] },
      { examId: 'other', examName: 'Grade 12 mocks', startDate: '2027-02-11', gradeLevels: ['12'] },
    ],
    events: [
      { eventKey: 'b2', eventType: 'break', description: 'Spring break', date: '2027-02-25' },
      { eventKey: 'b1', eventType: 'break', description: 'Spring break', date: '2027-02-24' },
      { eventKey: 'a', eventType: 'school_program', description: 'Assembly', date: '2027-02-11' },
    ],
    meetings: [
      { ptmId: 'm', title: 'Parent-teacher meeting', date: '2027-02-11', status: 'open' },
      { ptmId: 'draft', title: 'Draft', date: '2027-02-11', status: 'draft' },
      { ptmId: 'elsewhere', title: 'Grade 2', date: '2027-02-11', status: 'open', gradeLevels: ['2'] },
    ],
  }

  it('takes this class’s next three, earliest first, and names a later day off once', () => {
    const { shown, later } = classComingUp(sources, { today: '2027-02-10', to: '2027-03-10', grade: '8', sectionIds: ['s'] })
    expect(shown.map((d) => d.title)).toEqual(['Parent-teacher meeting', 'Fractions worksheet', 'Winter term exams'])
    expect(later).toMatchObject({ date: '2027-02-24', title: 'Spring break' })
  })
})
