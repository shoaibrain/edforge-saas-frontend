/** Bills, payments and credit notes share one reader: an empty page with a cursor is read past, never shown as an empty list. */
import { describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useFinancePaginatedQuery } from '../hooks/useFinancePaginatedQuery'

describe('a finance list whose first page is empty but has a cursor', () => {
  it('stays loading until the rows arrive', async () => {
    const queryFn = vi.fn(async ({ cursor }: { cursor?: string }) =>
      cursor ? { items: [{ id: 'a' }], hasMore: false } : { items: [], hasMore: true, lastEvaluatedKey: 'c1' },
    )
    const client = new QueryClient()
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    const { result } = renderHook(() => useFinancePaginatedQuery({ queryKey: ['t'], queryFn }), { wrapper })
    const seen: string[] = []
    await waitFor(() => {
      seen.push(`${result.current.isLoading}:${result.current.items.length}`)
      expect(result.current.items).toHaveLength(1)
    })
    expect(seen).not.toContain('false:0')
    expect(queryFn).toHaveBeenCalledTimes(2)
  })
})
