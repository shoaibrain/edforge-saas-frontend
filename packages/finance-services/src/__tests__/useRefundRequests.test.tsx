/** Refund requests: the exact routes and bodies, and that a decision refreshes what it changes. */
import { createElement, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

vi.mock('@edforge/api-client', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))

import { apiGet, apiPost } from '@edforge/api-client'
import { useApproveRefund, useAskForRefund, useDeclineRefund, useFinishRefund, useRefundRequest, useRefundRequests, useStartRefund, useWithdrawRefund } from '../hooks/useRefundRequests'

const base = '/finance/schools/s1/refunds'
const get = vi.mocked(apiGet)
const post = vi.mocked(apiPost)

function mount<T>(use: () => T) {
  const client = new QueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children)
  return { client, ...renderHook(use, { wrapper }) }
}

beforeEach(() => {
  get.mockReset()
  post.mockReset().mockResolvedValue({ id: 'r1' })
})

describe('refund requests', () => {
  it('reads the ones that wait, a page at a time', async () => {
    get.mockResolvedValueOnce({ items: [{ id: 'r1' }], hasMore: true, lastEvaluatedKey: 'k2' }).mockResolvedValueOnce({ items: [{ id: 'r2' }], hasMore: false })
    const { result } = mount(() => useRefundRequests('s1', { status: 'pending_approval' }))
    await waitFor(() => expect(result.current.hasMore).toBe(true))
    act(() => result.current.loadMore())
    await waitFor(() => expect(result.current.rows.map((r) => r.id)).toEqual(['r1', 'r2']))
    expect(get.mock.calls.map(([url, params]) => [url, params])).toEqual([
      [base, { status: 'pending_approval' }],
      [base, { status: 'pending_approval', cursor: 'k2' }],
    ])
  })

  it('reads one, and nothing without the right to', async () => {
    get.mockResolvedValue({ id: 'r1' })
    const { result } = mount(() => useRefundRequest('s1', 'r1'))
    await waitFor(() => expect(result.current.data).toEqual({ id: 'r1' }))
    expect(get.mock.calls[0]?.[0]).toBe(`${base}/r1`)
    get.mockClear()
    expect(mount(() => useRefundRequests('s1', { canRead: false })).result.current.state).toBe('refused')
    expect(get).not.toHaveBeenCalled()
  })

  it('asks with the payment, the bill, the amount and the reason', async () => {
    const { result } = mount(() => useAskForRefund('s1'))
    const body = { paymentId: 'p1', invoiceId: 'i1', amount: 380, reason: 'Paid twice' }
    await act(() => result.current.mutateAsync(body))
    expect(post.mock.calls[0]?.slice(0, 2)).toEqual([base, { ...body, idempotencyKey: expect.any(String) }])
  })

  it('asks across several bills, and sends a lost ask again with the same key', async () => {
    const ask = { paymentId: 'p1', bills: [{ invoiceId: 'i1', amount: 380 }, { invoiceId: 'i2', amount: 120 }], returnMethod: 'bank_transfer', reason: 'Paid twice' } as const
    const body = { ...ask, bills: [...ask.bills] }
    post.mockRejectedValueOnce(new Error('Network Error'))
    const { result } = mount(() => useAskForRefund('s1'))
    await act(() => result.current.mutateAsync(body).catch(() => undefined))
    await act(() => result.current.mutateAsync(body))
    await act(() => result.current.mutateAsync({ ...body, returnMethod: 'cash' }))
    const sent = post.mock.calls.map(([, given]) => given as { idempotencyKey: string })
    expect(sent[0]).toEqual({ ...body, idempotencyKey: expect.any(String) })
    expect(sent[1]).toEqual(sent[0])
    expect(sent[2]?.idempotencyKey).not.toBe(sent[0]?.idempotencyKey)
  })

  it.each([
    ['approve', useApproveRefund, {}],
    ['reject', useDeclineRefund, { reason: 'Already returned' }],
    ['withdraw', useWithdrawRefund, {}],
    ['process', useStartRefund, {}],
    ['complete', useFinishRefund, {}],
  ] as const)('%s', async (step, use, body) => {
    const { result, client } = mount(() => use('s1'))
    client.setQueryData(['approvals-inbox', 's1'], {})
    client.setQueryData(['payments', 'x'], {})
    await act(() => result.current.mutateAsync({ refundId: 'r1', ...body } as never))
    expect(post.mock.calls[0]?.slice(0, 2)).toEqual([`${base}/r1/${step}`, body])
    expect(client.getQueryState(['approvals-inbox', 's1'])?.isInvalidated).toBe(true)
    expect(client.getQueryState(['payments', 'x'])?.isInvalidated).toBe(true)
  })
})
