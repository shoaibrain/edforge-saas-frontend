/**
 * S3-11 (W2-D1, Q9): picking a payer at the counter reads the payer's
 * account once, with what they owe, and "already paid today" comes from it;
 * the school's payment list is never read. The desktop reads the payer's
 * last 10 payments with one filtered read (#854); the phone reads none.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from '../../../../../../../test-utils/mocks/server'

vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }) }))
vi.mock('@edforge/types/use-currency', () => ({ useCurrency: () => ({ formatWhole: (n: number) => `Rs ${n}` }) }))
vi.mock('../../../../layouts/FinanceLayout', () => ({ useFinanceSettings: () => ({ calendarSystem: 'gregorian', currency: 'NPR' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-12-06', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('@edforge/config/carried-name', () => ({ useCarriedName: () => undefined }))
vi.mock('../../../../hooks/useSchoolArchetype', () => ({ useSchoolArchetype: () => 'generic' }))

import { useTakePayment } from '../useTakePayment'

const ACCOUNT = { id: 'acc-1', studentId: 'stu-1', schoolId: 'sch-1', studentName: 'Asha Karki', balance: 4000, totalPaid: 2000, lastPaymentDate: '2026-12-06T04:15:00.000Z', createdAt: '', updatedAt: '' }
const paths: string[] = []
const record = ({ request }: { request: Request }) => {
  const url = new URL(request.url)
  paths.push(url.pathname + url.search)
}

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
}

beforeEach(() => {
  paths.length = 0
  server.events.on('request:start', record)
  server.use(
    http.get('*/finance/schools/:schoolId/student-accounts', () => HttpResponse.json({ items: [ACCOUNT], hasMore: false })),
    http.get('*/finance/schools/:schoolId/payments/summary', () => HttpResponse.json({ completed: { count: 0, amount: 0 }, partiallyRefunded: { count: 0, amount: 0, refundedAmount: 0, netAmount: 0 }, refunded: { count: 0, amount: 0 }, voided: { count: 0, amount: 0 }, pending: { count: 0, amount: 0 }, failed: { count: 0, amount: 0 }, netCollected: 0, totalRefunded: 0, totalCount: 0 })),
    http.get('*/finance/*', () => HttpResponse.json({ items: [], hasMore: false })),
    // The family lookup gates the history read; unmocked it went to the network and outlived waitFor.
    http.get('*/academics/students/:studentId/family', () => HttpResponse.json({ family: null, siblings: [] })),
  )
})
afterEach(() => server.events.removeListener('request:start', record))

describe('useTakePayment reads (S3-11)', () => {
  it("on the desktop, a picked payer reads their account once and only their last 10 payments", async () => {
    const pay = (id: string, paidAt: string) => ({ id, amount: 1000, gateway: 'cash', status: 'completed', paidAt, createdAt: paidAt, receiptNumber: `RCP-${id}`, metadata: {}, refunds: [] })
    server.use(http.get('*/finance/schools/:schoolId/payments', () => HttpResponse.json({ items: [pay('a', '2026-11-01'), pay('b', '2026-12-06')], hasMore: true })))
    const { result } = renderHook(() => useTakePayment('sch-1', { studentId: 'stu-1' } as never), { wrapper })
    await waitFor(() => expect(result.current.paidTodayOnAccount).toBe(true))
    await waitFor(() => expect(result.current.history.payments).toHaveLength(2))
    expect(paths.filter((p) => p.includes('/finance/schools/sch-1/student-accounts?'))).toEqual([expect.stringMatching(/\/finance\/schools\/sch-1\/student-accounts\?studentId=stu-1$/)])
    const payments = paths.filter((p) => /\/payments(\?|$)/.test(p))
    expect(payments).toHaveLength(1)
    expect(payments[0]).toMatch(/\/finance\/schools\/sch-1\/payments\?studentId=stu-1&limit=10$/)
    // Newest first, whatever order the page came in.
    expect(result.current.history.payments?.map((p) => p.id)).toEqual(['b', 'a'])
    expect(result.current.history.family).toBe(false)
  })

  it("a family payer's last 10 payments are the family's, in one read", async () => {
    renderHook(() => useTakePayment('sch-1', { familyId: 'fam-1' } as never), { wrapper })
    await waitFor(() => expect(paths.filter((p) => /\/payments(\?|$)/.test(p))).toHaveLength(1))
    expect(paths.filter((p) => /\/payments(\?|$)/.test(p))[0]).toMatch(/\/finance\/schools\/sch-1\/payments\?familyId=fam-1&limit=10$/)
  })

  it('says nothing was paid today when the account last paid another day', async () => {
    server.use(http.get('*/finance/schools/:schoolId/student-accounts', () => HttpResponse.json({ items: [{ ...ACCOUNT, lastPaymentDate: '2026-12-01' }], hasMore: false })))
    const { result } = renderHook(() => useTakePayment('sch-1', { studentId: 'stu-1' } as never), { wrapper })
    await waitFor(() => expect(result.current.payerAccount?.studentId).toBe('stu-1'))
    expect(result.current.paidTodayOnAccount).toBe(false)
    // Never the school's whole list: every payments read is filtered to the payer.
    expect(paths.filter((p) => /\/payments(\?|$)/.test(p)).every((p) => p.includes('studentId=stu-1'))).toBe(true)
  })

  it('on a phone, the same one account read and no payment list', async () => {
    const { result } = renderHook(() => useTakePayment('sch-1', { studentId: 'stu-1' } as never, { phone: true }), { wrapper })
    await waitFor(() => expect(result.current.paidTodayOnAccount).toBe(true))
    expect(paths.filter((p) => p.includes('/student-accounts?'))).toHaveLength(1)
    expect(paths.some((p) => /\/payments(\?|$)/.test(p))).toBe(false)
  })
})
