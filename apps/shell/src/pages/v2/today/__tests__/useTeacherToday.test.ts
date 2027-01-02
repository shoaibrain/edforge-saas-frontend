import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useTeacherToday } from '../useTeacherToday'

const ready = <T,>(data: T) => ({ state: 'ready' as const, data, refetch: vi.fn() })

let leave: { state: string; data?: { items: never[] } } = ready({ items: [] })

const due = vi.hoisted(() => ({ sections: [] as { sectionId: string; expected: boolean }[] }))
vi.mock('../../../../hooks/useHomeData', () => ({ useHomeAcademicYear: () => ({ data: { yearId: 'y' }, isLoading: false }) }))
vi.mock('../../../../hooks/useClassPeriods', () => ({ useClassPeriods: () => ({ data: { items: [] }, isLoading: false, refetch: vi.fn() }) }))
vi.mock('@edforge/api-client/hooks', () => ({
  useSchoolDay: () => ({ state: 'ready', data: { sectionCompletion: { sections: due.sections } } }),
  useTimetable: () => ({ state: 'error', refetch: vi.fn() }),
  useSectionsSummary: () => ready({ items: [{ sectionId: 'home', sectionName: '8 B', studentCount: 1, gradeLevel: '8', attendance: { state: 'notMarked', byStatus: {} } }] }),
  useSectionDay: () => ready({ items: [{ studentId: 's1', status: 'absent' }] }),
  useSectionRoster: () => ready({ students: [{ studentId: 's1', studentName: 'Owen Wright' }] }),
  useStudentLeaveQueue: () => leave,
  useLessonsOn: () => ({ state: 'off' }),
}))

describe('a teacher whose timetable did not load', () => {
  it('keeps the homeroom and what Coming up needs', () => {
    const { result } = renderHook(() => useTeacherToday('school', '2027-02-10', '10:48'))
    const read = result.current
    expect(read.state).toBe('failed')
    if (read.state !== 'failed') return
    expect(read.homeroom?.sectionId).toBe('home')
    expect([...read.context.grades]).toEqual(['8'])
  })
})

describe('an absent student', () => {
  const row = () => {
    const read = renderHook(() => useTeacherToday('school', '2027-02-10', '10:48')).result.current
    return read.state === 'loading' || read.state === 'no-school' ? undefined : read.homeroom?.view.rows[0]
  }

  it('has no note once the leave read succeeded and found none', () => {
    leave = ready({ items: [] })
    expect(row()).toMatchObject({ sub: 'Absent, no note yet', warning: true })
  })

  it('says the leave read failed, with a way to ask again', () => {
    leave = { state: 'failed' }
    const read = renderHook(() => useTeacherToday('school', '2027-02-10', '10:48')).result.current
    expect(read.state !== 'loading' && read.state !== 'no-school' && read.leaveUnread).toBeTypeOf('function')
    expect(row()).toMatchObject({ sub: 'Absent', unexplained: true })
  })

  it.each(['failed', 'loading', 'off'])('is only absent while the leave read is %s', (state) => {
    leave = { state }
    expect(row()?.sub).toBe('Absent')
    expect(row()?.warning).toBeUndefined()
  })
})
