/** The money reads under a box that reports every letter (the phone dock, the counter). */
import { createElement, type ReactNode } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const accounts = vi.fn()
const students = vi.fn()
vi.mock('../services/invoices.service', async (original) => ({ ...(await original<object>()), getStudentAccounts: (...a: unknown[]) => accounts(...a) }))
vi.mock('../services/students.service', async (original) => ({ ...(await original<object>()), searchStudents: (...a: unknown[]) => students(...a) }))

import { useStudentAccountsInfinite } from '../hooks/useStudentAccountsInfinite'
import { useSearchStudents } from '../hooks/usePayments'

/** In steps, so React renders between timers as it would on screen. */
const wait = async (ms: number) => {
  for (let t = 0; t < ms; t += 20) await act(() => vi.advanceTimersByTimeAsync(20))
  if (ms === 0) await act(() => vi.advanceTimersByTimeAsync(0))
}
const later = <T,>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), 1500))
const wrapper = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children)
}
const type = async (rerender: (p: { q: string }) => void, word: string) => {
  for (let i = 1; i <= word.length; i++) {
    rerender({ q: word.slice(0, i) })
    await wait(80)
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  accounts.mockReset().mockImplementation(() => later({ items: [{ studentId: 'st1' }], hasMore: false }))
  students.mockReset().mockImplementation(() => later([{ studentId: 'st1' }]))
})
afterEach(() => vi.useRealTimers())

it('student accounts: one request for the word, and never "nothing found" while it waits', async () => {
  const hook = renderHook(({ q }) => useStudentAccountsInfinite('s1', { search: q || undefined }), { wrapper: wrapper(), initialProps: { q: '' } })
  await wait(1600)
  accounts.mockClear()
  await type(hook.rerender, 'sita')
  expect(hook.result.current.items).toHaveLength(1)
  expect(hook.result.current.isSettling).toBe(true)
  await wait(2000)
  expect(accounts.mock.calls).toHaveLength(1)
  expect(hook.result.current.isSettling).toBe(false)
})

it('the student finder: one request, and it reads as loading from the first letter pair', async () => {
  const hook = renderHook(({ q }) => useSearchStudents('s1', q), { wrapper: wrapper(), initialProps: { q: '' } })
  await type(hook.rerender, 'sita')
  expect(hook.result.current.isLoading).toBe(true)
  await wait(2000)
  expect(students.mock.calls.map((c) => c[1])).toEqual(['sita'])
})
