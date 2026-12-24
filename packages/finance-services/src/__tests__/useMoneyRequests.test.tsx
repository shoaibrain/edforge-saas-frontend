/** Money that waits for the principal, against the draft of edforge #2357. */
import { createElement, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

vi.mock('@edforge/api-client', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))

import { apiGet, apiPost } from '@edforge/api-client'
import {
  useAgreeToPlan,
  useApproveMoneyRequest,
  useAskForMoneyChange,
  useDeclineMoneyRequest,
  useMoneyApprovals,
  useMoneyRequest,
  useMoneyRequests,
  usePaymentPlans,
  usePlansToAgree,
  useWithdrawMoneyRequest,
  type MoneyAsk,
} from '../hooks/useMoneyRequests'

const base = '/finance/schools/s1'
const get = vi.mocked(apiGet)
const post = vi.mocked(apiPost)
const refusal = (status: number, code: string) => Object.assign(new Error(code), { response: { status, data: { code, message: code } } })

function mount<T>(use: () => T) {
  const client = new QueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children)
  return { client, ...renderHook(use, { wrapper }) }
}
const keyOf = (call: number) => (post.mock.calls[call]?.[1] as { idempotencyKey?: string }).idempotencyKey

beforeEach(() => {
  get.mockReset()
  post.mockReset()
})

describe('reading', () => {
  it.each([
    ['requests', () => useMoneyRequests('s1', { status: 'pending', kind: 'invoice_void' }), `${base}/money-requests`, { status: 'pending', kind: 'invoice_void' }],
    ['one request', () => useMoneyRequest('s1', 'r1'), `${base}/money-requests/r1`, undefined],
    ['approvals', () => useMoneyApprovals('s1'), `${base}/approvals`, undefined],
    ["a student's plans", () => usePaymentPlans('s1', 'st1'), `${base}/instalment-plans`, { studentId: 'st1' }],
    ['plans a family is asked to agree', () => usePlansToAgree('s1', 'st1', { role: 'Parent' }), `${base}/instalment-plans/waiting`, { studentId: 'st1' }],
  ])('%s', async (_name, use, url, params) => {
    get.mockResolvedValue({ items: [], hasMore: false })
    const { result } = mount<{ state: string }>(use)
    await waitFor(() => expect(result.current.state).toBe('ready'))
    expect(get.mock.calls.map((call) => call.slice(0, 2))).toEqual([[url, params]])
  })

  it.each([['the school has it switched off', 'FEATURE_DISABLED'], ['the server does not have it yet', 'NOT_FOUND']])('says it is off, not that nothing waits, while %s', async (_why, code) => {
    get.mockRejectedValue(refusal(404, code))
    const { result } = mount(() => [useMoneyRequests('s1'), useMoneyRequest('s1', 'r1'), usePlansToAgree('s1', 'st1')])
    await waitFor(() => expect(result.current.map((read) => read.state)).toEqual(['off', 'off', 'off']))
  })
})

describe('asking', () => {
  const ask: MoneyAsk = { kind: 'payment_void', paymentId: 'p1', reason: 'Counted twice' }

  it('sends a lost ask again with the same key, and a different one with a new key', async () => {
    post.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValue({ id: 'r1', status: 'pending' })
    const { result } = mount(() => useAskForMoneyChange('s1'))
    await act(() => result.current.mutateAsync(ask).catch(() => undefined))
    await act(() => result.current.mutateAsync(ask))
    await act(() => result.current.mutateAsync({ ...ask, paymentId: 'p2' }))
    expect(post.mock.calls[0]?.slice(0, 2)).toEqual([`${base}/money-requests`, { ...ask, idempotencyKey: keyOf(0) }])
    expect(keyOf(0)).toBeTruthy()
    expect(keyOf(1)).toBe(keyOf(0))
    expect(keyOf(2)).not.toBe(keyOf(0))
  })
})

it.each<MoneyAsk>([
  { kind: 'cheque_bounce', paymentId: 'p1', reason: 'Not enough money in the account' },
  { kind: 'discount_rule_change', discountRuleId: 'd1', discountRuleChange: { isActive: true }, reason: 'Back for this term' },
])('asks for a $kind with only its own fields', async (ask) => {
  post.mockResolvedValue({ id: 'r1', status: 'pending' })
  const { result } = mount(() => useAskForMoneyChange('s1'))
  await act(() => result.current.mutateAsync(ask))
  expect(post.mock.calls[0]?.slice(0, 2)).toEqual([`${base}/money-requests`, { ...ask, idempotencyKey: keyOf(0) }])
})

describe('deciding', () => {
  it.each([
    ['approve', useApproveMoneyRequest, { notes: 'Agreed' }],
    ['decline', useDeclineMoneyRequest, { reason: 'Not this term' }],
    ['withdraw', useWithdrawMoneyRequest, {}],
  ] as const)('%s, then reads again everything it may have changed', async (step, use, body) => {
    post.mockResolvedValue({ id: 'r1' })
    const { result, client } = mount(() => use('s1'))
    const reads = [['money-requests', 's1', 'record', 'r1'], ['finance-approvals', 's1'], ['approvals-inbox', 's1'], ['payment-plans', 's1', 'st1'], ['credit-notes', 'x'], ['payments', 'x'], ['discount-rules', 'x']]
    for (const key of reads) client.setQueryData(key, {})
    await act(() => result.current.mutateAsync({ requestId: 'r1', ...body } as never))
    expect(post.mock.calls[0]?.slice(0, 2)).toEqual([`${base}/money-requests/r1/${step}`, body])
    expect(reads.filter((key) => !client.getQueryState(key)?.isInvalidated)).toEqual([])
  })

  it('the plans an office role read are never reused for the family', async () => {
    get.mockResolvedValue({ items: [] })
    const { result } = mount(() => [usePlansToAgree('s1', 'st1', { role: 'Staff' }), usePlansToAgree('s1', 'st1', { role: 'Parent' })])
    await waitFor(() => expect(result.current.map((r) => r.state)).toEqual(['ready', 'ready']))
    expect(get.mock.calls.map((c) => c[2]?.meta?.roleContext)).toEqual(['Staff', 'Parent'])
  })

  it('a parent agrees to a plan as a parent', async () => {
    post.mockResolvedValue({ id: 'plan1', state: 'active' })
    const { result } = mount(() => useAgreeToPlan('s1', { role: 'Parent' }))
    await act(() => result.current.mutateAsync({ planId: 'plan1' }))
    expect(post.mock.calls[0]?.slice(0, 2)).toEqual([`${base}/instalment-plans/plan1/agree`, {}])
    expect(post.mock.calls[0]?.[2]).toMatchObject({ meta: { roleContext: 'Parent' } })
  })
})
