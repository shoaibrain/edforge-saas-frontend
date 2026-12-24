/** A frame figure is read after the person's first move, or at once in the mocked capture build. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'

const capture = vi.hoisted(() => ({ on: false }))
vi.mock('@edforge/abac', () => ({ isSampleCapture: () => capture.on }))
vi.mock('../../stores/auth.store', () => ({ useAuthStore: { getState: () => ({ user: null }) } }))

const load = async () => (await import('../useAfterFirstUse')).useAfterFirstUse

beforeEach(() => {
  capture.on = false
  vi.resetModules()
})

describe('useAfterFirstUse', () => {
  it.each(['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'])('turns on at the first %s and stays on', async (name) => {
    const useAfterFirstUse = await load()
    const first = renderHook(() => useAfterFirstUse())
    expect(first.result.current).toBe(false)
    act(() => void document.body.dispatchEvent(new Event(name, { bubbles: true })))
    expect(first.result.current).toBe(true)
    first.unmount()
    expect(renderHook(() => useAfterFirstUse()).result.current).toBe(true)
  })

  it('stays off for what a person did not do', async () => {
    const useAfterFirstUse = await load()
    const hook = renderHook(() => useAfterFirstUse())
    act(() => void window.dispatchEvent(new Event('focus')))
    act(() => void document.body.dispatchEvent(new Event('scroll', { bubbles: true })))
    expect(hook.result.current).toBe(false)
  })

  it('reads at once in the mocked capture build', async () => {
    capture.on = true
    const useAfterFirstUse = await load()
    expect(renderHook(() => useAfterFirstUse()).result.current).toBe(true)
  })
})
