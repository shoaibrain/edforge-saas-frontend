/** Fast typing on a slow connection in the family picker, the phone student list and the marks roster. */
import { createElement, type ReactNode } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const listFamilies = vi.fn()
const getStudents = vi.fn()
const getEnrollments = vi.fn()
vi.mock('../../services/academics.service', async (original) => ({
  ...(await original<object>()),
  listFamilies: (...a: unknown[]) => listFamilies(...a),
  getStudents: (...a: unknown[]) => getStudents(...a),
  getEnrollments: (...a: unknown[]) => getEnrollments(...a),
}))
vi.mock('@edforge/abac', async (original) => {
  const { createContext } = await import('react')
  return { ...(await original<object>()), ABACContext: createContext({ user: { globalRole: 'TenantAdmin' }, isFullAccess: true }) }
})

import { useFamilies } from '../useFamily'
import { useStudents } from '../useStudents'
import { useExamRosterPage } from '../useExamRosterPage'

const wait = async (ms: number) => {
  for (let t = 0; t < ms; t += 20) await act(() => vi.advanceTimersByTimeAsync(20))
}
/** An answer over a slow connection. */
const later = <T,>(value: T, ms = 1500) => new Promise<T>((resolve) => setTimeout(() => resolve(value), ms))
const wrapper = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children)
}

beforeEach(() => {
  vi.useFakeTimers()
  listFamilies.mockReset().mockImplementation((_s, p: { namePrefix?: string }) => later({ items: [{ id: p.namePrefix }], hasMore: false }))
  getStudents.mockReset().mockImplementation((p: { searchTerm?: string }) => later({ items: [{ studentId: p.searchTerm ?? 'all' }], hasMore: true, lastEvaluatedKey: 'k' }))
  getEnrollments.mockReset().mockImplementation((_s, _y, p: { search?: string }) => later({ items: [{ enrollmentId: p.search ?? 'all', status: 'active' }], hasMore: true, lastEvaluatedKey: 'k' }))
})
afterEach(() => vi.useRealTimers())

it('family picker: one request for a word typed letter by letter', async () => {
  const hook = renderHook(({ q }) => useFamilies('s1', { namePrefix: q, limit: 20 }, { enabled: q.length >= 2 }), { wrapper: wrapper(), initialProps: { q: '' } })
  for (let i = 1; i <= 5; i++) {
    hook.rerender({ q: 'gurun'.slice(0, i) })
    await wait(80)
  }
  expect(hook.result.current.isFetching).toBe(true)
  await wait(2000)
  expect(listFamilies.mock.calls.map((c) => c[1].namePrefix)).toEqual(['gurun'])
  // The next words: the last answer stays until theirs arrives.
  hook.rerender({ q: 'gurung' })
  await wait(400)
  expect(hook.result.current.data?.items).toEqual([{ id: 'gurun' }])
  await wait(2000)
  expect(hook.result.current.data?.items).toEqual([{ id: 'gurung' }])
})

it('phone student list: rows stay while the next words load, and a late answer never wins', async () => {
  getStudents.mockImplementation((p: { searchTerm?: string }) => later({ items: [{ studentId: p.searchTerm ?? 'all' }], hasMore: false }, p.searchTerm === 'si' ? 5000 : 500))
  const hook = renderHook(({ q }) => useStudents({ schoolId: 's1', filters: q ? { searchTerm: q } : {} }), { wrapper: wrapper(), initialProps: { q: '' } })
  const rows = () => hook.result.current.data?.pages[0]?.items.map((s) => s.studentId)
  await wait(600)
  hook.rerender({ q: 'si' })
  await wait(100)
  expect(rows()).toEqual(['all'])
  expect(hook.result.current.isLoading).toBe(false)
  hook.rerender({ q: 'sita' })
  await wait(6000)
  expect(rows()).toEqual(['sita'])
})

it("marks roster: rows stay while a search loads, without the old search's next page; a new page reads as loading", async () => {
  const hook = renderHook((p: { search: string; cursor?: string }) => useExamRosterPage({ schoolId: 's1', yearId: 'y1', grade: '6', enabled: true, ...p }), {
    wrapper: wrapper(),
    initialProps: { search: '' } as { search: string; cursor?: string },
  })
  await wait(1600)
  hook.rerender({ search: 'sita' })
  await wait(100)
  expect(hook.result.current.data?.items[0]?.enrollmentId).toBe('all')
  expect(hook.result.current.data?.next).toBeUndefined()
  expect(hook.result.current.isLoading).toBe(false)
  await wait(1600)
  expect(hook.result.current.data?.next).toBe('k')
  hook.rerender({ search: 'sita', cursor: 'k' })
  await wait(100)
  expect(hook.result.current.isLoading).toBe(true)
})
