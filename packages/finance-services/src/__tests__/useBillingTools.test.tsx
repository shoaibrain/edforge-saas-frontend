/** Billing tools against the drafts of edforge #2358, #2361, #2362, #2365 and #2366. */
import type { BilledTwiceDecisionView } from '@aibrains/shared-types'
import { createElement, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

vi.mock('@edforge/api-client', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))

import { apiGet, apiPost, apiPut } from '@edforge/api-client'
import {
  decisionFor,
  paidBills,
  useBilledTwiceDecisions,
  useCounterMethods,
  useDecideBilledTwice,
  useDraftDuplicates,
  useOwedBySection,
  usePayBills,
  useSaveCounterMethods,
} from '../hooks/useBillingTools'
import { paymentKeys, useDashboardSummary } from '../hooks/usePayments'

const base = '/finance/schools/s1'
const get = vi.mocked(apiGet)
const post = vi.mocked(apiPost)
const put = vi.mocked(apiPut)
const refusal = (status: number, code: string) => Object.assign(new Error(code), { response: { status, data: { code, message: code } } })

function mount<T>(use: () => T) {
  const client = new QueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children)
  return { client, ...renderHook(use, { wrapper }) }
}
const keyOf = (call: number) => (post.mock.calls[call]?.[2]?.headers as Record<string, string> | undefined)?.['Idempotency-Key']

beforeEach(() => {
  get.mockReset()
  post.mockReset()
  put.mockReset()
})

it('before the server has the routes, each read says off rather than failed or none', async () => {
  get.mockRejectedValue(refusal(404, 'NOT_FOUND'))
  const { result } = mount(() => [
    useCounterMethods('s1').state,
    useDraftDuplicates('s1', { gradeLevel: '4', billingPeriod: 'February 2027' }).state,
    useBilledTwiceDecisions('s1').state,
  ])
  await waitFor(() => expect(result.current).toEqual(['off', 'off', 'off']))
})

describe('counter ways of paying', () => {
  const methods = { cash: true, cheque: false, bank_transfer: true }

  it('reads them, saves with the version it read, and reads again', async () => {
    get.mockResolvedValue({ schoolId: 's1', switchOn: true, saved: true, methods, version: 1 })
    put.mockResolvedValue({})
    const { result } = mount(() => ({ read: useCounterMethods('s1'), save: useSaveCounterMethods('s1') }))
    await waitFor(() => expect(result.current.read.data?.methods.cheque).toBe(false))
    await act(() => result.current.save.mutateAsync({ methods, version: 1 }))
    expect(put.mock.calls[0]?.slice(0, 2)).toEqual([`${base}/payment-gateways/counter-methods`, { methods, version: 1 }])
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2))
  })
})

describe('duplicates among a run of drafts', () => {
  const run = { gradeLevel: '4', billingPeriod: 'February 2027' }

  it('asks for the run, and checks again once a bill is issued', async () => {
    get.mockResolvedValue({ items: [], truncated: false })
    const { result, client } = mount(() => useDraftDuplicates('s1', run))
    await waitFor(() => expect(result.current.state).toBe('ready'))
    expect(get.mock.calls[0]?.slice(0, 2)).toEqual([`${base}/invoices/draft-duplicates`, run])
    await act(() => client.invalidateQueries({ queryKey: paymentKeys.invoices('s1') }))
    expect(get).toHaveBeenCalledTimes(2)
  })

  it('says it is off, not that there are none, while the school has it switched off', async () => {
    get.mockRejectedValue(refusal(404, 'FEATURE_DISABLED'))
    const { result } = mount(() => useDraftDuplicates('s1', run))
    await waitFor(() => expect(result.current.state).toBe('off'))
    expect(result.current.data).toBeUndefined()
  })

  it('waits for the grade and the period', () => {
    expect(mount(() => useDraftDuplicates('s1', { gradeLevel: '4', billingPeriod: '' })).result.current.state).toBe('loading')
    expect(get).not.toHaveBeenCalled()
  })
})

describe('billed twice', () => {
  const pair = { studentId: 'st1', feeStructureId: 'f1', invoiceIds: ['b', 'a'] }
  const decided = { ...pair, invoiceIds: ['a', 'b'], decision: 'keep_both', state: 'settled' } as BilledTwiceDecisionView

  it('finds the decision in any order of bills, and none once a third bill appears', () => {
    expect(decisionFor([decided], pair)).toBe(decided)
    expect(decisionFor([decided], { ...pair, invoiceIds: ['a', 'b', 'c'] })).toBeUndefined()
    expect(decisionFor([decided], { ...pair, studentId: 'st2' })).toBeUndefined()
  })

  it('reads one student and refuses without asking', async () => {
    get.mockResolvedValue({ items: [decided], truncated: false })
    const { result } = mount(() => useBilledTwiceDecisions('s1', { studentId: 'st1' }))
    await waitFor(() => expect(result.current.data?.items).toHaveLength(1))
    expect(get.mock.calls[0]?.slice(0, 2)).toEqual([`${base}/billed-twice/decisions`, { studentId: 'st1' }])
    get.mockClear()
    expect(mount(() => useBilledTwiceDecisions('s1', { canRead: false })).result.current.state).toBe('refused')
    expect(get).not.toHaveBeenCalled()
  })

  it('retries a lost answer with the same key, and a new decision with a new one', async () => {
    const body = { ...pair, decision: 'void_requested', voidInvoiceId: 'b', reason: 'Charged twice' } as const
    post.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValue({})
    const { result } = mount(() => useDecideBilledTwice('s1'))
    await act(() => result.current.mutateAsync(body).catch(() => undefined))
    await act(() => result.current.mutateAsync(body))
    await act(() => result.current.mutateAsync({ ...pair, decision: 'keep_both', reason: 'Two different terms' }))
    expect(post.mock.calls[0]?.slice(0, 2)).toEqual([`${base}/billed-twice/decisions`, body])
    expect(keyOf(0)).toBeTruthy()
    expect(keyOf(1)).toBe(keyOf(0))
    expect(keyOf(2)).not.toBe(keyOf(0))
  })
})

describe('owed by class', () => {
  const row = { gradeLevel: '3', section: 'A', invoiceCount: 12, totalInvoiced: 180, totalCollected: 120, outstanding: 60 }

  it('shares the summary request, so the classes and the total agree', async () => {
    get.mockResolvedValue({ outstanding: 60, bySection: [row], bySectionYear: { academicYearId: 'y1', academicYear: '2026-27' } })
    const { result } = mount(() => ({ owed: useOwedBySection('s1', { month: '2027-02' }), summary: useDashboardSummary('s1', { month: '2027-02' }) }))
    await waitFor(() => expect(result.current.owed.data).toEqual({ sections: [row], year: { academicYearId: 'y1', academicYear: '2026-27' } }))
    expect(result.current.summary.data?.outstanding).toBe(60)
    expect(get).toHaveBeenCalledTimes(1)
  })

  it('says the classes are not known when the server leaves them out', async () => {
    get.mockResolvedValue({ outstanding: 60 })
    const { result } = mount(() => useOwedBySection('s1'))
    await waitFor(() => expect(result.current.data).toEqual({ sections: null, year: null }))
  })
})

describe('one payment for several bills', () => {
  const request = { gateway: 'khalti', returnUrl: 'https://app.test/done', cancelUrl: 'https://app.test/back' } as const

  it('sends a total that matches its parts to the cent', async () => {
    post.mockResolvedValue({})
    const applications = [{ invoiceId: 'a', amount: 0.1 }, { invoiceId: 'b', amount: 0.2 }, { invoiceId: 'c', amount: 1.15 }]
    const { result } = mount(() => usePayBills('s1', { role: 'Parent' }))
    await act(() => result.current.mutateAsync({ ...request, applications }))
    expect(post.mock.calls[0]?.slice(0, 2)).toEqual([`${base}/payments/initiate-multi`, { ...request, applications, amount: 1.45 }])
    expect(post.mock.calls[0]?.[2]).toMatchObject({ meta: { roleContext: 'Parent' } })
    expect(keyOf(0)).toBeTruthy()
  })

  it('keeps the key only when it cannot know whether the payment started', async () => {
    const applications = [{ invoiceId: 'a', amount: 1 }, { invoiceId: 'b', amount: 2 }]
    post.mockRejectedValueOnce(refusal(504, 'TIMEOUT')).mockRejectedValueOnce(refusal(409, 'PAYMENT_APPLICATION_EXCEEDS_DUE')).mockResolvedValue({})
    const { result } = mount(() => usePayBills('s1'))
    for (let i = 0; i < 3; i++) await act(() => result.current.mutateAsync({ ...request, applications }).catch(() => undefined))
    expect(keyOf(1)).toBe(keyOf(0))
    expect(keyOf(2)).not.toBe(keyOf(1))
  })

  it('lists every bill that was paid, for one or several', () => {
    const bill = (id: string) => ({ id, invoiceNumber: id, status: 'paid', amountDue: 0, grandTotal: 1 })
    const one = { invoice: bill('a') } as Parameters<typeof paidBills>[0]
    expect(paidBills(one).map((b) => b.id)).toEqual(['a'])
    expect(paidBills({ ...one, invoices: [bill('a'), bill('b')] }).map((b) => b.id)).toEqual(['a', 'b'])
  })
})
