import { describe, it, expect, vi } from 'vitest'
import { renderHook, waitFor, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useFinancePaginatedQuery } from '../hooks/useFinancePaginatedQuery'
import type { FinancePaginatedResponse } from '../types/pagination'

function wrapper(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    )
  }
}

describe('useFinancePaginatedQuery', () => {
  it('reports an error, not an empty list, when offline with nothing read', async () => {
    onlineManager.setOnline(false)
    try {
      const queryFn = vi.fn()
      const client = new QueryClient()
      const { result, unmount } = renderHook(() => useFinancePaginatedQuery({ queryKey: ['test', 'offline'], queryFn }), {
        wrapper: wrapper(client),
      })

      expect(result.current.error).toBeTruthy()
      expect(result.current.items).toEqual([])
      expect(queryFn).not.toHaveBeenCalled()
      // Drop the waiting read, so going back online does not run it.
      unmount()
      client.clear()
    } finally {
      onlineManager.setOnline(true)
    }
  })

  it('flattens two pages and passes cursor on second request', async () => {
    const queryFn = vi
      .fn<
        (params: { limit: number; cursor?: string }) => Promise<FinancePaginatedResponse<{ id: string }>>
      >()
      .mockResolvedValueOnce({
        items: [{ id: '1' }],
        hasMore: true,
        lastEvaluatedKey: 'c2',
      })
      .mockResolvedValueOnce({
        items: [{ id: '2' }],
        hasMore: false,
      })

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { result } = renderHook(
      () =>
        useFinancePaginatedQuery({
          queryKey: ['test', 'paginated'],
          queryFn,
          limit: 50,
        }),
      { wrapper: wrapper(client) },
    )

    await waitFor(() => expect(result.current.items).toHaveLength(1))

    act(() => {
      result.current.loadMore()
    })

    await waitFor(() => expect(result.current.items).toHaveLength(2))
    expect(queryFn).toHaveBeenNthCalledWith(2, expect.objectContaining({ cursor: 'c2' }))
  })

  it('reports `partial` from the last page read', async () => {
    const queryFn = vi
      .fn<(params: { limit: number; cursor?: string }) => Promise<FinancePaginatedResponse<{ id: string }>>>()
      .mockResolvedValueOnce({ items: [{ id: '1' }], hasMore: true, lastEvaluatedKey: 'c2', partial: true })
      .mockResolvedValueOnce({ items: [{ id: '9' }], hasMore: false })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { result } = renderHook(
      () => useFinancePaginatedQuery({ queryKey: ['test', 'partial'], queryFn }),
      { wrapper: wrapper(client) },
    )
    await waitFor(() => expect(result.current.partial).toBe(true))
    act(() => result.current.loadMore())
    await waitFor(() => expect(result.current.items).toHaveLength(1))
    expect(result.current.partial).toBe(false)
  })
})
