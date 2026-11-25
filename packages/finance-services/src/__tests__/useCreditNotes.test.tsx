/**
 * Credit notes (#630): an apply keeps its idempotency key across retries of
 * the same request until the server answers; one student's notes come from
 * the school's pages, filtered in the browser; the school's notes are read
 * again after a create.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ReactNode } from 'react'
import { renderHook, act, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const apiGet = vi.fn()
const apiPost = vi.fn()
vi.mock('@edforge/api-client', () => ({
  apiGet: (...args: unknown[]) => apiGet(...args),
  apiPost: (...args: unknown[]) => apiPost(...args),
  apiDelete: vi.fn(),
  apiPatch: vi.fn(),
  apiPut: vi.fn(),
}))

import { useApplyCreditNote, useCreateCreditNote, useSchoolCreditNotes, useStudentCreditNotes } from '../hooks/useCreditNotes'

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>{children}</QueryClientProvider>
)
const keyOf = (call: unknown[]) => (call[1] as { idempotencyKey: string }).idempotencyKey
const request = { creditNoteId: 'cn-1', invoiceId: 'inv-1', amount: 1500 }

beforeEach(() => {
  apiGet.mockReset()
  apiPost.mockReset()
})

describe('useApplyCreditNote', () => {
  it('a lost answer is retried with the same key; an answered request gets a new one', async () => {
    const { result } = renderHook(() => useApplyCreditNote('s-1'), { wrapper })
    apiPost.mockRejectedValueOnce({ response: { status: 504 } })
    await act(async () => { await result.current.mutateAsync(request).catch(() => undefined) })
    apiPost.mockResolvedValueOnce({ id: 'cn-1' })
    await act(async () => { await result.current.mutateAsync(request) })
    apiPost.mockResolvedValueOnce({ id: 'cn-1' })
    await act(async () => { await result.current.mutateAsync(request) })

    const [lost, retry, next] = apiPost.mock.calls
    expect(lost![0]).toBe('/finance/schools/s-1/credit-notes/cn-1/apply')
    expect(keyOf(lost!)).toMatch(/^[0-9a-f-]{36}$/)
    expect(keyOf(retry!)).toBe(keyOf(lost!))
    expect(keyOf(next!)).not.toBe(keyOf(retry!))
  })

  it('a refusal settles the key, and a changed amount gets its own', async () => {
    const { result } = renderHook(() => useApplyCreditNote('s-1'), { wrapper })
    apiPost.mockRejectedValueOnce({ response: { status: 409, data: { statusCode: 409, code: 'CONCURRENT_UPDATE', message: 'rolled back' } } })
    await act(async () => { await result.current.mutateAsync(request).catch(() => undefined) })
    apiPost.mockRejectedValueOnce({ response: { status: 502 } })
    await act(async () => { await result.current.mutateAsync(request).catch(() => undefined) })
    apiPost.mockRejectedValueOnce({ response: { status: 502 } })
    await act(async () => { await result.current.mutateAsync({ ...request, amount: 1000 }).catch(() => undefined) })

    const [refused, again, changed] = apiPost.mock.calls
    expect(keyOf(again!)).not.toBe(keyOf(refused!))
    expect(keyOf(changed!)).not.toBe(keyOf(again!))
  })
})

describe('useStudentCreditNotes', () => {
  it('reads the school list page by page and keeps the student’s notes', async () => {
    apiGet
      .mockResolvedValueOnce({ items: [{ id: 'a', studentId: 'st-1' }, { id: 'b', studentId: 'st-2' }], lastEvaluatedKey: 'p2', hasMore: true })
      .mockResolvedValueOnce({ items: [{ id: 'c', studentId: 'st-1' }], hasMore: false })
    const { result } = renderHook(() => useStudentCreditNotes('s-1', 'st-1'), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual({ items: [{ id: 'a', studentId: 'st-1' }, { id: 'c', studentId: 'st-1' }], complete: true })
    expect(apiGet).toHaveBeenNthCalledWith(1, '/finance/schools/s-1/credit-notes', { limit: 100 })
    expect(apiGet).toHaveBeenNthCalledWith(2, '/finance/schools/s-1/credit-notes', { limit: 100, cursor: 'p2' })
  })

  it('says the read is not complete when the server reports more without a cursor', async () => {
    apiGet.mockResolvedValueOnce({ items: [{ id: 'a', studentId: 'st-1' }], hasMore: true })
    const { result } = renderHook(() => useStudentCreditNotes('s-1', 'st-1'), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.complete).toBe(false)
  })
})

describe('useSchoolCreditNotes', () => {
  it('reads every page, and again after a create', async () => {
    apiGet.mockResolvedValueOnce({ items: [{ id: 'a' }], hasMore: false }).mockResolvedValueOnce({ items: [{ id: 'a' }, { id: 'b' }], hasMore: false })
    apiPost.mockResolvedValueOnce({ id: 'b' })
    const { result } = renderHook(() => ({ school: useSchoolCreditNotes('s-1'), create: useCreateCreditNote('s-1') }), { wrapper })
    await waitFor(() => expect(result.current.school.data?.items).toHaveLength(1))
    await act(async () => { await result.current.create.mutateAsync({ studentId: 'st-1' } as never) })
    await waitFor(() => expect(result.current.school.data?.items).toHaveLength(2))
    expect(apiGet).toHaveBeenCalledTimes(2)
    expect(apiGet).toHaveBeenLastCalledWith('/finance/schools/s-1/credit-notes', { limit: 100 })
  })
})
