import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const apiGet = vi.fn()
vi.mock('../index', () => ({ apiGet: (...a: unknown[]) => apiGet(...a), apiPatch: vi.fn(), apiPost: vi.fn() }))

import { useLeaveForToday } from '../hooks/kinds/leave'

const TODAY = '2027-02-10'
const row = (leaveId: string, status: string, startDate: string, endDate: string) => ({ leaveId, status, startDate, endDate })
const ROWS = [
  row('away', 'approved', '2027-02-09', '2027-02-10'),
  row('later', 'approved', '2027-03-01', '2027-03-02'),
  row('asked', 'pending', '2027-02-15', '2027-02-16'),
  row('no', 'rejected', TODAY, TODAY),
]
const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client: new QueryClient() }, children)
const ids = (read: { data?: { items: Array<{ leaveId: string }> } }) => read.data?.items.map((l) => l.leaveId)

describe('useLeaveForToday', () => {
  beforeEach(() => { apiGet.mockReset() })

  it('takes who is away today and what waits from one read', async () => {
    apiGet.mockResolvedValue({ items: ROWS, truncated: false })
    const { result } = renderHook(() => useLeaveForToday('s1', TODAY), { wrapper })
    await waitFor(() => expect(result.current.waiting.state).toBe('ready'))
    expect(ids(result.current.away)).toEqual(['away'])
    expect(ids(result.current.waiting)).toEqual(['asked'])
    expect(apiGet).toHaveBeenCalledTimes(1)
  })

  it('asks the two filtered reads when the server cut the long one short', async () => {
    apiGet.mockImplementation((_url: string, q: { status?: string }) => Promise.resolve(
      q.status ? { items: ROWS.filter((l) => l.status === q.status), truncated: false } : { items: [], truncated: true },
    ))
    const { result } = renderHook(() => useLeaveForToday('s1', TODAY), { wrapper })
    await waitFor(() => expect(ids(result.current.waiting)).toEqual(['asked']))
    await waitFor(() => expect(result.current.away.state).toBe('ready'))
    expect(apiGet).toHaveBeenCalledTimes(3)
  })
})
