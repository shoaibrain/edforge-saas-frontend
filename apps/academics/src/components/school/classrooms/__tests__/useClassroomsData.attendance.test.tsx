/**
 * edforge#1599 P1-B: at pilot size (~130 classrooms) the per-classroom
 * attendance reads went out at once and API Gateway answered 429. They now
 * wait their turn, at most 4 at a time, and the gradebook skips them.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useClassroomsData } from '../useClassroomsData'

const DAY = '2026-11-30'
const CLASSROOMS = 130

const io = vi.hoisted(() => ({ calls: 0, inFlight: 0, peak: 0 }))

vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' } }) }))
vi.mock('@edforge/date-utils', async (importOriginal) => ({ ...(await importOriginal<object>()), schoolToday: () => DAY }))

const pages = <T,>(items: T[]) => ({ data: { pages: [{ items }] }, hasNextPage: false, isFetchingNextPage: false, fetchNextPage: vi.fn(), isLoading: false })
vi.mock('../../../../hooks/useSchool', () => ({
  useAcademicYears: () => ({ data: [{ yearId: 'y1', name: '2083', isCurrent: true, startDate: '2026-04-14', endDate: '2027-04-13' }], isLoading: false }),
  useGradingPeriods: () => ({ data: [], isFetched: true }),
}))
vi.mock('../../../../hooks/useSections', () => ({
  useSections: () =>
    pages(Array.from({ length: CLASSROOMS }, (_, i) => ({ sectionId: `s${i}`, courseId: 'c1', sectionName: `s${i}`, sectionNumber: '1', primaryTeacherId: 't', isActive: true, currentEnrollment: 1, maxEnrollment: 30 }))),
  flattenSectionPages: (d: { pages: { items: unknown[] }[] }) => d.pages.flatMap((p) => p.items),
  useSectionsSummary: () => ({ data: undefined }),
  useBulkSectionRosters: (ids: string[]) => ids.map(() => ({ data: { students: [] } })),
}))
vi.mock('../../../../hooks/useCourses', () => ({
  useCourses: () => pages([{ courseId: 'c1', courseName: 'Science', gradeLevels: ['5'] }]),
  flattenCoursePages: (d: { pages: { items: unknown[] }[] }) => d.pages.flatMap((p) => p.items),
}))
vi.mock('../../../../hooks/useStaff', () => ({ useSchoolStaff: () => ({ data: undefined }), flattenStaffData: () => [], getStaffDisplayName: () => '' }))
vi.mock('../../../../hooks/useSectionAttendance', () => ({ sectionAttendanceKeys: { records: (...a: string[]) => ['section-attendance', ...a] } }))
vi.mock('../../../../hooks/useGrades', () => ({ useGradingPolicies: () => ({ data: [] }), useBulkSectionGrades: (ids: string[]) => ids.map(() => ({ data: undefined })) }))
vi.mock('../../../../services/academics.service', () => ({
  getCalendarDays: async () => [{ date: DAY, isInstructionalDay: true }],
  getSectionAttendanceByDate: () => {
    io.calls++
    io.inFlight++
    io.peak = Math.max(io.peak, io.inFlight)
    return new Promise((resolve) =>
      setTimeout(() => {
        io.inFlight--
        resolve({ items: [], hasMore: false })
      }, 1),
    )
  },
}))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
}

afterEach(() => {
  io.calls = 0
  io.inFlight = 0
  io.peak = 0
})

describe('useClassroomsData attendance reads', () => {
  it('reads every classroom, never more than 4 at a time', async () => {
    renderHook(() => useClassroomsData('school-1', undefined), { wrapper })
    await waitFor(() => expect(io.calls).toBe(CLASSROOMS), { timeout: 10_000 })
    await waitFor(() => expect(io.inFlight).toBe(0))
    expect(io.peak).toBe(4)
  })

  it('the gradebook makes no attendance reads', async () => {
    const { result } = renderHook(() => useClassroomsData('school-1', undefined, undefined, undefined, { attendance: false }), { wrapper })
    await waitFor(() => expect(result.current.rows).toHaveLength(CLASSROOMS))
    await act(() => new Promise((r) => setTimeout(r, 50)))
    expect(io.calls).toBe(0)
  })
})
