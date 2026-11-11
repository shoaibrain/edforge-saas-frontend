import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

vi.mock('@edforge/api-client', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
}))

import { apiGet } from '@edforge/api-client'
import { useEnrolledStudents } from '../hooks/usePayments'

const mockApiGet = vi.mocked(apiGet)

function wrapper(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
}

function student(i: number) {
  return { studentId: `s-${i}`, fullName: `Student ${i}`, currentGradeLevel: '9', status: 'active' }
}

describe('useEnrolledStudents', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  // The pilot school has 607 active students; the old single request stopped
  // at 500, so the last 107 surnames could never be billed from the wizard.
  it('returns every active student at a school larger than one page', async () => {
    const all = Array.from({ length: 607 }, (_, i) => student(i))
    mockApiGet
      .mockResolvedValueOnce({ items: all.slice(0, 250), hasMore: true, lastEvaluatedKey: 'k1' })
      .mockResolvedValueOnce({ items: [], hasMore: true, lastEvaluatedKey: 'k2' })
      .mockResolvedValueOnce({ items: all.slice(250, 500), hasMore: true, lastEvaluatedKey: 'k3' })
      .mockResolvedValueOnce({ items: all.slice(500), hasMore: false })

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { result } = renderHook(() => useEnrolledStudents('sch-1'), { wrapper: wrapper(client) })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toHaveLength(607)
    expect(result.current.data?.at(-1)?.studentId).toBe('s-606')
    for (const [, params] of mockApiGet.mock.calls) {
      expect(params).toMatchObject({ schoolId: 'sch-1', status: 'active' })
    }
  })

  it('reports an error instead of a short roster when a page fails', async () => {
    mockApiGet
      .mockResolvedValueOnce({ items: [student(0)], hasMore: true, lastEvaluatedKey: 'k1' })
      .mockRejectedValueOnce(new Error('network down'))

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { result } = renderHook(() => useEnrolledStudents('sch-1'), { wrapper: wrapper(client) })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.data).toBeUndefined()
  })
})
