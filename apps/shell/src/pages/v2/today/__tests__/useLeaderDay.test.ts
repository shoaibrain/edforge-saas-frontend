import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Alder Ridge School, Wednesday February 10 2027 at 10:48 AM.
const reads: Record<string, { state: string; data?: unknown } | undefined> & Record<'classes', { state: string; data?: unknown }> = {} as never
vi.mock('@edforge/api-client/hooks', () => ({
  useSchoolTimetable: () => reads.timetable,
  useSectionsSummary: () => reads.classes,
  useSchoolDay: () => reads.register ?? { state: 'loading' },
  useStaffAttendance: () => reads.marks,
  useStaffLeave: (_s: string, r: { status?: string }) => (r.status === 'pending' ? reads.waiting : reads.away),
  useDayEvents: () => ({ state: 'off' }),
  useStaffList: () => ({ rows: [] }),
}))
vi.mock('../../../../hooks/useClassPeriods', () => ({ useClassPeriods: () => reads.bell }))

import { useLeaderDay } from '../useLeaderDay'

const P1 = { classPeriodId: 'p1', periodName: 'Period 1', startTime: '09:30', endTime: '10:15' }
const P2 = { classPeriodId: 'p2', periodName: 'Period 2', startTime: '10:30', endTime: '11:15' }
const meet = (p: typeof P1, sectionId: string, sectionName: string) => ({ ...p, sectionId, sectionName, courseName: 'English', room: 'Room 101', staff: [], cover: null })

beforeEach(() => {
  reads.timetable = { state: 'ready', data: { isSchoolDay: true, periods: [meet(P1, '9b', 'Grade 9 B'), meet(P1, '7a', 'Grade 7 A'), meet(P2, '9b', 'Grade 9 B')] } }
  reads.bell = { isLoading: false, data: { items: [
    { periodId: 'p1', classPeriodName: 'Period 1', startTime: '09:30', endTime: '10:15', periodType: 'instructional' },
    { periodId: 'p2', classPeriodName: 'Period 2', startTime: '10:30', endTime: '11:15', periodType: 'instructional' },
  ] } } as never
  reads.classes = { state: 'ready', data: { items: [
    { sectionId: '9b', sectionName: 'Grade 9 B', primaryTeacherName: 'Richard Brennan', studentCount: 18, attendance: { state: 'not_started' } },
    { sectionId: '7a', sectionName: 'Grade 7 A', primaryTeacherName: 'Bella Rivera', studentCount: 20, attendance: { state: 'not_started' } },
  ] } }
  reads.marks = { state: 'ready', data: { enabled: true, days: [] } }
  reads.away = { state: 'ready', data: { items: [] } }
  reads.waiting = { state: 'ready', data: { items: [] } }
})

describe('useLeaderDay', () => {
  it('hangs the not-marked classes on Period 1 and counts the classes in session', () => {
    const { result } = renderHook(() => useLeaderDay('s', '2027-02-10', '10:48'))
    expect(result.current.state).toBe('ready')
    const p1 = result.current.rows.find((r) => r.name === 'Period 1')
    expect(p1?.items.map((i) => i.title)).toEqual(['Grade 9 B and Grade 7 A didn’t take attendance'])
    expect(result.current.inSession).toBe(1)
  })

  it('leaves out a subject class the overview says takes no attendance (a school that marks once a day)', () => {
    reads.classes = { state: 'ready', data: { items: [
      ...(reads.classes.data as { items: unknown[] }).items,
      { sectionId: '8b-math', sectionName: 'Grade 8 B', primaryTeacherName: 'Claire Greene', studentCount: 17, attendance: { state: 'not_started' } },
    ] } }
    reads.timetable = { state: 'ready', data: { isSchoolDay: true, periods: [meet(P1, '9b', 'Grade 9 B'), meet(P1, '7a', 'Grade 7 A'), meet(P1, '8b-math', 'Grade 8 B')] } }
    reads.register = { state: 'ready', data: { sectionCompletion: { sections: [{ sectionId: '9b', expected: true }, { sectionId: '7a', expected: true }, { sectionId: '8b-math', expected: false, keepsDailyRegister: false }] } } }
    const { result } = renderHook(() => useLeaderDay('s', '2027-02-10', '10:48', { yearId: 'y' }))
    expect(result.current.rows.find((r) => r.name === 'Period 1')?.items.map((i) => i.title)).toEqual(['Grade 9 B and Grade 7 A didn’t take attendance'])
    reads.register = undefined
  })

  it('says the day failed, never that nothing needs you, when the timetable can’t be read', () => {
    reads.timetable = { state: 'failed' }
    expect(renderHook(() => useLeaderDay('s', '2027-02-10', '10:48')).result.current).toMatchObject({ state: 'failed', rows: [] })
  })

  it('leaves the attendance items off when the class read fails, and keeps the day', () => {
    reads.classes = { state: 'failed' }
    const { result } = renderHook(() => useLeaderDay('s', '2027-02-10', '10:48'))
    expect(result.current.state).toBe('ready')
    expect(result.current.rows.flatMap((r) => r.items)).toEqual([])
  })
})
