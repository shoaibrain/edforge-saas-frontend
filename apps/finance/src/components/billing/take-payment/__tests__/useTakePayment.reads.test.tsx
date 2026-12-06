/**
 * S3-11 (W2-D1, Q9): picking a payer at the counter reads the payer's
 * account once, with what they owe, and "already paid today" comes from it;
 * the school's payment list is never read.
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
  )
})
afterEach(() => server.events.removeListener('request:start', record))

describe('useTakePayment reads (S3-11)', () => {
  it('on the desktop, a picked payer reads their account once and no payment list', async () => {
    const { result } = renderHook(() => useTakePayment('sch-1', { studentId: 'stu-1' } as never), { wrapper })
    await waitFor(() => expect(result.current.paidTodayOnAccount).toBe(true))
    expect(paths.filter((p) => p.includes('/finance/schools/sch-1/student-accounts?'))).toEqual([expect.stringMatching(/\/finance\/schools\/sch-1\/student-accounts\?studentId=stu-1$/)])
    expect(paths.some((p) => /\/payments(\?|$)/.test(p))).toBe(false)
  })

  it('says nothing was paid today when the account last paid another day', async () => {
    server.use(http.get('*/finance/schools/:schoolId/student-accounts', () => HttpResponse.json({ items: [{ ...ACCOUNT, lastPaymentDate: '2026-12-01' }], hasMore: false })))
    const { result } = renderHook(() => useTakePayment('sch-1', { studentId: 'stu-1' } as never), { wrapper })
    await waitFor(() => expect(result.current.payerAccount?.studentId).toBe('stu-1'))
    expect(result.current.paidTodayOnAccount).toBe(false)
    expect(paths.some((p) => /\/payments(\?|$)/.test(p))).toBe(false)
  })

  it('on a phone, the same one account read and no payment list', async () => {
    const { result } = renderHook(() => useTakePayment('sch-1', { studentId: 'stu-1' } as never, { phone: true }), { wrapper })
    await waitFor(() => expect(result.current.paidTodayOnAccount).toBe(true))
    expect(paths.filter((p) => p.includes('/student-accounts?'))).toHaveLength(1)
    expect(paths.some((p) => /\/payments(\?|$)/.test(p))).toBe(false)
  })
})
