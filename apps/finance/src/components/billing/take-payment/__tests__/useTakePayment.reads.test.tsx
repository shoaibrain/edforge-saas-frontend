/**
 * S3-11 (W2-D1, Q9, F-5): picking a payer at the counter reads the payer's
 * account once, with what they owe, and "already paid today" comes from it;
 * the school's payment list is never read. Both counters read the payer's
 * last 3 payments with one filtered read, for the ten-minute warning. A
 * student's brothers and sisters are offered unticked from the family's open
 * invoices; ticking one brings that bill in, ticked.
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

describe('useTakePayment reads (S3-11, F-5)', () => {
  const pay = (id: string, at: string) => ({ id, amount: 1000, gateway: 'cash', status: 'completed', paidAt: at, createdAt: at, receiptNumber: `RCP-${id}`, metadata: {}, refunds: [] })

  it('a picked payer reads their account once and only their last 3 payments; one 4 minutes ago warns', async () => {
    const recent = new Date(Date.now() - 4 * 60_000).toISOString()
    server.use(http.get('*/finance/schools/:schoolId/payments', () => HttpResponse.json({ items: [pay('a', '2026-11-01'), pay('b', recent)], hasMore: true })))
    const { result } = renderHook(() => useTakePayment('sch-1', { studentId: 'stu-1' } as never), { wrapper })
    await waitFor(() => expect(result.current.paidTodayOnAccount).toBe(true))
    await waitFor(() => expect(result.current.duplicate?.payment.id).toBe('b'))
    expect(result.current.duplicate?.minutes).toBe(4)
    expect(paths.filter((p) => p.includes('/finance/schools/sch-1/student-accounts?'))).toEqual([expect.stringMatching(/\/finance\/schools\/sch-1\/student-accounts\?studentId=stu-1$/)])
    const payments = paths.filter((p) => /\/payments(\?|$)/.test(p))
    expect(payments).toHaveLength(1)
    expect(payments[0]).toMatch(/\/finance\/schools\/sch-1\/payments\?studentId=stu-1&limit=3$/)
  })

  it('a payment more than ten minutes ago does not warn', async () => {
    server.use(http.get('*/finance/schools/:schoolId/payments', () => HttpResponse.json({ items: [pay('a', new Date(Date.now() - 11 * 60_000).toISOString())], hasMore: false })))
    const { result } = renderHook(() => useTakePayment('sch-1', { studentId: 'stu-1' } as never), { wrapper })
    await waitFor(() => expect(paths.some((p) => /\/payments\?/.test(p))).toBe(true))
    await waitFor(() => expect(result.current.payerAccount?.studentId).toBe('stu-1'))
    expect(result.current.duplicate).toBeNull()
  })

  it("a family payer's last payments are the family's, in one read", async () => {
    renderHook(() => useTakePayment('sch-1', { familyId: 'fam-1' } as never), { wrapper })
    await waitFor(() => expect(paths.filter((p) => /\/payments(\?|$)/.test(p))).toHaveLength(1))
    expect(paths.filter((p) => /\/payments(\?|$)/.test(p))[0]).toMatch(/\/finance\/schools\/sch-1\/payments\?familyId=fam-1&limit=3$/)
  })

  it('says nothing was paid today when the account last paid another day', async () => {
    server.use(http.get('*/finance/schools/:schoolId/student-accounts', () => HttpResponse.json({ items: [{ ...ACCOUNT, lastPaymentDate: '2026-12-01' }], hasMore: false })))
    const { result } = renderHook(() => useTakePayment('sch-1', { studentId: 'stu-1' } as never), { wrapper })
    await waitFor(() => expect(result.current.payerAccount?.studentId).toBe('stu-1'))
    expect(result.current.paidTodayOnAccount).toBe(false)
    // Never the school's whole list: every payments read is filtered to the payer.
    expect(paths.filter((p) => /\/payments(\?|$)/.test(p)).every((p) => p.includes('studentId=stu-1'))).toBe(true)
  })

  it('reads no fee structures until someone is picked', async () => {
    const { result, rerender } = renderHook(() => useTakePayment('sch-1', {} as never), { wrapper })
    rerender()
    await new Promise((r) => setTimeout(r, 50))
    expect(paths.filter((p) => p.includes('/fee-structures'))).toEqual([])
    act(() => result.current.setTokens([{ kind: 'student', studentId: 'stu-1', name: 'Asha Karki' }]))
    await waitFor(() => expect(paths.filter((p) => p.includes('/fee-structures'))).toHaveLength(1))
  })

  it("never reads the school's families: a family payer reads that one family for its guardian", async () => {
    server.use(http.get('*/academics/schools/:schoolId/families/:familyId', () => HttpResponse.json({ id: 'fam-1', schoolId: 'sch-1', name: 'Karki family', primaryContact: { name: 'Sita Karki', phone: '9800000000' } })))
    const { result } = renderHook(() => useTakePayment('sch-1', { familyId: 'fam-1' } as never), { wrapper })
    await waitFor(() => expect(result.current.guardian?.name).toBe('Sita Karki'))
    expect(result.current.familyInfo?.name).toBe('Karki family')
    expect(paths.filter((p) => /\/families(\?|$)/.test(p))).toEqual([])
    expect(paths.filter((p) => /\/academics\/schools\/sch-1\/families\/fam-1$/.test(p))).toHaveLength(1)
  })

  it('a student payer: one account read and the payer\'s last 3 payments', async () => {
    const { result } = renderHook(() => useTakePayment('sch-1', { studentId: 'stu-1' } as never), { wrapper })
    await waitFor(() => expect(result.current.paidTodayOnAccount).toBe(true))
    expect(paths.filter((p) => p.includes('/student-accounts?'))).toHaveLength(1)
    await waitFor(() => expect(paths.filter((p) => /\/payments\?/.test(p))).toEqual([expect.stringMatching(/payments\?studentId=stu-1&limit=3$/)]))
  })

  it("offers a brother's or sister's bill unticked, and ticking it brings it in ticked", async () => {
    const invoice = (id: string, studentId: string, dueDate: string, amountDue: number) => ({ id, invoiceNumber: id.toUpperCase(), studentId, studentName: studentId, status: 'issued', amountDue, amountPaid: 0, totalAmount: amountDue, dueDate, lineItems: [] })
    server.use(
      http.get('*/academics/students/:studentId/family', () => HttpResponse.json({ family: { id: 'fam-1', name: 'Karki family', primaryContact: { name: 'Sita Karki', phone: '9800000000' } }, siblings: [{ studentId: 'stu-2', studentName: 'Aditi Karki', gradeLevel: '3' }] })),
      http.get('*/finance/schools/:schoolId/families/:familyId/open-invoices', () =>
        HttpResponse.json({ familyId: 'fam-1', familyName: 'Karki family', students: [], openInvoices: [{ invoiceId: 'inv-1', invoiceNumber: 'INV-1', studentId: 'stu-1', studentName: 'Asha Karki', status: 'issued', amountDue: 1000, dueDate: '2026-11-01', currency: 'NPR' }, { invoiceId: 'inv-2', invoiceNumber: 'INV-2', studentId: 'stu-2', studentName: 'Aditi Karki', status: 'issued', amountDue: 1200, dueDate: '2026-12-20', currency: 'NPR' }], totalDue: 2200, suggestedAllocation: [] }),
      ),
      http.get('*/finance/schools/:schoolId/invoices', ({ request }) => {
        const who = new URL(request.url).searchParams.get('studentId')
        return HttpResponse.json({ items: who === 'stu-2' ? [invoice('inv-2', 'stu-2', '2026-12-20', 1200)] : [invoice('inv-1', 'stu-1', '2026-11-01', 1000)], hasMore: false })
      }),
    )
    const { result } = renderHook(() => useTakePayment('sch-1', { studentId: 'stu-1' } as never), { wrapper })
    await waitFor(() => expect(result.current.siblingBills.map((b) => b.invoiceId)).toEqual(['inv-2']))
    await waitFor(() => expect(result.current.included.has('inv-1')).toBe(true))
    expect(result.current.guardian?.name).toBe('Sita Karki')
    expect(result.current.people.map((p) => p.studentId)).toEqual(['stu-1'])
    expect(result.current.included.has('inv-2')).toBe(false)
    expect(result.current.siblingPicks.has('inv-2')).toBe(false)
    expect(result.current.amount).toBe(1000)

    act(() => result.current.toggleSibling('inv-2'))
    await waitFor(() => expect(result.current.included.has('inv-2')).toBe(true))
    expect(result.current.included.has('inv-1')).toBe(true)
    expect(result.current.amount).toBe(2200)
    act(() => result.current.toggleSibling('inv-2'))
    await waitFor(() => expect(result.current.people.map((p) => p.studentId)).toEqual(['stu-1']))
    expect(result.current.included.has('inv-2')).toBe(false)
  })
})
