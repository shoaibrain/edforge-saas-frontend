import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useSettledTerm } from '../settled-term'

const wait = async (ms: number) => {
  for (let t = 0; t < ms; t += 20) await act(() => vi.advanceTimersByTimeAsync(20))
}
beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

it('settles a typed word once, sends a paste or Nepali words and a cleared box at once, never one letter', async () => {
  const sent: string[] = []
  const hook = renderHook(({ q }) => {
    const { term } = useSettledTerm(q)
    if (sent.at(-1) !== term) sent.push(term)
  }, { initialProps: { q: '' } })
  for (let i = 1; i <= 4; i++) {
    hook.rerender({ q: 'sita'.slice(0, i) })
    await wait(80)
  }
  await wait(600)
  hook.rerender({ q: '' })
  await wait(600)
  hook.rerender({ q: 'सीता' })
  await wait(20)
  hook.rerender({ q: '' })
  await wait(600)
  hook.rerender({ q: 's' })
  await wait(600)
  expect(sent).toEqual(['', 'sita', '', 'सीता', ''])
})
