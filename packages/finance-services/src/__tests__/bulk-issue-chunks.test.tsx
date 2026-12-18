/**
 * Bulk issue from the invoices list: the server refuses more than 100 ids in
 * one request (BULK_ISSUE_TOO_MANY), so the selection goes out in chunks, a
 * failed chunk does not stop the later ones, and the counts are summed.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ReactNode } from 'react'
import { renderHook, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const apiPost = vi.fn()
const apiGet = vi.fn()
vi.mock('@edforge/api-client', () => ({
  api: { get: vi.fn() },
  apiGet: (...args: unknown[]) => apiGet(...args),
  apiPost: (...args: unknown[]) => apiPost(...args),
  apiPut: vi.fn(),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
  apiPostWithStatus: vi.fn(),
}))

import { useBulkIssueInvoices } from '../hooks/usePayments'

const URL = '/finance/schools/s-1/invoices/bulk-issue'

function setup() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  return renderHook(() => useBulkIssueInvoices('s-1'), { wrapper }).result
}

beforeEach(() => {
  apiPost.mockReset()
  apiGet.mockReset()
})

describe('useBulkIssueInvoices', () => {
  it('never sends more than 100 ids in one request and sums the chunks', async () => {
    apiPost.mockImplementation((_url: string, body: { invoiceIds: string[] }) =>
      Promise.resolve({ issued: body.invoiceIds.length, failed: 0 }))
    const ids = Array.from({ length: 230 }, (_, i) => `inv-${i}`)
    const result = setup()

    let answer: unknown
    await act(async () => { answer = await result.current.mutateAsync({ invoiceIds: ids }) })

    expect(apiPost.mock.calls.every(([url]) => url === URL)).toBe(true)
    const sizes = apiPost.mock.calls.map(([, body]) => (body as { invoiceIds: string[] }).invoiceIds.length)
    expect(Math.max(...sizes)).toBeLessThanOrEqual(100)
    expect(sizes.reduce((a, b) => a + b, 0)).toBe(230)
    expect(answer).toEqual({ issued: 230, failed: 0 })
  })

  it('keeps going after a failed chunk and counts only the invoices still in draft as failed', async () => {
    let call = 0
    apiPost.mockImplementation((_url: string, body: { invoiceIds: string[] }) => {
      call += 1
      if (call === 1) return Promise.reject(new Error('timeout'))
      return Promise.resolve({ issued: body.invoiceIds.length, failed: 0 })
    })
    apiGet.mockImplementation((url: string) =>
      Promise.resolve({ id: url, status: url.endsWith('/inv-0') ? 'draft' : 'issued' }))
    const ids = Array.from({ length: 120 }, (_, i) => `inv-${i}`)
    const result = setup()

    let answer: unknown
    await act(async () => { answer = await result.current.mutateAsync({ invoiceIds: ids }) })

    expect(apiPost.mock.calls.length).toBeGreaterThan(1)
    expect(answer).toEqual({ issued: 119, failed: 1 })
  })
})
