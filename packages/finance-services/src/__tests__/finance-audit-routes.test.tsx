/**
 * Export audit's read (#630): `GET /finance/audit/bulk-export` takes the
 * range, the school and an event type as query params, drops the empty ones,
 * pages with the cursor to the end, and names the people in it.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ReactNode } from 'react'
import { renderHook, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const apiGet = vi.fn()
vi.mock('@edforge/api-client', () => ({
  apiGet: (...args: unknown[]) => apiGet(...args),
  apiPost: vi.fn(),
  apiDelete: vi.fn(),
  apiPatch: vi.fn(),
  apiPut: vi.fn(),
}))

import { getFinanceAuditEvents } from '../services/finance-audit.service'
import { useExportFinanceAudit } from '../hooks/useFinanceAudit'

const USER = '11111111-2222-4333-8444-555555555555'
const event = (eventId: string) => ({ eventId, eventType: 'finance.bulk_export.url_minted', occurredAt: '2026-11-20T05:00:00.000Z', operatorId: USER, schoolId: 's-1' })
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>{children}</QueryClientProvider>
)

beforeEach(() => {
  apiGet.mockReset()
})

describe('finance audit route shape', () => {
  it('GET /finance/audit/bulk-export with only the params that are set', async () => {
    apiGet.mockResolvedValueOnce({ items: [], hasMore: false })
    await getFinanceAuditEvents({ from: '2026-11-01', to: '2026-11-25', schoolId: 's-1', eventType: 'finance.agreement.bypassed', operatorId: undefined, limit: 200 })
    expect(apiGet).toHaveBeenCalledWith('/finance/audit/bulk-export', {
      from: '2026-11-01',
      to: '2026-11-25',
      schoolId: 's-1',
      eventType: 'finance.agreement.bypassed',
      limit: 200,
    })
  })

  it('the export reads every page with the cursor and resolves the operator names', async () => {
    apiGet.mockImplementation((url: string, params: Record<string, unknown>) => {
      if (url.startsWith('/users/')) return Promise.resolve({ userId: USER, displayName: 'Kamala Accountant' })
      return Promise.resolve(params.cursor ? { items: [event('e-2')], hasMore: false } : { items: [event('e-1')], lastEvaluatedKey: 'c-2', hasMore: true })
    })
    const { result } = renderHook(() => useExportFinanceAudit(), { wrapper })
    let out: Awaited<ReturnType<typeof result.current.mutateAsync>> | undefined
    await act(async () => { out = await result.current.mutateAsync({ from: '2026-10-31', to: '2026-11-26', schoolId: 's-1' }) })

    const pages = apiGet.mock.calls.filter((c) => c[0] === '/finance/audit/bulk-export').map((c) => c[1])
    expect(pages).toEqual([
      { from: '2026-10-31', to: '2026-11-26', schoolId: 's-1', limit: 200 },
      { from: '2026-10-31', to: '2026-11-26', schoolId: 's-1', limit: 200, cursor: 'c-2' },
    ])
    expect(out?.events.map((e) => e.eventId)).toEqual(['e-1', 'e-2'])
    expect(out?.names).toEqual({ [USER]: 'Kamala Accountant' })
    expect(apiGet).toHaveBeenCalledWith(`/users/${USER}/display-name`)
  })
})
