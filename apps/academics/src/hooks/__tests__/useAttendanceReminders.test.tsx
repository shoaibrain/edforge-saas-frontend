import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const post = vi.hoisted(() => vi.fn())
vi.mock('../../lib/api', () => ({ apiPost: post }))

import { useAttendanceReminders } from '../useAttendanceReminders'

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
const coded = (code: string) => ({ isAxiosError: true, response: { status: 409, data: { code } } })
const ids = (n: number) => Array.from({ length: n }, (_, i) => `s${i}`)

describe('useAttendanceReminders', () => {
  beforeEach(() => post.mockReset())

  it('sends at most 25 classrooms a call, with the reminder reason and day', async () => {
    post.mockResolvedValue({})
    const { result } = renderHook(() => useAttendanceReminders('school'), { wrapper })
    await act(() => result.current.mutateAsync({ sectionIds: ids(30), date: '2026-12-14', text: { subject: 'S', body: 'B' } }))
    expect(post).toHaveBeenCalledTimes(2)
    expect(post.mock.calls[0]![1]).toMatchObject({ schoolId: 'school', reminder: { reason: 'attendance_not_marked', date: '2026-12-14' } })
    expect(post.mock.calls[0]![1].sectionIds).toHaveLength(25)
  })

  it('counts a rate-limited send and a leader-only refusal apart from a failure', async () => {
    post.mockRejectedValueOnce(coded('REMINDER_RATE_LIMITED')).mockRejectedValueOnce({ isAxiosError: true, response: { status: 403, data: { code: 'REMINDER_LEADER_ONLY' } } }).mockRejectedValueOnce(new Error('x'))
    const { result } = renderHook(() => useAttendanceReminders('school'), { wrapper })
    let out: unknown
    await act(async () => {
      out = await result.current.mutateAsync({ sectionIds: ids(75), date: '2026-12-14', text: { subject: 'S', body: 'B' } })
    })
    await waitFor(() => expect(out).toEqual({ sent: 0, limited: 25, failed: 25, forbidden: true }))
  })
})
