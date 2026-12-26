/** Fast typing on a slow connection: one request per pause, rows stay, a late answer never wins. */
import { createElement, type ReactNode } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

vi.mock('../index', () => ({ apiGet: vi.fn() }))

import { apiGet } from '../index'
import { useStudentList } from '../hooks'

const get = vi.mocked(apiGet)
const asked = () => get.mock.calls.map(([, params]) => (params as { search?: string }).search ?? '')
/** In steps, so React renders between timers as it would on screen. */
const wait = async (ms: number) => {
  for (let t = 0; t < ms; t += 20) await act(() => vi.advanceTimersByTimeAsync(20))
  if (ms === 0) await act(() => vi.advanceTimersByTimeAsync(0))
}

/** Each term answers with one row named after it, after `delay(term)`. */
function server(delay: (term: string) => number) {
  get.mockImplementation((_url, params) => {
    const term = (params as { search?: string }).search ?? ''
    return new Promise((resolve) => setTimeout(() => resolve({ items: [{ studentId: term || 'all' }], hasMore: false }), delay(term)))
  })
}

function box(start = '') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children)
  const hook = renderHook(({ search }) => useStudentList('s1', { search }), { wrapper, initialProps: { search: start } })
  const type = async (word: string, from = '') => {
    for (let i = 1; i <= word.length; i++) {
      hook.rerender({ search: from + word.slice(0, i) })
      await wait(80)
    }
  }
  const rows = () => hook.result.current.rows.map((r) => r.studentId)
  return { ...hook, type, rows, set: (search: string) => hook.rerender({ search }) }
}

beforeEach(() => {
  vi.useFakeTimers()
  get.mockReset()
})
afterEach(() => vi.useRealTimers())

it('asks once for a word typed quickly, not once a letter', async () => {
  server(() => 1500)
  const list = box()
  await wait(1600)
  await list.type('sita')
  await wait(2000)
  expect(asked()).toEqual(['', 'sita'])
  expect(list.rows()).toEqual(['sita'])
})

it('keeps the rows on screen while the next words load', async () => {
  server(() => 1500)
  const list = box()
  await wait(1600)
  const seen: string[][] = []
  list.set('sit')
  for (let t = 0; t < 2000; t += 100) {
    await wait(100)
    seen.push(list.rows())
    expect(list.result.current.state).toBe('ready')
  }
  expect(seen[0]).toEqual(['all'])
  expect(seen.at(-1)).toEqual(['sit'])
})

it('ignores an older answer that arrives late', async () => {
  server((term) => (term === 'sit' ? 5000 : 200))
  const list = box()
  await wait(300)
  list.set('sit')
  await wait(500)
  list.set('sita')
  await wait(6000)
  expect(list.rows()).toEqual(['sita'])
})

it('sends a pasted name and a cleared box at once, and Nepali like any other words', async () => {
  server(() => 100)
  const list = box()
  await wait(500)
  list.set('सीता')
  await wait(0)
  expect(asked().at(-1)).toBe('सीता')
  await wait(500)
  list.set('')
  await wait(100)
  expect(list.rows()).toEqual(['all'])
})

it('asks nothing until the first words settle, and opens a linked search at once', async () => {
  server(() => 100)
  const list = box('ram')
  await wait(0)
  expect(asked()).toEqual(['ram'])
  list.unmount()
})
