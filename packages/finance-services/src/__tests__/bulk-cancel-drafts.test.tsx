/**
 * Bulk cancel of drafts (#630): the exact route and body, `dryRun` always
 * sent (the server reads a missing one as true), no idempotency key; a dry
 * run refreshes nothing, a real run refreshes the lists and the summary even
 * when it fails part way.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ReactNode } from 'react'
import { renderHook, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const apiPost = vi.fn()
vi.mock('@edforge/api-client', () => ({
  api: { get: vi.fn() },
  apiGet: vi.fn(),
  apiPost: (...args: unknown[]) => apiPost(...args),
  apiPut: vi.fn(),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
  apiPostWithStatus: vi.fn(),
}))

import { bulkCancelDrafts } from '../services/invoices.service'
import { paymentKeys, useBulkCancelDrafts } from '../hooks/usePayments'

const URL = '/finance/schools/s-1/invoices/bulk-cancel-drafts'
const ANSWER = { matched: 3, cancelled: 0, dryRun: true, sample: ['INV-1', 'INV-2', 'INV-3'] }

beforeEach(() => {
  apiPost.mockReset()
})

describe('bulkCancelDrafts route', () => {
  it('posts the dry run with dryRun: true written out, and nothing else beside the body', async () => {
    apiPost.mockResolvedValue(ANSWER)
    const result = await bulkCancelDrafts('s-1', { olderThanDays: 30, academicYear: '2083', dryRun: true })
    expect(apiPost).toHaveBeenCalledWith(URL, { olderThanDays: 30, academicYear: '2083', dryRun: true })
    expect(apiPost.mock.calls[0]).toHaveLength(2)
    expect(result).toEqual(ANSWER)
  })

  it('posts the real run with dryRun: false', async () => {
    apiPost.mockResolvedValue({ ...ANSWER, cancelled: 3, dryRun: false })
    await bulkCancelDrafts('s-1', { olderThanDays: 90, academicYear: '2083', dryRun: false })
    expect(apiPost).toHaveBeenCalledWith(URL, { olderThanDays: 90, academicYear: '2083', dryRun: false })
  })
})

describe('useBulkCancelDrafts', () => {
  function setup() {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    const { result } = renderHook(() => useBulkCancelDrafts('s-1'), { wrapper })
    const keys = () => invalidate.mock.calls.map((c) => JSON.stringify(c[0]?.queryKey))
    return { result, keys }
  }

  it('a dry run refreshes nothing', async () => {
    const { result, keys } = setup()
    apiPost.mockResolvedValue(ANSWER)
    await act(async () => { await result.current.mutateAsync({ olderThanDays: 30, academicYear: '2083', dryRun: true }) })
    expect(keys()).toEqual([])
  })

  it('a real run refreshes the invoices and the summary, also when the request fails', async () => {
    const { result, keys } = setup()
    apiPost.mockRejectedValue({ response: { status: 504 } })
    await act(async () => { await result.current.mutateAsync({ olderThanDays: 30, academicYear: '2083', dryRun: false }).catch(() => undefined) })
    expect(keys()).toEqual(expect.arrayContaining([JSON.stringify(paymentKeys.invoices('s-1')), JSON.stringify(paymentKeys.dashboard('s-1'))]))
  })
})
