import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useTeacherToday } from '../useTeacherToday'

const ready = <T,>(data: T) => ({ state: 'ready' as const, data, refetch: vi.fn() })

vi.mock('../../../../hooks/useClassPeriods', () => ({ useClassPeriods: () => ({ data: { items: [] }, isLoading: false, refetch: vi.fn() }) }))
vi.mock('@edforge/api-client/hooks', () => ({
  useTimetable: () => ({ state: 'error', refetch: vi.fn() }),
  useSectionsSummary: () => ready({ items: [{ sectionId: 'home', sectionName: '8 B', studentCount: 1, gradeLevel: '8', attendance: { state: 'notMarked', byStatus: {} } }] }),
  useSectionDay: () => ready({ items: [{ studentId: 's1', status: 'absent' }] }),
  useSectionRoster: () => ready({ students: [{ studentId: 's1', studentName: 'Owen Wright' }] }),
  useStudentLeaveQueue: () => ready({ items: [] }),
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
