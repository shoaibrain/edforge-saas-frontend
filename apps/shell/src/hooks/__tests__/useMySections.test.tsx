/**
 * Today's teach job asks which classrooms the user teaches only when they hold
 * Teacher at the school, filtered by their own staff id (Round 4 C-01).
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const state = vi.hoisted(() => ({ user: null as Record<string, unknown> | null }))
const api = vi.hoisted(() => ({ apiGet: vi.fn() }))
vi.mock('../../lib/api', async (importOriginal) => ({ ...(await importOriginal<object>()), apiGet: api.apiGet }))
vi.mock('../../stores/auth.store', () => ({ useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: state.user }) }))

import { useMySections } from '../useMySections'

const S = 'school-1'
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
)

afterEach(() => {
  api.apiGet.mockReset()
  state.user = null
})

describe('useMySections', () => {
  it('asks nothing of someone who does not hold Teacher here', async () => {
    state.user = { id: 'u-1', globalRole: 'TenantAdmin', assignments: { [S]: 'Principal' } }
    const { result } = renderHook(() => useMySections(S, 'ay-1'), { wrapper })
    expect(result.current.state).toBe('unknown')
    await new Promise((r) => setTimeout(r, 20))
    expect(api.apiGet).not.toHaveBeenCalled()
  })

  it('a principal who also teaches gets their classrooms, by their staff id', async () => {
    state.user = { id: 'u-2', globalRole: 'StandardUser', assignments: { [S]: 'Principal' }, schoolRoles: { [S]: ['Principal', 'Teacher'] } }
    api.apiGet.mockImplementation(async (url: string) =>
      url === '/users/u-2' ? { staffId: 'staff-9' } : { items: [{ sectionId: 'sec-1', sectionNumber: 'A', courseName: 'Mathematics 9' }] },
    )
    const { result } = renderHook(() => useMySections(S, 'ay-1'), { wrapper })
    await waitFor(() => expect(result.current.state).toBe('ready'))
    expect(result.current.sections.map((s) => s.sectionId)).toEqual(['sec-1'])
    expect(api.apiGet).toHaveBeenCalledWith('/academics/sections', expect.objectContaining({ schoolId: S, academicYearId: 'ay-1', teacherId: 'staff-9' }))
  })

  it('leaves the teach job out when the user has no staff record', async () => {
    state.user = { id: 'u-3', globalRole: 'StandardUser', assignments: { [S]: 'Teacher' } }
    api.apiGet.mockResolvedValue({ staffId: null })
    const { result } = renderHook(() => useMySections(S, 'ay-1'), { wrapper })
    await waitFor(() => expect(result.current.state).toBe('unknown'))
    expect(api.apiGet).toHaveBeenCalledTimes(1)
  })

  it('leaves the teach job out when the read fails, rather than guessing', async () => {
    state.user = { id: 'u-4', globalRole: 'StandardUser', assignments: { [S]: 'Teacher' } }
    api.apiGet.mockImplementation(async (url: string) => {
      if (url === '/users/u-4') return { staffId: 'staff-4' }
      throw new Error('403')
    })
    const { result } = renderHook(() => useMySections(S, 'ay-1'), { wrapper })
    await waitFor(() => expect(result.current.state).toBe('unknown'))
  })
})
