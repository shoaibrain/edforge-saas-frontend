/** Fee reminders: the route, batches of 100, and a retry that reminds nobody twice. */
import { createElement, type ReactNode } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

vi.mock('@edforge/api-client', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))

import { apiPost } from '@edforge/api-client'
import { useSendFeeReminders } from '../index'

const post = vi.mocked(apiPost)
type Sent = { studentIds: string[]; idempotencyKey: string }
const sent = () => post.mock.calls.map((call) => call[1] as Sent)
const answer = async (_url: string, body: unknown) => ({ quietDays: 7, results: (body as Sent).studentIds.map((studentId) => ({ studentId, status: 'nothing_owed' })) })

function mount() {
  const client = new QueryClient()
  const refreshed = vi.spyOn(client, 'invalidateQueries')
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children)
  return { refreshed, ...renderHook(() => useSendFeeReminders('s1'), { wrapper }) }
}

beforeEach(() => {
  post.mockReset()
})

it('reminds one family and refreshes the notes on their account', async () => {
  post.mockImplementation(answer)
  const { result, refreshed } = mount()
  await act(async () => expect(await result.current.mutateAsync(['st1'])).toEqual({ quietDays: 7, results: [{ studentId: 'st1', status: 'nothing_owed' }] }))
  expect(post.mock.calls[0]?.[0]).toBe('/finance/schools/s1/fee-reminders')
  expect(sent()).toEqual([{ studentIds: ['st1'], idempotencyKey: expect.stringMatching(/^[\w.:-]{8,100}$/) }])
  expect(refreshed).toHaveBeenCalledWith({ queryKey: ['collection-notes', 's1'] })
})

it('sends a long selection in batches, and a retry repeats the keys already used', async () => {
  const everyone = Array.from({ length: 230 }, (_, i) => `st${i}`)
  post.mockImplementationOnce(answer).mockRejectedValueOnce(new Error('No answer')).mockImplementation(answer)
  const { result } = mount()
  await act(() => expect(result.current.mutateAsync(everyone)).rejects.toThrow('No answer'))
  await act(async () => expect((await result.current.mutateAsync(everyone)).results).toHaveLength(230))
  const [first, lost, again, retried, last] = sent()
  expect([first, lost, last].map((s) => s?.studentIds.length)).toEqual([100, 100, 30])
  expect([again, retried]).toEqual([first, lost])

  await act(() => result.current.mutateAsync(everyone))
  expect(sent()[5]?.idempotencyKey).not.toBe(first?.idempotencyKey)
})
