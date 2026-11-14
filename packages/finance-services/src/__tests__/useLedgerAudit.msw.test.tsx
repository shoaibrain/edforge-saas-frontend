/**
 * FIN-4.9: useLedgerAudit against the real api-client and an MSW server —
 * the cursor round-trips, a 403 is not retried, and a 5xx is.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import type { ReactNode } from 'react'
import { renderHook, waitFor, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from '../../../../test-utils/mocks/server'

vi.mock('@edforge/auth', () => ({ getIdToken: async () => 'test-token' }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

import { useLedgerAudit } from '../hooks/useLedgerAudit'

const row = (id: string) => ({
  id,
  action: 'payment.recorded',
  subjectType: 'PAYMENT',
  subjectId: 'p-1',
  schoolId: 's-1',
  actorId: 'u-1',
  occurredAt: '2026-06-01T10:00:00Z',
})

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

afterEach(() => server.resetHandlers())

describe('useLedgerAudit (MSW)', () => {
  it('sends the subject, then the last key back as the cursor', async () => {
    const seen: Array<Record<string, string>> = []
    server.use(
      http.get('*/finance/schools/s-1/audit', ({ request }) => {
        const q = Object.fromEntries(new URL(request.url).searchParams)
        seen.push(q)
        return q.cursor === 'k1'
          ? HttpResponse.json({ items: [row('a2')], hasMore: false })
          : HttpResponse.json({ items: [row('a1')], lastEvaluatedKey: 'k1', hasMore: true })
      }),
    )
    const { result } = renderHook(() => useLedgerAudit('s-1', 'PAYMENT', 'p-1'), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.items).toHaveLength(1))
    expect(result.current.hasMore).toBe(true)
    act(() => result.current.loadMore())
    await waitFor(() => expect(result.current.items.map((e) => e.id)).toEqual(['a1', 'a2']))
    expect(seen[0]).toMatchObject({ entityType: 'PAYMENT', entityId: 'p-1' })
    expect(seen[0].cursor).toBeUndefined()
    expect(seen[1].cursor).toBe('k1')
    expect(result.current.hasMore).toBe(false)
  })

  it('a 403 is final: one request, errorStatus 403', async () => {
    let calls = 0
    server.use(
      http.get('*/finance/schools/s-1/audit', () => {
        calls += 1
        return HttpResponse.json({ message: 'Forbidden' }, { status: 403 })
      }),
    )
    const { result } = renderHook(() => useLedgerAudit('s-1', 'INVOICE', 'i-1'), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.errorStatus).toBe(403))
    expect(calls).toBe(1)
  })

  it('a 5xx is retried, and a body without items reads as empty', async () => {
    let calls = 0
    server.use(
      http.get('*/finance/schools/s-1/audit', () => {
        calls += 1
        return calls === 1 ? HttpResponse.json({}, { status: 503 }) : HttpResponse.json({})
      }),
    )
    const { result } = renderHook(() => useLedgerAudit('s-1', 'INVOICE', 'i-1'), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(calls).toBe(2)
    expect(result.current.items).toEqual([])
    expect(result.current.error).toBeNull()
  })
})
