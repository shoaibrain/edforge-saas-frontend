/**
 * FIN-8.9: the payments summary against the real api-client and MSW — the
 * period goes as from/to, a refusal is an error, and a void or refund
 * reloads the totals.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import type { ReactNode } from 'react'
import { renderHook, waitFor, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from '../../../../test-utils/mocks/server'

vi.mock('@edforge/auth', () => ({ getIdToken: async () => 'test-token' }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

import { usePaymentsSummary, useVoidPayment, useCreateRefund, useRecordManualPayment, useSetChequeClearance } from '../hooks/usePayments'
import { parsePaymentsSummary } from '../services/payments.service'

const SUMMARY = {
  schoolId: 's-1',
  completed: { count: 4, amount: 8000 },
  partiallyRefunded: { count: 1, amount: 3000, refundedAmount: 1000, netAmount: 2000 },
  refunded: { count: 1, amount: 500 },
  voided: { count: 1, amount: 700 },
  pending: { count: 0, amount: 0 },
  failed: { count: 0, amount: 0 },
  netCollected: 10000,
  totalRefunded: 1500,
  totalCount: 7,
  generatedAt: '2026-11-14T00:00:00.000Z',
}
const URL_PATTERN = '*/finance/schools/s-1/payments/summary'

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

afterEach(() => server.resetHandlers())

describe('usePaymentsSummary (MSW)', () => {
  it('sends the period as from/to and returns the summary', async () => {
    const seen: Array<Record<string, string>> = []
    server.use(
      http.get(URL_PATTERN, ({ request }) => {
        seen.push(Object.fromEntries(new URL(request.url).searchParams))
        return HttpResponse.json(SUMMARY)
      }),
    )
    const { result } = renderHook(() => usePaymentsSummary('s-1', { from: '2026-11-01', to: '2026-11-11' }), {
      wrapper: wrapper(),
    })
    await waitFor(() => expect(result.current.data?.netCollected).toBe(10000))
    expect(seen).toEqual([{ from: '2026-11-01', to: '2026-11-11' }])
  })

  it('a 403 refusal is an error and is not retried', async () => {
    let calls = 0
    server.use(
      http.get(URL_PATTERN, () => {
        calls += 1
        return HttpResponse.json({ code: 'FINANCE_STAFF_REQUIRED', message: 'This needs a finance staff role at this school' }, { status: 403 })
      }),
    )
    const { result } = renderHook(() => usePaymentsSummary('s-1'), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(calls).toBe(1)
  })

  it.each([
    ['void', (h: { v: ReturnType<typeof useVoidPayment> }) => h.v.mutateAsync({ paymentId: 'p-1', data: { reason: 'dup' } })],
    ['refund', (h: { r: ReturnType<typeof useCreateRefund> }) =>
      h.r.mutateAsync({ paymentId: 'p-1', data: { amount: 100, reason: 'x', idempotencyKey: 'k' } as never })],
    ['manual payment', (h: { m: ReturnType<typeof useRecordManualPayment> }) =>
      h.m.mutateAsync({ invoiceId: 'i-1', amount: 100, gateway: 'cash' } as never)],
    ['bounced cheque', (h: { c: ReturnType<typeof useSetChequeClearance> }) =>
      h.c.mutateAsync({ paymentId: 'p-1', data: { outcome: 'bounced', reason: 'Insufficient funds' } })],
  ] as const)('a %s reloads the totals', async (_name, act1) => {
    let calls = 0
    server.use(
      http.get(URL_PATTERN, () => {
        calls += 1
        return HttpResponse.json(SUMMARY)
      }),
      http.post('*/finance/schools/s-1/payments/p-1/void', () => HttpResponse.json({ id: 'p-1', status: 'cancelled' })),
      http.post('*/finance/schools/s-1/payments/p-1/refund', () => HttpResponse.json({ id: 'r-1' })),
      http.post('*/finance/schools/s-1/payments/manual', () => HttpResponse.json({ id: 'p-2' })),
      http.post('*/finance/schools/s-1/payments/p-1/clearance', () => HttpResponse.json({ id: 'p-1', status: 'cancelled', clearance: 'bounced' })),
    )
    const { result } = renderHook(
      () => ({
        s: usePaymentsSummary('s-1'),
        v: useVoidPayment('s-1'),
        r: useCreateRefund('s-1'),
        m: useRecordManualPayment('s-1'),
        c: useSetChequeClearance('s-1'),
      }),
      { wrapper: wrapper() },
    )
    await waitFor(() => expect(result.current.s.isSuccess).toBe(true))
    expect(calls).toBe(1)
    await act(async () => {
      await (act1 as (h: unknown) => Promise<unknown>)(result.current)
    })
    await waitFor(() => expect(calls).toBe(2))
  })
})

describe('parsePaymentsSummary', () => {
  it('rejects bodies that are not a summary', () => {
    expect(parsePaymentsSummary(null)).toBeNull()
    expect(parsePaymentsSummary({})).toBeNull()
    expect(parsePaymentsSummary({ items: [] })).toBeNull()
    expect(parsePaymentsSummary({ ...SUMMARY, netCollected: '10000' })).toBeNull()
    expect(parsePaymentsSummary({ ...SUMMARY, voided: { count: 1 } })).toBeNull()
  })

  it('fills the optional buckets it can do without', () => {
    const { pending: _p, failed: _f, ...rest } = SUMMARY
    const parsed = parsePaymentsSummary(rest)
    expect(parsed?.pending).toEqual({ count: 0, amount: 0 })
    expect(parsed?.failed).toEqual({ count: 0, amount: 0 })
    expect(parsed?.partiallyRefunded.netAmount).toBe(2000)
    expect(parsed?.truncated).toBe(false)
    expect(parsePaymentsSummary({ ...SUMMARY, truncated: true })?.truncated).toBe(true)
  })
})
