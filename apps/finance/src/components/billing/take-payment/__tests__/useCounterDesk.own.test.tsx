/**
 * An accountant's drawer counts the payments they took: `paidBy` is the
 * services' user id (`serviceUserId`), never the Cognito `sub`. Until that id
 * is known the drawer waits instead of showing the school's counter.
 */
import { describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from '../../../../../../../test-utils/mocks/server'

const abac = vi.hoisted(() => ({ ctx: null as unknown }))
vi.mock('@edforge/abac', async () => {
  const { createContext: make } = await import('react')
  abac.ctx = make<unknown>(null)
  return { ABACContext: abac.ctx, useIsSchoolAccountant: () => true }
})

import { useCounterDesk } from '../useCounterDesk'

const DAY = '2026-12-06'
const pay = (id: string, paidBy: string, amount: number, gateway = 'cash') => ({ id, schoolId: 'sch-1', amount, gateway, status: 'completed', paidBy, createdAt: `${DAY}T04:00:00.000Z`, paidAt: `${DAY}T04:00:00.000Z` })

function wrap(user: Record<string, unknown>) {
  const Ctx = abac.ctx as unknown as React.Context<{ user: Record<string, unknown> } | null>
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Ctx.Provider value={{ user }}>{children}</Ctx.Provider>
    </QueryClientProvider>
  )
}

function serve() {
  server.use(
    http.get('*/finance/schools/:schoolId/student-accounts', () => HttpResponse.json({ items: [], hasMore: false })),
    http.get('*/finance/schools/:schoolId/payments/summary', () => HttpResponse.json({ completed: { count: 3, amount: 9999 }, netCollected: 9999, totalCount: 3 })),
    http.get('*/finance/schools/:schoolId/payments', () =>
      HttpResponse.json({ items: [pay('p1', 'svc-me', 1000), pay('p2', 'cognito-sub-me', 2000), pay('p3', 'svc-other', 4000, 'esewa')], hasMore: false }),
    ),
  )
}

describe('useCounterDesk: my drawer', () => {
  it("counts the payments whose paidBy is the services' user id, not the Cognito sub", async () => {
    serve()
    const { result } = renderHook(() => useCounterDesk('sch-1', DAY, 'Asia/Kathmandu'), { wrapper: wrap({ id: 'cognito-sub-me', serviceUserId: 'svc-me' }) })
    await waitFor(() => expect(result.current.drawerLoading).toBe(false))
    expect(result.current.drawer.total).toBe(1000)
    expect(result.current.drawer.count).toBe(1)
    expect(result.current.taken.map((p) => p.id)).toEqual(['p1'])
  })

  it("waits for the services' user id instead of showing the school's counter", async () => {
    serve()
    const { result } = renderHook(() => useCounterDesk('sch-1', DAY, 'Asia/Kathmandu'), { wrapper: wrap({ id: 'cognito-sub-me' }) })
    await waitFor(() => expect(result.current.accountsLoading).toBe(false))
    expect(result.current.drawerLoading).toBe(true)
    expect(result.current.drawer.total).toBe(0)
    expect(result.current.taken).toEqual([])
  })
})
