import { describe, expect, it } from 'vitest'
import { nextLesson } from '../TeacherClasses'
import type { PhoneClassRow } from '../../classrooms/usePhoneClasses'

const PERIODS = [
  { periodId: 'p1', startTime: '08:30', endTime: '09:15' },
  { periodId: 'p3', startTime: '11:00', endTime: '11:45' },
  { periodId: 'p5', startTime: '13:00', endTime: '13:45' },
]
const math = { id: 'm', subject: 'Math', title: 'Math 9 B', meetings: [{ dayOfWeek: 3, classPeriodId: 'p3' }, { dayOfWeek: 4, classPeriodId: 'p1' }] } as unknown as PhoneClassRow
const WEEK = [1, 2, 3, 4, 5]
const at = (h: number, m: number) => h * 60 + m

describe('nextLesson', () => {
  it('says now, in N minutes, a time later today, then tomorrow', () => {
    expect(nextLesson([math], PERIODS, 3, at(11, 10), WEEK)?.when).toEqual({ kind: 'now' })
    expect(nextLesson([math], PERIODS, 3, at(10, 48), WEEK)?.when).toEqual({ kind: 'soon', minutes: 12 })
    expect(nextLesson([math], PERIODS, 3, at(8, 0), WEEK)?.when).toEqual({ kind: 'today' })
    expect(nextLesson([math], PERIODS, 3, at(12, 0), WEEK)).toMatchObject({ start: '08:30', when: { kind: 'tomorrow' } })
  })

  it('skips days the school is closed', () => {
    expect(nextLesson([math], PERIODS, 4, at(12, 0), WEEK)).toMatchObject({ start: '11:00', when: { kind: 'day', weekday: 3 } })
  })
})
