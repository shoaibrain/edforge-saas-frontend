/** The states every kind's read can be in, and the pages of a list. */
import { createElement, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

vi.mock('../index', () => ({ apiGet: vi.fn() }))

import { apiGet } from '../index'
import { featureSwitchesKey } from '../features'
import { useKindPages, useKindRead, useKindWrite, type ListPage } from '../hooks/kinds/read'

const refusal = (status: number, code = 'X') => Object.assign(new Error(code), { response: { status, data: { code, message: code } } })
const fetch = vi.fn()

function mount<T>(use: () => T, switches: Record<string, boolean> | null = { acadLibrary: true }) {
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })
  if (switches) client.setQueryData(featureSwitchesKey(), switches)
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children)
  return { client, ...renderHook(use, { wrapper }) }
}
const useOne = () => useKindRead<string>({ queryKey: ['one'], fetch, ready: true, feature: 'acadLibrary' })

beforeEach(() => {
  fetch.mockReset()
  vi.mocked(apiGet).mockReset()
})

describe('a switch the server could not read', () => {
  const useTalk = () => useKindRead<string>({ queryKey: ['talk'], fetch, ready: true, feature: 'acadConversations' })

  it.each([
    ['none of the academics switches are named', { acadSsoPortal: false }, 'failed'],
    ['the answer has no switches at all', {}, 'off'],
    ['others are named and this one is not', { acadLibrary: true }, 'off'],
    ['it is named off', { acadConversations: false }, 'off'],
  ] as const)('when %s, it reads right', async (_when, switches, state) => {
    const { result } = mount(useTalk, switches as Record<string, boolean>)
    await waitFor(() => expect(result.current.state).toBe(state))
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('one read', () => {
  it.each([
    [404, 'LIBRARY_DISABLED', 'off'],
    [409, 'LIBRARY_DISABLED', 'off'],
    [403, 'FORBIDDEN', 'refused'],
    [404, 'NOT_FOUND', 'missing'],
    [500, 'INTERNAL', 'failed'],
  ])('%s %s reads as %s', async (status, code, state) => {
    fetch.mockRejectedValue(refusal(status, code))
    const { result } = mount(useOne)
    await waitFor(() => expect(result.current.state).toBe(state))
    expect(result.current.data).toBeUndefined()
  })

  it('a route the server gets in its next release reads as off until then, and as failed when it fails', async () => {
    const useNext = () => ({
      one: useKindRead<string>({ queryKey: ['next'], fetch, ready: true, awaitsRelease: true }),
      pages: useKindPages<string>({ queryKey: ['next', 'pages'], fetch, ready: true, awaitsRelease: true }),
    })
    fetch.mockRejectedValue(refusal(404, 'NOT_FOUND'))
    const early = mount(useNext).result
    await waitFor(() => expect([early.current.one.state, early.current.pages.state]).toEqual(['off', 'off']))
    fetch.mockRejectedValue(refusal(500))
    const down = mount(useNext).result
    await waitFor(() => expect([down.current.one.state, down.current.pages.state]).toEqual(['failed', 'failed']))
  })

  it('keeps what it has when a refresh is lost, and says it is stale', async () => {
    fetch.mockResolvedValueOnce('Owls')
    const { result } = mount(useOne)
    await waitFor(() => expect(result.current).toMatchObject({ state: 'ready', data: 'Owls', stale: false }))
    fetch.mockRejectedValue(refusal(500))
    act(() => result.current.refetch())
    await waitFor(() => expect(result.current).toMatchObject({ state: 'ready', data: 'Owls', stale: true }))
  })

  it('drops what it has once the person is refused', async () => {
    fetch.mockResolvedValueOnce('Owls')
    const { result } = mount(useOne)
    await waitFor(() => expect(result.current.state).toBe('ready'))
    fetch.mockRejectedValue(refusal(403))
    act(() => result.current.refetch())
    await waitFor(() => expect(result.current).toMatchObject({ state: 'refused', data: undefined }))
  })

  it("says failed when the school's switches did not come, and asks for them again", async () => {
    vi.mocked(apiGet).mockRejectedValue(refusal(500))
    const { result } = mount(useOne, null)
    await waitFor(() => expect(result.current.state).toBe('failed'), { timeout: 5000 })
    expect(fetch).not.toHaveBeenCalled()
    const asked = vi.mocked(apiGet).mock.calls.length
    act(() => result.current.refetch())
    await waitFor(() => expect(vi.mocked(apiGet).mock.calls.length).toBeGreaterThan(asked))
  })
})

describe('a list in pages', () => {
  const useRows = () => useKindPages<string>({ queryKey: ['rows'], fetch, ready: true })
  const page = (items: string[], next?: string): ListPage<string> => ({ items, hasMore: !!next, lastEvaluatedKey: next, total: 3 })

  it('adds the next page and keeps the total the server gave', async () => {
    fetch.mockResolvedValueOnce(page(['Ada', 'Ben'], 'k2')).mockResolvedValueOnce(page(['Cy']))
    const { result } = mount(useRows)
    await waitFor(() => expect(result.current).toMatchObject({ state: 'ready', rows: ['Ada', 'Ben'], total: 3, hasMore: true }))
    act(() => result.current.loadMore())
    await waitFor(() => expect(result.current).toMatchObject({ rows: ['Ada', 'Ben', 'Cy'], hasMore: false }))
    expect(fetch.mock.calls).toEqual([[undefined], ['k2']])
  })

  it('has no total when the server gives none', async () => {
    fetch.mockResolvedValueOnce({ items: ['Ada'], hasMore: false })
    const { result } = mount(useRows)
    await waitFor(() => expect(result.current.state).toBe('ready'))
    expect(result.current.total).toBeUndefined()
  })

  it('keeps the rows it has when the next page is lost', async () => {
    fetch.mockResolvedValueOnce(page(['Ada', 'Ben'], 'k2')).mockRejectedValue(refusal(500))
    const { result } = mount(useRows)
    await waitFor(() => expect(result.current.hasMore).toBe(true))
    act(() => result.current.loadMore())
    await waitFor(() => expect(result.current).toMatchObject({ state: 'ready', rows: ['Ada', 'Ben'], moreFailed: true, stale: false }))
  })
})

it('a write refreshes what it touches, also when it is refused', async () => {
  fetch.mockResolvedValue('Owls')
  const { result } = mount(() => ({ one: useOne(), save: useKindWrite(async (ok: boolean) => (ok ? 'saved' : Promise.reject(refusal(409))), [['one']]) }))
  await waitFor(() => expect(result.current.one.state).toBe('ready'))
  await act(() => result.current.save.mutateAsync(true))
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
  await act(() => result.current.save.mutateAsync(false).catch(() => undefined))
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3))
})
