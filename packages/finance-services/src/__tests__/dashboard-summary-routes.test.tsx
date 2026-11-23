/**
 * Route-shape guards and hook reads for the Finance overview's server totals:
 * - GET /finance/schools/:schoolId/dashboard/summary?academicYear=&from=&to=
 *   (billing:view); a wrong path is a 403 from API Gateway at runtime;
 * - one page of completed payments: GET /finance/schools/:schoolId/payments?status=completed&limit=200;
 * - one page of active agreements: GET /finance/schools/:schoolId/agreements?status=active&limit=100.
 * Mocked at the apiGet boundary with the bodies the finance service returns.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ReactNode } from 'react'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

vi.mock('@edforge/api-client', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPut: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn(), api: { get: vi.fn() } }))

import { apiGet } from '@edforge/api-client'
import { getDashboardSummary } from '../services/payments.service'
import { RECENT_PAYMENTS_LIMIT, paymentKeys, useDashboardSummaries, useDashboardSummary, useRecentPayments } from '../hooks/usePayments'
import { useActiveAgreements } from '../hooks/useAgreements'

const aging = (amounts: number[]) =>
  [
    { label: 'Current', minDays: 0, maxDays: 0 },
    { label: '1-30 days', minDays: 1, maxDays: 30 },
    { label: '31-60 days', minDays: 31, maxDays: 60 },
    { label: '61-90 days', minDays: 61, maxDays: 90 },
    { label: '90+ days', minDays: 91, maxDays: null },
  ].map((b, i) => ({ ...b, count: amounts[i] ? 1 : 0, amount: amounts[i] ?? 0 }))

const summaryBody = (totalInvoiced: number) => ({
  totalInvoiced,
  totalCollected: totalInvoiced / 2,
  previousBalanceCollected: 0,
  outstanding: totalInvoiced / 2,
  outstandingSource: 'invoices',
  truncated: false,
  overdue: 0,
  collectionRate: 50,
  invoicesByStatus: { draft: 0, issued: 1, partially_paid: 0, paid: 1, overdue: 0, cancelled: 0 },
  pastDuePartiallyPaid: { count: 0, amount: 0 },
  draftTotals: { count: 0, amount: 0 },
  agreementCoverage: { studentsCovered: 0, activeAgreements: 0, invoicedViaAgreement: { count: 0, amount: 0 } },
  paymentsByGateway: { cash: 1 },
  byGradeLevel: [],
  byFeeType: [],
  agingReport: aging([totalInvoiced / 2]),
  monthlyCollections: [{ month: '2026-11', collected: totalInvoiced / 2, invoiced: totalInvoiced, paymentCount: 1 }],
  recentPayments: [],
  recentInvoices: [],
})

function wrapper(client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

beforeEach(() => vi.mocked(apiGet).mockReset())

describe('dashboard summary route', () => {
  it('reads the school-scoped summary with the period and year as query params', async () => {
    vi.mocked(apiGet).mockResolvedValue(summaryBody(6000))
    await getDashboardSummary('sch-1', { academicYear: '2083', from: '2026-11-17', to: '2026-12-15' })
    expect(vi.mocked(apiGet)).toHaveBeenCalledWith('/finance/schools/sch-1/dashboard/summary', { academicYear: '2083', from: '2026-11-17', to: '2026-12-15' })
  })

  it('reads the whole school with no params', async () => {
    vi.mocked(apiGet).mockResolvedValue(summaryBody(0))
    await getDashboardSummary('sch-1')
    expect(vi.mocked(apiGet)).toHaveBeenCalledWith('/finance/schools/sch-1/dashboard/summary', undefined)
  })
})

describe('useDashboardSummaries', () => {
  it('reads one summary per period, side by side, each under its own key', async () => {
    vi.mocked(apiGet).mockImplementation(async (_url, params) => summaryBody((params as { from?: string } | undefined)?.from === '2026-10-18' ? 3000 : 6000))
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const periods = [
      { filters: { academicYear: '2083', from: '2026-10-18', to: '2026-11-16' } },
      { filters: { academicYear: '2083', from: '2026-11-17', to: '2026-12-15' } },
    ]
    const { result } = renderHook(() => useDashboardSummaries('s-1', periods), { wrapper: wrapper(client) })
    await waitFor(() => expect(result.current.every((q) => q.isSuccess)).toBe(true))
    expect(result.current.map((q) => q.data?.totalInvoiced)).toEqual([3000, 6000])
    expect(result.current[1].data?.monthlyCollections[0]).toEqual({ month: '2026-11', collected: 3000, invoiced: 6000, paymentCount: 1 })
    expect(vi.mocked(apiGet).mock.calls.map((c) => c[1])).toEqual(periods.map((p) => p.filters))
    expect(client.getQueryData(paymentKeys.dashboard('s-1', periods[1].filters))).toMatchObject({ totalInvoiced: 6000 })
  })

  it('does not read a summary that is not enabled', async () => {
    const { result } = renderHook(() => useDashboardSummary('s-1', { from: '2026-11-22', to: '2026-11-22' }, { enabled: false }), { wrapper: wrapper() })
    expect(result.current.fetchStatus).toBe('idle')
    expect(vi.mocked(apiGet)).not.toHaveBeenCalled()
  })
})

describe('useRecentPayments', () => {
  it('reads one page of completed payments, newest first, and keeps whether there are more', async () => {
    vi.mocked(apiGet).mockResolvedValue({
      items: [{ id: 'p1', amount: 2500, gateway: 'cash', status: 'completed', paidAt: '2026-11-22', createdAt: '2026-11-22T04:00:00Z', refunds: [] }],
      lastEvaluatedKey: 'next',
      hasMore: true,
    })
    const { result } = renderHook(() => useRecentPayments('s-1'), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(vi.mocked(apiGet)).toHaveBeenCalledTimes(1)
    expect(vi.mocked(apiGet)).toHaveBeenCalledWith('/finance/schools/s-1/payments', { status: 'completed', limit: RECENT_PAYMENTS_LIMIT })
    expect(RECENT_PAYMENTS_LIMIT).toBe(200)
    expect(result.current.data?.items.map((p) => p.id)).toEqual(['p1'])
    expect(result.current.data?.hasMore).toBe(true)
  })
})

describe('useActiveAgreements', () => {
  it('reads one page of active agreements', async () => {
    vi.mocked(apiGet).mockResolvedValue({ items: [{ id: 'a1', status: 'active' }], hasMore: false, summary: { activeCount: 1, draftCount: 0, studentsCovered: 2 } })
    const { result } = renderHook(() => useActiveAgreements('s-1'), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(vi.mocked(apiGet)).toHaveBeenCalledTimes(1)
    expect(vi.mocked(apiGet)).toHaveBeenCalledWith('/finance/schools/s-1/agreements', { status: 'active', limit: 100 })
    expect(result.current.data).toEqual({ items: [{ id: 'a1', status: 'active' }], hasMore: false })
  })
})
