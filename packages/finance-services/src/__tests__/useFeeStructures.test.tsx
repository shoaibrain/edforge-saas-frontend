import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

vi.mock('../services/fee-structures.service', () => ({
  getFeeStructures: vi.fn(),
  createFeeStructure: vi.fn(),
  updateFeeStructure: vi.fn(),
  deleteFeeStructure: vi.fn(),
}))

import { getFeeStructures } from '../services/fee-structures.service'
import { useFeeStructures, feeStructureKeys } from '../hooks/useFeeStructures'

const mockGet = vi.mocked(getFeeStructures)

function fee(i: number) {
  return { id: `fs-${i}`, name: `Fee ${i}` } as any
}

describe('useFeeStructures', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns every fee structure, not just the first page', async () => {
    const all = Array.from({ length: 75 }, (_, i) => fee(i))
    mockGet
      .mockResolvedValueOnce({ items: all.slice(0, 50), hasMore: true, lastEvaluatedKey: 'k1' })
      .mockResolvedValueOnce({ items: all.slice(50), hasMore: false })

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { result } = renderHook(() => useFeeStructures('sch-1'), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toHaveLength(75)
    expect(mockGet).toHaveBeenNthCalledWith(1, 'sch-1', { limit: 100 })
    expect(mockGet).toHaveBeenNthCalledWith(2, 'sch-1', { limit: 100, cursor: 'k1' })
    // Mutations invalidate this key; it must not change shape.
    expect(client.getQueryData(feeStructureKeys.list('sch-1'))).toHaveLength(75)
  })
})
