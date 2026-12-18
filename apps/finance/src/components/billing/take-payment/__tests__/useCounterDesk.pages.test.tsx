/**
 * The counter shows the first page of owing accounts while the rest are read
 * (F-5 round 2), and says where the list stops when a later page fails.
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

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
}

describe('useCounterDesk accounts pages', () => {
  it('shows page one while page two is still on its way', async () => {
    let release!: () => void
    const later = new Promise<void>((r) => (release = r))
    server.use(
      http.get('*/finance/schools/:schoolId/student-accounts', async ({ request }) => {
        if (!new URL(request.url).searchParams.get('cursor')) return HttpResponse.json({ items: [account(1)], hasMore: true, lastEvaluatedKey: 'k1' })
        await later
        return HttpResponse.json({ items: [account(2)], hasMore: false })
      }),
    )
    const { result } = renderHook(() => useCounterDesk('sch-1', '2026-12-06', 'Asia/Kathmandu', { drawer: false }), { wrapper })
    await waitFor(() => expect(result.current.owing.map((r) => r.studentId)).toEqual(['stu-1']))
    expect(result.current.accountsLoading).toBe(false)
    expect(result.current.accountsReading).toBe(true)
    release()
    await waitFor(() => expect(result.current.owing).toHaveLength(2))
    expect(result.current.accountsReading).toBe(false)
    expect(result.current.accountsShort).toBe(0)
  })

  it('keeps what it read and says where the list stops when a later page fails', async () => {
    server.use(
      http.get('*/finance/schools/:schoolId/student-accounts', ({ request }) =>
        new URL(request.url).searchParams.get('cursor') ? new HttpResponse(null, { status: 500 }) : HttpResponse.json({ items: [account(1)], hasMore: true, lastEvaluatedKey: 'k1' }),
      ),
    )
    const { result } = renderHook(() => useCounterDesk('sch-1', '2026-12-06', 'Asia/Kathmandu', { drawer: false }), { wrapper })
    await waitFor(() => expect(result.current.accountsShort).toBe(1))
    expect(result.current.accountsFailed).toBe(false)
    expect(result.current.accountsReading).toBe(false)
    expect(result.current.owing).toHaveLength(1)
  })
})
