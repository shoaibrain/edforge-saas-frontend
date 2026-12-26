/** The student finder behind the phone counter and Bill students: its boxes wait for a pause, the rows stay. */
import { createElement, type ReactNode } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const students = vi.fn()
vi.mock('../services/students.service', async (original) => ({ ...(await original<object>()), searchStudents: (...a: unknown[]) => students(...a) }))

import { useSearchStudents } from '../hooks/usePayments'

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
  students.mockReset().mockImplementation((_s, q: string) => later([{ studentId: q }], q === 'sit' ? 5000 : 500))
})
afterEach(() => vi.useRealTimers())

it('keeps the last matches while new words load, never takes a late answer, and shows nothing once the box is empty', async () => {
  const hook = renderHook(({ q }) => useSearchStudents('s1', q), { wrapper: wrapper(), initialProps: { q: 'si' } })
  await wait(600)
  hook.rerender({ q: 'sit' })
  await wait(100)
  expect(hook.result.current.data).toEqual([{ studentId: 'si' }])
  expect(hook.result.current.isLoading).toBe(false)
  hook.rerender({ q: 'sita' })
  await wait(6000)
  expect(hook.result.current.data).toEqual([{ studentId: 'sita' }])
  hook.rerender({ q: '' })
  await wait(100)
  expect(hook.result.current.data).toBeUndefined()
})
