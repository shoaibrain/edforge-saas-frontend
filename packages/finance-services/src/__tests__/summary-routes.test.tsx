/**
 * Route-shape guards and hook reads for the server totals Finance shows:
 * - GET /finance/schools/:schoolId/dashboard/summary?academicYear= (billing:view);
 * - GET /finance/schools/:schoolId/payments/summary?from=&to= (billing:view).
 * A wrong path is a 403 from API Gateway at runtime. Mocked at the apiGet
 * boundary with the bodies the finance service returns.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ReactNode } from 'react'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

vi.mock('@edforge/api-client', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPut: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn(), api: { get: vi.fn() } }))

import { apiGet } from '@edforge/api-client'
import { getDashboardSummary, getPaymentsSummary } from '../services/payments.service'
import { paymentKeys, useDashboardSummary, usePaymentsSummary } from '../hooks/usePayments'

const DASHBOARD = {
  totalInvoiced: 6000,
  totalCollected: 3000,
  previousBalanceCollected: 0,
  outstanding: 3000,
  outstandingSource: 'invoices',
  truncated: false,
  overdue: 0,
  collectionRate: 50,
  invoicesByStatus: { draft: 2, issued: 1, partially_paid: 0, paid: 1, overdue: 0, cancelled: 0 },
  pastDuePartiallyPaid: { count: 0, amount: 0 },
  draftTotals: { count: 2, amount: 4200 },
  agreementCoverage: { studentsCovered: 3, activeAgreements: 2, invoicedViaAgreement: { count: 1, amount: 2800 } },
  paymentsByGateway: { cash: 1 },
  byGradeLevel: [],
  byFeeType: [{ feeType: 'tuition', invoiceCount: 2, totalAmount: 6000, collectedAmount: 3000 }],
  agingReport: [],
  monthlyCollections: [],
  recentPayments: [],
  recentInvoices: [],
}

const PAYMENTS = {
  schoolId: 's-1',
  from: '2026-11-23',
  to: '2026-11-23',
  completed: { count: 2, amount: 4000 },
  partiallyRefunded: { count: 1, amount: 3000, refundedAmount: 1000, netAmount: 2000 },
  refunded: { count: 0, amount: 0 },
  voided: { count: 0, amount: 0 },
  pending: { count: 0, amount: 0 },
  failed: { count: 0, amount: 0 },
  netCollected: 6000,
  totalRefunded: 1000,
  totalCount: 3,
  truncated: false,
  generatedAt: '2026-11-23T06:00:00.000Z',
}

function wrapper(client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

beforeEach(() => vi.mocked(apiGet).mockReset())

describe('dashboard summary route', () => {
  it('reads the school-scoped summary with the year name as academicYear', async () => {
    vi.mocked(apiGet).mockResolvedValue(DASHBOARD)
    await getDashboardSummary('sch-1', { academicYear: '2083' })
    expect(vi.mocked(apiGet)).toHaveBeenCalledWith('/finance/schools/sch-1/dashboard/summary', { academicYear: '2083' })
  })

  it('reads the year once and keeps the draft and agreement figures', async () => {
    vi.mocked(apiGet).mockResolvedValue(DASHBOARD)
    const { result } = renderHook(() => useDashboardSummary('s-1', { academicYear: '2083' }), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(vi.mocked(apiGet)).toHaveBeenCalledTimes(1)
    expect(result.current.data?.draftTotals).toEqual({ count: 2, amount: 4200 })
    expect(result.current.data?.agreementCoverage.activeAgreements).toBe(2)
  })

  it('waits while it is not enabled', () => {
    const { result } = renderHook(() => useDashboardSummary('s-1', { academicYear: '2083' }, { enabled: false }), { wrapper: wrapper() })
    expect(result.current.fetchStatus).toBe('idle')
    expect(vi.mocked(apiGet)).not.toHaveBeenCalled()
  })

  it('the school key is the prefix of every period, so one invalidation refreshes them all', async () => {
    vi.mocked(apiGet).mockResolvedValue(DASHBOARD)
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { result } = renderHook(() => useDashboardSummary('s-1', { academicYear: '2083' }), { wrapper: wrapper(client) })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    await client.invalidateQueries({ queryKey: paymentKeys.dashboard('s-1') })
    await waitFor(() => expect(vi.mocked(apiGet)).toHaveBeenCalledTimes(2))
  })
})

describe('payments summary route', () => {
  it('sends the school days as from and to', async () => {
    vi.mocked(apiGet).mockResolvedValue(PAYMENTS)
    await getPaymentsSummary('sch-1', { from: '2026-11-23', to: '2026-11-23' })
    expect(vi.mocked(apiGet)).toHaveBeenCalledWith('/finance/schools/sch-1/payments/summary', { from: '2026-11-23', to: '2026-11-23' }, { meta: { gracefulDegradation: true } })
  })

  it('a body that is not a summary is an error, not a zero total', async () => {
    vi.mocked(apiGet).mockResolvedValue({ message: 'Missing Authentication Token' })
    await expect(getPaymentsSummary('sch-1')).rejects.toThrow()
  })

  it('waits while it is not enabled', () => {
    const { result } = renderHook(() => usePaymentsSummary('s-1', { from: '2026-11-23', to: '2026-11-23' }, { enabled: false }), { wrapper: wrapper() })
    expect(result.current.fetchStatus).toBe('idle')
    expect(vi.mocked(apiGet)).not.toHaveBeenCalled()
  })
})
