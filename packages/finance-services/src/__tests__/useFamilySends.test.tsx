/** What the office sends families about money: the routes, the batches, and a retry that sends nothing twice. */
import { createElement, type ReactNode } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

vi.mock('@edforge/api-client', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))

import { apiGet, apiPost } from '@edforge/api-client'
import { useFinanceSwitches, usePaperDelivery, useSendFeeReminders, useSendPapers, type PaperToSend, type ReminderResult } from '../index'

const post = vi.mocked(apiPost)
const get = vi.mocked(apiGet)
type Sent = { studentIds: string[]; idempotencyKey: string }
const sent = () => post.mock.calls.map((call) => call[1] as Sent)
const answer = async (_url: string, body: unknown) => ({ quietDays: 7, results: (body as Sent).studentIds.map((studentId) => ({ studentId, status: 'nothing_owed' })) })

function mount<T>(use: () => T) {
  const client = new QueryClient()
  const refreshed = vi.spyOn(client, 'invalidateQueries')
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children)
  return { refreshed, ...renderHook(use, { wrapper }) }
}

beforeEach(() => {
  post.mockReset()
  get.mockReset()
})

it('reminds one family and refreshes the notes on their account', async () => {
  post.mockImplementation(answer)
  const { result, refreshed } = mount(() => useSendFeeReminders('s1'))
  await act(async () => expect(await result.current.mutateAsync(['st1'])).toEqual({ quietDays: 7, results: [{ studentId: 'st1', status: 'nothing_owed' }] }))
  expect(post.mock.calls[0]?.[0]).toBe('/finance/schools/s1/fee-reminders')
  expect(sent()).toEqual([{ studentIds: ['st1'], idempotencyKey: expect.stringMatching(/^[\w.:-]{8,100}$/) }])
  expect(refreshed).toHaveBeenCalledWith({ queryKey: ['collection-notes', 's1'] })
})

it('keeps a reminder still waiting on the WhatsApp list apart from a sent one', async () => {
  const note = { noteId: 'n1', sentAt: '2026-12-01T00:00:00.000Z', sentBy: 'u1', totalPaisa: 100, bills: [] }
  const results: ReminderResult[] = [
    { studentId: 'st1', status: 'sent', ...note },
    { studentId: 'st2', status: 'waiting', ...note },
    { studentId: 'st3', status: 'not_delivered', reason: 'no_consent' },
  ]
  post.mockResolvedValue({ quietDays: 7, results })
  const { result } = mount(() => useSendFeeReminders('s1'))
  await act(async () => {
    const answered = (await result.current.mutateAsync(['st1', 'st2', 'st3'])).results
    expect(answered.flatMap((r) => (r.status === 'sent' ? [r.studentId] : []))).toEqual(['st1'])
    expect(answered.flatMap((r) => (r.status === 'waiting' ? [[r.studentId, r.noteId]] : []))).toEqual([['st2', 'n1']])
  })
})

it('sends a long selection in batches, and a retry repeats the keys already used', async () => {
  const everyone = Array.from({ length: 230 }, (_, i) => `st${i}`)
  post.mockImplementationOnce(answer).mockRejectedValueOnce(new Error('No answer')).mockImplementation(answer)
  const { result } = mount(() => useSendFeeReminders('s1'))
  await act(() => expect(result.current.mutateAsync(everyone)).rejects.toThrow('No answer'))
  await act(async () => expect((await result.current.mutateAsync(everyone)).results).toHaveLength(230))
  const [first, lost, again, retried, last] = sent()
  expect([first, lost, last].map((s) => s?.studentIds.length)).toEqual([100, 100, 30])
  expect([again, retried]).toEqual([first, lost])

  await act(() => result.current.mutateAsync(everyone))
  expect(sent()[5]?.idempotencyKey).not.toBe(first?.idempotencyKey)
})

it('sends papers in batches of 50, and asks again whether they arrived', async () => {
  const papers: PaperToSend[] = Array.from({ length: 60 }, (_, i) => ({ kind: 'receipt', id: `p${i}` }))
  post.mockImplementation(async (_url, body) => ({ results: (body as { items: PaperToSend[] }).items.map((item) => ({ ...item, status: 'not_found' })) }))
  const { result, refreshed } = mount(() => useSendPapers('s1'))
  await act(async () => expect(await result.current.mutateAsync(papers)).toHaveLength(60))
  expect(post.mock.calls.map(([url, body]) => [url, (body as { items: PaperToSend[] }).items.length])).toEqual([
    ['/finance/schools/s1/billing-messages', 50],
    ['/finance/schools/s1/billing-messages', 10],
  ])
  expect(refreshed).toHaveBeenCalledWith({ queryKey: ['family-sends', 's1'] })
})

it('reads whether many receipts arrived, 50 to a request, in the order asked', async () => {
  const ids = Array.from({ length: 60 }, (_, i) => `p${i}`)
  get.mockImplementation(async (_url, params) => ({ items: (params as { ids: string }).ids.split(',').map((id) => ({ kind: 'receipt', id, state: 'not_sent', deliveryKnown: true, messages: [] })) }))
  const { result } = mount(() => usePaperDelivery('s1', 'receipt', ids))
  await waitFor(() => expect(result.current.state).toBe('ready'))
  expect(result.current.data?.map((row) => row.id)).toEqual(ids)
  expect(get.mock.calls.map(([, params]) => params)).toEqual([
    { kind: 'receipt', ids: ids.slice(0, 50).join(',') },
    { kind: 'receipt', ids: ids.slice(50).join(',') },
  ])
})

it('reads an answer without a list as nothing known, so the receipt still opens', async () => {
  get.mockResolvedValue({})
  const { result } = mount(() => usePaperDelivery('s1', 'receipt', ['p1']))
  await waitFor(() => expect(result.current.state).toBe('ready'))
  expect(result.current.data).toEqual([])
})

it('asks nothing when there is no paper to ask about', () => {
  expect(mount(() => usePaperDelivery('s1', 'invoice', [])).result.current.state).toBe('loading')
  expect(get).not.toHaveBeenCalled()
})

it('reads which of these the school uses', async () => {
  get.mockResolvedValue({ switches: { finRemindSend: true, finDeliveryStatus: false } })
  const { result } = mount(() => useFinanceSwitches('s1'))
  await waitFor(() => expect(result.current.data).toEqual({ finRemindSend: true, finDeliveryStatus: false }))
  expect(get.mock.calls[0]?.slice(0, 2)).toEqual(['/finance/flags/my', { schoolId: 's1' }])
})

it('both reads are off while the server has no such route, and a family is refused the switches', async () => {
  const says = (status: number) => Object.assign(new Error('No'), { response: { status, data: {} } })
  get.mockRejectedValue(says(404))
  const { result } = mount(() => [useFinanceSwitches('s1'), usePaperDelivery('s1', 'invoice', ['i1'])])
  await waitFor(() => expect(result.current.map((read) => read.state)).toEqual(['off', 'off']))
  get.mockRejectedValue(says(403))
  const family = mount(() => useFinanceSwitches('s1'))
  await waitFor(() => expect(family.result.current.state).toBe('refused'))
})
