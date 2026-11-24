/**
 * Cancelling several invoices (#630): one PATCH per invoice to the invoice
 * route with the reason, a refusal kept with its invoice while the rest still
 * run, progress after each, and one refresh at the end rather than per invoice.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ReactNode } from 'react'
import { renderHook, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const apiPatch = vi.fn()
vi.mock('@edforge/api-client', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiDelete: vi.fn(),
  apiPatch: (...args: unknown[]) => apiPatch(...args),
  apiPut: vi.fn(),
}))

import { useCancelInvoices } from '../hooks/usePayments'

const refusal = { response: { status: 409, data: { statusCode: 409, errorCode: 'CONFLICT', code: 'INVOICE_HAS_PAYMENTS', message: 'raw' } } }

let client: QueryClient
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>

beforeEach(() => {
  apiPatch.mockReset()
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
})

describe('useCancelInvoices', () => {
  it('sends one cancel per invoice, keeps going past a refusal, and refreshes once', async () => {
    apiPatch.mockResolvedValueOnce({ id: 'inv-1' }).mockRejectedValueOnce(refusal).mockResolvedValueOnce({ id: 'inv-3' })
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const progress = vi.fn()
    const { result } = renderHook(() => useCancelInvoices('s-1'), { wrapper })

    let out: Awaited<ReturnType<typeof result.current.mutateAsync>> | undefined
    await act(async () => {
      out = await result.current.mutateAsync({ invoiceIds: ['inv-1', 'inv-2', 'inv-3'], reason: '  Billed twice  ', onProgress: progress })
    })

    expect(apiPatch.mock.calls).toEqual([
      ['/finance/schools/s-1/invoices/inv-1', { status: 'cancelled', reason: 'Billed twice' }],
      ['/finance/schools/s-1/invoices/inv-2', { status: 'cancelled', reason: 'Billed twice' }],
      ['/finance/schools/s-1/invoices/inv-3', { status: 'cancelled', reason: 'Billed twice' }],
    ])
    expect(out?.cancelled).toEqual(['inv-1', 'inv-3'])
    expect(out?.failed).toEqual([{ invoiceId: 'inv-2', error: refusal }])
    expect(progress.mock.calls).toEqual([[1, 3], [2, 3], [3, 3]])
    expect(invalidate).toHaveBeenCalledTimes(4)
    expect(invalidate.mock.calls.map((c) => (c[0] as { queryKey: unknown[] }).queryKey)).toContainEqual(['payments', 'invoices', 's-1'])
  })
})
