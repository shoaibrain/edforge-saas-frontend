/**
 * Today's teach job asks which classrooms the user teaches only when they hold
 * Teacher at the school, from the dated timetable (Round 4 C-01, #1628 R4B-11).
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const state = vi.hoisted(() => ({ user: null as Record<string, unknown> | null }))
const api = vi.hoisted(() => ({ apiGet: vi.fn() }))
vi.mock('../../lib/api', async (importOriginal) => ({ ...(await importOriginal<object>()), apiGet: api.apiGet }))
vi.mock('../../stores/auth.store', () => ({ useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: state.user }) }))

import { timetableSections, useMySections } from '../useMySections'

const S = 'school-1'
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
)

afterEach(() => {
  api.apiGet.mockReset()
  state.user = null
})

const timetable = {
  date: '2026-12-09',
  schoolId: S,
  isSchoolDay: true,
  bell: null,
  periods: [
    { classPeriodId: 'p1', order: 1, startTime: '10:00', endTime: '10:45', sectionId: 'sec-1', sectionName: 'Grade 9 A', periodName: 'Period 1', room: '12', courseName: 'Mathematics', staff: [], cover: null, attendanceTaken: true },
    { classPeriodId: 'p3', order: 3, startTime: '11:30', endTime: '12:15', sectionId: 'sec-1', sectionName: 'Grade 9 A', periodName: 'Period 3', room: '12', courseName: 'Mathematics', staff: [], cover: null, attendanceTaken: null },
    { classPeriodId: 'p2', order: 2, startTime: '10:45', endTime: '11:30', sectionId: 'sec-2', sectionName: 'Grade 10 B', periodName: 'Period 2', room: null, courseName: null, staff: [], cover: null, attendanceTaken: null },
  ],
}

describe('useMySections', () => {
  it('asks nothing of someone who does not hold Teacher here', async () => {
    state.user = { id: 'u-1', globalRole: 'TenantAdmin', assignments: { [S]: 'Principal' } }
    const { result } = renderHook(() => useMySections(S), { wrapper })
    expect(result.current.state).toBe('unknown')
    await new Promise((r) => setTimeout(r, 20))
    expect(api.apiGet).not.toHaveBeenCalled()
  })

  it("a principal who also teaches gets today's classrooms in one timetable read", async () => {
    state.user = { id: 'u-2', globalRole: 'StandardUser', assignments: { [S]: 'Principal' }, schoolRoles: { [S]: ['Principal', 'Teacher'] } }
    api.apiGet.mockResolvedValue(timetable)
    const { result } = renderHook(() => useMySections(S), { wrapper })
    await waitFor(() => expect(result.current.state).toBe('ready'))
    expect(api.apiGet).toHaveBeenCalledTimes(1)
    expect(api.apiGet).toHaveBeenCalledWith('/academics/sections', { schoolId: S, view: 'timetable', teacher: 'me' })
    expect(result.current.sections.map((s) => [s.sectionId, s.meetings?.map((m) => m.classPeriodId)])).toEqual([
      ['sec-1', ['p1', 'p3']],
      ['sec-2', ['p2']],
    ])
    // 2026-12-09 is a Wednesday.
    expect(result.current.sections[0].meetings?.[0].dayOfWeek).toBe(3)
  })

  it('leaves the teach job out when the read fails (403 TIMETABLE_STAFF_ONLY or otherwise), rather than guessing', async () => {
    state.user = { id: 'u-4', globalRole: 'StandardUser', assignments: { [S]: 'Teacher' } }
    api.apiGet.mockRejectedValue(Object.assign(new Error('403'), { status: 403, code: 'TIMETABLE_STAFF_ONLY' }))
    const { result } = renderHook(() => useMySections(S), { wrapper })
    await waitFor(() => expect(result.current.state).toBe('unknown'))
  })
})

describe('timetableSections', () => {
  it('is empty on a day with no periods', () => {
    expect(timetableSections({ ...timetable, periods: [] } as never)).toEqual([])
  })
})
