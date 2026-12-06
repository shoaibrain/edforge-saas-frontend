/**
 * NET-3 (#752): a year's invoices one server page at a time. The first page
 * is there after one read; the next cursor page is read only when asked.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ReactNode } from 'react'
import { renderHook, act, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const apiGet = vi.fn()
vi.mock('@edforge/api-client', () => ({
  apiGet: (...args: unknown[]) => apiGet(...args),
  apiPost: vi.fn(),
  apiDelete: vi.fn(),
  apiPatch: vi.fn(),
  apiPut: vi.fn(),
}))

import { YEAR_INVOICE_PAGE, useYearInvoicePages } from '../hooks/useFinanceYear'

const invoice = (id: string) => ({ id, invoiceNumber: `INV-${id}`, studentId: `s-${id}`, status: 'issued', grandTotal: 100, amountPaid: 0, amountDue: 100, lineItems: [] })
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
)

beforeEach(() => apiGet.mockReset())

describe('useYearInvoicePages', () => {
  it('shows the first page after one read, and reads the next cursor page on loadMore', async () => {
    apiGet
      .mockResolvedValueOnce({ items: [invoice('1'), invoice('2')], hasMore: true, lastEvaluatedKey: 'k1' })
      .mockResolvedValueOnce({ items: [invoice('3')], hasMore: false })
    const { result } = renderHook(() => useYearInvoicePages('s-1', '2083'), { wrapper })
    await waitFor(() => expect(result.current.items).toHaveLength(2))
    expect(result.current.hasMore).toBe(true)
    expect(apiGet).toHaveBeenCalledTimes(1)
    expect(apiGet).toHaveBeenCalledWith('/finance/schools/s-1/invoices', { academicYear: '2083', limit: YEAR_INVOICE_PAGE })

    act(() => result.current.loadMore())
    await waitFor(() => expect(result.current.items).toHaveLength(3))
    expect(apiGet).toHaveBeenCalledTimes(2)
    expect(apiGet).toHaveBeenLastCalledWith('/finance/schools/s-1/invoices', { academicYear: '2083', limit: YEAR_INVOICE_PAGE, cursor: 'k1' })
    expect(result.current.hasMore).toBe(false)
  })

  it('reads nothing until the year is known', async () => {
    renderHook(() => useYearInvoicePages('s-1', undefined), { wrapper })
    await new Promise((r) => setTimeout(r, 20))
    expect(apiGet).not.toHaveBeenCalled()
  })
})
