import { describe, expect, it } from 'vitest'
import { coverItems, leaveItem, noTeacherItems, notMarkedItems, type ClassToday, type DayClassPeriod, type LeaveToday } from '../leader-items'

// Alder Ridge School, Wednesday February 10 2027 at 10:48 AM (sample-school/school.json story).
const TODAY = '2027-02-10'
const NOW = '10:48'

function period(o: Partial<DayClassPeriod> & Pick<DayClassPeriod, 'classPeriodId' | 'sectionId' | 'sectionName'>): DayClassPeriod {
  return { periodName: 'Period 1', startTime: '09:30', endTime: '10:15', courseName: 'English', room: 'Room 101', staff: [], cover: null, ...o }
}
const cls = (sectionId: string, sectionName: string, teacher: string, state: ClassToday['attendance']['state'], studentCount = 18): ClassToday => ({
  sectionId, sectionName, primaryTeacherName: teacher, studentCount, attendance: { state },
})

describe('classes that did not take attendance', () => {
  const periods = [
    period({ classPeriodId: 'p1', sectionId: '9b', sectionName: 'Grade 9 B' }),
    period({ classPeriodId: 'p1', sectionId: '7a', sectionName: 'Grade 7 A' }),
    period({ classPeriodId: 'p1', sectionId: '8b', sectionName: 'Grade 8 B' }),
    period({ classPeriodId: 'p2', sectionId: '9b', sectionName: 'Grade 9 B', periodName: 'Period 2', startTime: '10:30', endTime: '11:15' }),
  ]
  const classes = [cls('9b', 'Grade 9 B', 'Richard Brennan', 'not_started'), cls('7a', 'Grade 7 A', 'Bella Rivera', 'not_started'), cls('8b', 'Grade 8 B', 'Claire Greene', 'complete')]

  it('names both classes on the period they missed, in the approved words', () => {
    expect(notMarkedItems(periods, classes, NOW)).toEqual([{
      key: 'not-marked-p1', periodId: 'p1', tone: 'warning',
      title: 'Grade 9 B and Grade 7 A didn’t take attendance',
      sub: 'Period 1 ended at 10:15 AM. Their teachers are Richard Brennan and Bella Rivera.',
      action: { label: 'See the 2 classes', look: 'tonal', to: 'classes/list#not-marked' },
    }])
  })

  it('puts the longest unmarked first, then the teachers by surname, whatever order the reads come in', () => {
    const later = period({ classPeriodId: 'p0', sectionId: '6a', sectionName: 'Grade 6 A', periodName: 'Homeroom', startTime: '09:00', endTime: '09:25' })
    const items = notMarkedItems([...periods].reverse().concat(later), [...classes].reverse().concat(cls('6a', 'Grade 6 A', 'Paige Lawson', 'not_started')), NOW)
    expect(items.map((i) => i.periodId)).toEqual(['p0', 'p1'])
    expect(items[1].title).toBe('Grade 9 B and Grade 7 A didn’t take attendance')
  })

  it('says nothing before the first period ends', () => {
    expect(notMarkedItems(periods, classes, '10:00')).toEqual([])
  })

  it('leaves out a class whose teacher is not known', () => {
    const noName = [{ ...classes[0], primaryTeacherName: undefined }, classes[1]]
    expect(notMarkedItems(periods, noName, NOW)[0].title).toBe('Grade 7 A didn’t take attendance')
  })
})

describe('a class with no teacher', () => {
  const p2 = period({ classPeriodId: 'p2', sectionId: '6a', sectionName: 'Grade 6 A', periodName: 'Period 2', startTime: '10:30', endTime: '11:15', courseName: 'Math', room: 'Room 204', staff: [{ staffId: 's-ok', name: 'June Park', role: 'primary' }] })
  const classes = [cls('6a', 'Grade 6 A', 'June Park', 'complete', 22)]

  it('shows only once the office has marked someone in, and only for an unmarked teacher', () => {
    expect(noTeacherItems([p2], [], classes, NOW)).toEqual([])
    expect(noTeacherItems([p2], [{ staffId: 's-ok', status: 'present' }], classes, NOW)).toEqual([])
    const [it0] = noTeacherItems([p2], [{ staffId: 'other', status: 'present' }], classes, NOW)
    expect(it0).toMatchObject({ periodId: 'p2', tone: 'warning', title: 'Grade 6 A has no teacher for Math', sub: 'June Park isn’t in yet · Room 204 · 22 children waiting' })
    expect(it0.action).toEqual({ label: 'Find a cover', look: 'filled', to: 'timetable/cover' })
  })

  it('skips a period already covered', () => {
    const covered = { ...p2, cover: { substituteStaffId: 'w', substituteName: 'Walter Lawson' } }
    expect(noTeacherItems([covered], [{ staffId: 'other', status: 'present' }], classes, NOW)).toEqual([])
  })
})

describe('covers already arranged', () => {
  const p = period({ classPeriodId: 'p3', sectionId: '11b', sectionName: 'Grade 11 B', periodName: 'Period 3', startTime: '11:30', endTime: '12:15', courseName: 'Science', room: 'Room 303', cover: { substituteStaffId: 'w', substituteName: 'Walter Lawson', leaveId: 'L1', absentStaffId: 'rd' } })
  const leave: LeaveToday = { leaveId: 'L1', staffId: 'rd', staffName: 'Ryan Doyle', leaveType: 'professional_development', endDate: '2027-02-12', status: 'approved' }

  it('says who covers whom and why, on the period', () => {
    expect(coverItems([p], [leave], TODAY, NOW)).toEqual([{ key: 'cover-11b-p3', periodId: 'p3', title: 'Walter Lawson is covering Grade 11 B Science', sub: 'Ryan Doyle is at training until Friday · Room 303' }])
  })

  it('stays off the page when the reason is not one the design words', () => {
    expect(coverItems([p], [{ ...leave, leaveType: 'sick' }], TODAY, NOW)).toEqual([])
    expect(coverItems([p], [], TODAY, NOW)).toEqual([])
  })

  it('leaves a cover off once its period has ended', () => {
    expect(coverItems([p], [leave], TODAY, '12:15')).toEqual([])
  })
})

describe('staff leave to decide before home time', () => {
  it('hangs one item on dismissal', () => {
    const one: LeaveToday = { leaveId: 'a', staffId: 'at', staffName: 'Angelina Turner', leaveType: 'personal', endDate: '2027-02-12', status: 'pending', requestedOn: '2027-02-09' }
    expect(leaveItem([one], TODAY, new Set(['2027-02-12']))).toEqual({
      key: 'leave-waiting', atDismissal: true,
      title: 'Decide 1 staff leave request before staff go home',
      sub: 'Angelina Turner · waited 1 day · it falls on exam days',
      action: { label: 'Review the leave request', look: 'tonal', to: 'leave/leave' },
    })
  })

  it('says nothing when none wait', () => {
    expect(leaveItem([], TODAY)).toBeNull()
  })
})
