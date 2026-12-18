/**
 * F-5b at the counter: with no network a cash or cheque payment is kept on
 * this device (one queued request per receipt, nothing posted) and the
 * result says it waits; any other method can't be taken offline and says so.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from '../../../../../../../test-utils/mocks/server'

vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }) }))
vi.mock('@edforge/types/use-currency', () => ({ useCurrency: () => ({ formatWhole: (n: number) => `Rs ${n}` }) }))
vi.mock('../../../../layouts/FinanceLayout', () => ({ useFinanceSettings: () => ({ calendarSystem: 'gregorian', currency: 'NPR' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-12-06', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('@edforge/config/carried-name', () => ({ useCarriedName: () => undefined }))
vi.mock('../../../../hooks/useSchoolArchetype', () => ({ useSchoolArchetype: () => 'generic' }))
const queuePayment = vi.fn((..._args: unknown[]) => `save-${queuePayment.mock.calls.length}`)
vi.mock('../offline-payments', async (importOriginal) => ({ ...(await importOriginal<object>()), queuePayment: (...args: unknown[]) => queuePayment(...args) }))

import { useTakePayment } from '../useTakePayment'

const ACCOUNT = { id: 'acc-1', studentId: 'stu-1', schoolId: 'sch-1', studentName: 'Asha Karki', balance: 2000, totalPaid: 0, lastPaymentDate: null, createdAt: '', updatedAt: '' }
const INVOICE = { id: 'inv-1', invoiceNumber: 'INV-1', studentId: 'stu-1', studentName: 'Asha Karki', status: 'issued', amountDue: 2000, grandTotal: 2000, dueDate: '2026-11-01', lineItems: [] }
const posts: string[] = []

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
}
function setOnline(online: boolean) {
  Object.defineProperty(window.navigator, 'onLine', { value: online, configurable: true })
  window.dispatchEvent(new Event(online ? 'online' : 'offline'))
}

beforeEach(() => {
  posts.length = 0
  queuePayment.mockClear()
  server.use(
    http.get('*/finance/schools/:schoolId/student-accounts', () => HttpResponse.json({ items: [ACCOUNT], hasMore: false })),
    http.get('*/finance/schools/:schoolId/invoices', () => HttpResponse.json({ items: [INVOICE], hasMore: false })),
    http.get('*/finance/*', () => HttpResponse.json({ items: [], hasMore: false })),
    http.get('*/academics/students/:studentId/family', () => HttpResponse.json({ family: null, siblings: [] })),
    http.post('*/finance/*', ({ request }) => {
      posts.push(new URL(request.url).pathname)
      return HttpResponse.json({ id: 'pay-1', amount: 2000, receiptNumber: 'RCP-1' })
    }),
  )
})
afterEach(() => setOnline(true))

async function ready() {
  const hook = renderHook(() => useTakePayment('sch-1', { studentId: 'stu-1' } as never), { wrapper })
  await waitFor(() => expect(hook.result.current.lines.length).toBe(1))
  await waitFor(() => expect(hook.result.current.amount).toBe(2000))
  return hook
}

describe('the counter offline (F-5b)', () => {
  it('keeps a cash payment on this device and posts nothing', async () => {
    const { result } = await ready()
    setOnline(false)
    await waitFor(() => expect(result.current.online).toBe(false))
    expect(result.current.blocked).toBeNull()
    await act(() => result.current.submit())
    expect(posts).toEqual([])
    expect(queuePayment).toHaveBeenCalledTimes(1)
    const [payment, subject, label] = queuePayment.mock.calls[0]!
    expect(payment).toEqual({ schoolId: 'sch-1', dto: expect.objectContaining({ invoiceId: 'inv-1', amount: 2000, gateway: 'cash', paidDate: '2026-12-06' }) })
    expect((payment as { dto: object }).dto).not.toHaveProperty('idempotencyKey')
    expect(subject).toMatchObject({ schoolId: 'sch-1', studentId: 'stu-1', amount: '2000', method: 'cash' })
    expect(label).toBe('Asha Karki')
    expect(result.current.result).toEqual({ recorded: [], queued: { ids: ['save-1'], amount: 2000 } })
  })

  it('a bank transfer can not be taken offline, and says so on the button', async () => {
    const { result } = await ready()
    act(() => {
      result.current.setMethod('bank_transfer')
      result.current.setReference('TX-1')
    })
    setOnline(false)
    await waitFor(() => expect(result.current.blocked).toBe('takePayment.blocked.offline'))
    await act(() => result.current.submit())
    expect(queuePayment).not.toHaveBeenCalled()
    expect(posts).toEqual([])
  })

  it('online, the payment is posted as before and nothing is queued', async () => {
    const { result } = await ready()
    await act(() => result.current.submit())
    expect(posts).toEqual([expect.stringMatching(/\/finance\/schools\/sch-1\/payments\/manual$/)])
    expect(queuePayment).not.toHaveBeenCalled()
    expect(result.current.result?.recorded).toHaveLength(1)
  })
})
