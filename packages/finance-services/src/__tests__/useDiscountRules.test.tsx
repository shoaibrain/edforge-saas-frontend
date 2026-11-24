/**
 * Discount rules (#630): the list reads every page of the rules in force and
 * refuses to stand on a part of it.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ReactNode } from 'react'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const apiGet = vi.fn()
vi.mock('@edforge/api-client', () => ({
  apiGet: (...args: unknown[]) => apiGet(...args),
  apiPost: vi.fn(),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
}))

import { useDiscountRules } from '../hooks/useDiscountRules'

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
)
const LIST = '/finance/schools/s-1/discount-rules'

beforeEach(() => apiGet.mockReset())

describe('useDiscountRules', () => {
  it('reads the rules in force page by page, an empty filtered page included', async () => {
    apiGet
      .mockResolvedValueOnce({ items: [{ id: 'a' }], lastEvaluatedKey: 'p2', hasMore: true })
      .mockResolvedValueOnce({ items: [], lastEvaluatedKey: 'p3', hasMore: true })
      .mockResolvedValueOnce({ items: [{ id: 'b' }], hasMore: false })
    const { result } = renderHook(() => useDiscountRules('s-1'), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual([{ id: 'a' }, { id: 'b' }])
    expect(apiGet).toHaveBeenNthCalledWith(1, LIST, { isActive: true, limit: 100 })
    expect(apiGet).toHaveBeenNthCalledWith(2, LIST, { isActive: true, limit: 100, cursor: 'p2' })
    expect(apiGet).toHaveBeenNthCalledWith(3, LIST, { isActive: true, limit: 100, cursor: 'p3' })
  })

  it('fails when the server reports more rules without a cursor', async () => {
    apiGet.mockResolvedValueOnce({ items: [{ id: 'a' }], hasMore: true })
    const { result } = renderHook(() => useDiscountRules('s-1'), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
  })
})
