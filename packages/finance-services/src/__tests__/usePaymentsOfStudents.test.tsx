/**
 * The agreement page's targeted payment read (#630): one payment-list search
 * per term, paged with the cursor, joined once per payment; never the plain
 * school-wide list, and nothing at all without a term.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ReactNode } from 'react'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const apiGet = vi.fn()
vi.mock('@edforge/api-client', () => ({
  api: { get: vi.fn() },
  apiGet: (...args: unknown[]) => apiGet(...args),
  apiPost: vi.fn(),
  apiDelete: vi.fn(),
  apiPatch: vi.fn(),
  apiPut: vi.fn(),
}))

import { usePaymentsOfStudents } from '../hooks/usePayments'

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
)

beforeEach(() => {
  apiGet.mockReset()
})

describe('usePaymentsOfStudents', () => {
  it('searches the payment list once per term, follows the cursor, and lists a shared payment once', async () => {
    apiGet.mockImplementation((_url: string, params: { search: string; cursor?: string }) => {
      if (params.search === 'STU-0001' && !params.cursor) return Promise.resolve({ items: [{ id: 'p-1' }, { id: 'p-family' }], lastEvaluatedKey: 'c-2', hasMore: true })
      if (params.search === 'STU-0001') return Promise.resolve({ items: [{ id: 'p-2' }], hasMore: false })
      return Promise.resolve({ items: [{ id: 'p-family' }, { id: 'p-3' }], hasMore: false })
    })
    const { result } = renderHook(() => usePaymentsOfStudents('s-1', ['STU-0002', 'STU-0001']), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(apiGet.mock.calls).toEqual([
      ['/finance/schools/s-1/payments', { search: 'STU-0001', limit: 200 }],
      ['/finance/schools/s-1/payments', { search: 'STU-0002', limit: 200 }],
      ['/finance/schools/s-1/payments', { search: 'STU-0001', limit: 200, cursor: 'c-2' }],
    ])
    expect(result.current.data?.map((p) => p.id).sort()).toEqual(['p-1', 'p-2', 'p-3', 'p-family'])
  })

  it('reads nothing without a term', () => {
    renderHook(() => usePaymentsOfStudents('s-1', []), { wrapper })
    expect(apiGet).not.toHaveBeenCalled()
  })
})
