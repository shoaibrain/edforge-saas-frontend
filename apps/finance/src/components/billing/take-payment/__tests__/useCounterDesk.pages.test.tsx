/**
 * The counter reads one page of owing accounts and says where the list stops
 * when the school owes past it; the drawer stops paging at the first received
 * payment from before today. Both keep the page inside its request budget at
 * real scale.
 */
import { describe, expect, it, vi } from 'vitest'
import { createContext, type ReactNode } from 'react'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from '../../../../../../../test-utils/mocks/server'

vi.mock('@edforge/abac', () => ({ ABACContext: createContext(null), useIsSchoolAccountant: () => false }))

import { useCounterDesk } from '../useCounterDesk'

const account = (n: number) => ({ id: `acc-${n}`, studentId: `stu-${n}`, schoolId: 'sch-1', studentName: `Student ${n}`, balance: 1000, totalPaid: 0, createdAt: '', updatedAt: '' })
const payment = (n: number, at: string) => ({ id: `pay-${n}`, schoolId: 'sch-1', amount: 100, currency: 'NPR', gateway: 'cash', status: 'completed', paidAt: at, createdAt: at, receiptNumber: `R-${n}`, metadata: {}, refunds: [] })

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
}

describe('useCounterDesk reads', () => {
  it('reads one page of accounts and says how many the lists hold when more owe', async () => {
    const cursors: (string | null)[] = []
    server.use(
      http.get('*/finance/schools/:schoolId/student-accounts', ({ request }) => {
        cursors.push(new URL(request.url).searchParams.get('cursor'))
        return HttpResponse.json({ items: [account(1), account(2)], hasMore: true, lastEvaluatedKey: 'k1' })
      }),
    )
    const { result } = renderHook(() => useCounterDesk('sch-1', '2026-12-06', 'Asia/Kathmandu', { drawer: false }), { wrapper })
    await waitFor(() => expect(result.current.owing.map((r) => r.studentId)).toEqual(['stu-1', 'stu-2']))
    expect(result.current.accountsShort).toBe(2)
    expect(cursors).toEqual([null])
  })

  it('says nothing about a cap when the page holds everyone', async () => {
    server.use(http.get('*/finance/schools/:schoolId/student-accounts', () => HttpResponse.json({ items: [account(1)], hasMore: false })))
    const { result } = renderHook(() => useCounterDesk('sch-1', '2026-12-06', 'Asia/Kathmandu', { drawer: false }), { wrapper })
    await waitFor(() => expect(result.current.owing).toHaveLength(1))
    expect(result.current.accountsShort).toBe(0)
  })

  it("stops reading the drawer's payments at the first received one from before today", async () => {
    const cursors: (string | null)[] = []
    server.use(
      http.get('*/finance/schools/:schoolId/student-accounts', () => HttpResponse.json({ items: [], hasMore: false })),
      http.get('*/finance/schools/:schoolId/payments/summary', () => HttpResponse.json({})),
      http.get('*/finance/schools/:schoolId/payments', ({ request }) => {
        const cursor = new URL(request.url).searchParams.get('cursor')
        cursors.push(cursor)
        return HttpResponse.json({ items: [payment(1, '2026-12-06T04:00:00.000Z'), payment(2, '2026-12-04T04:00:00.000Z')], hasMore: true, lastEvaluatedKey: `k${cursors.length}` })
      }),
    )
    const { result } = renderHook(() => useCounterDesk('sch-1', '2026-12-06', 'Asia/Kathmandu'), { wrapper })
    await waitFor(() => expect(result.current.drawer.count).toBe(1))
    expect(cursors).toEqual([null])
    expect(result.current.drawerShort).toBe(false)
  })

  it("keeps reading while a page's oldest payment is still today's", async () => {
    const cursors: (string | null)[] = []
    server.use(
      http.get('*/finance/schools/:schoolId/student-accounts', () => HttpResponse.json({ items: [], hasMore: false })),
      http.get('*/finance/schools/:schoolId/payments/summary', () => HttpResponse.json({})),
      http.get('*/finance/schools/:schoolId/payments', ({ request }) => {
        const cursor = new URL(request.url).searchParams.get('cursor')
        cursors.push(cursor)
        return cursor
          ? HttpResponse.json({ items: [payment(2, '2026-12-06T03:00:00.000Z')], hasMore: false })
          : HttpResponse.json({ items: [payment(1, '2026-12-06T04:00:00.000Z')], hasMore: true, lastEvaluatedKey: 'k1' })
      }),
    )
    const { result } = renderHook(() => useCounterDesk('sch-1', '2026-12-06', 'Asia/Kathmandu'), { wrapper })
    await waitFor(() => expect(result.current.drawer.count).toBe(2))
    expect(cursors).toEqual([null, 'k1'])
  })
})
