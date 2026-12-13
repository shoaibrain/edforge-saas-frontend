/**
 * Session register (SR.1): a sign-in without a registered row cannot be
 * revoked, so a failed register is retried with backoff. A refusal (401/403)
 * is final.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'

const registerSession = vi.fn()
const touchSession = vi.fn()

vi.mock('@/services/users.service', () => ({
  registerSession: (...args: unknown[]) => registerSession(...args),
  touchSession: (...args: unknown[]) => touchSession(...args),
}))

vi.mock('@/stores/auth.store', async () => {
  const { create } = await import('zustand')
  interface S {
    user: { id: string } | null
    isAuthenticated: boolean
    sessionId: string | null
    setSessionId: (sessionId: string | null) => void
  }
  const useAuthStore = create<S>((set) => ({
    user: { id: 'user-1' },
    isAuthenticated: true,
    sessionId: null,
    setSessionId: (sessionId) => set({ sessionId }),
  }))
  return { useAuthStore }
})

import { useAuthStore } from '@/stores/auth.store'
import { resetRegisterOnce, useSessionLifecycle } from '../useSessionLifecycle'

const failWith = (status?: number) => Object.assign(new Error(`status ${status}`), status ? { response: { status } } : {})

describe('useSessionLifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    resetRegisterOnce()
    registerSession.mockReset()
    touchSession.mockReset().mockResolvedValue({})
    useAuthStore.setState({ user: { id: 'user-1' }, isAuthenticated: true, sessionId: null })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('registers the session and keeps its id for sign-out', async () => {
    registerSession.mockResolvedValue({ sessionId: 'session-1' })
    renderHook(() => useSessionLifecycle())
    await vi.advanceTimersByTimeAsync(0)
    expect(registerSession).toHaveBeenCalledWith('user-1')
    expect(useAuthStore.getState().sessionId).toBe('session-1')
  })

  it('retries a failed register after 1 s, 3 s and 9 s, then gives up', async () => {
    registerSession.mockRejectedValue(failWith())
    renderHook(() => useSessionLifecycle())
    await vi.advanceTimersByTimeAsync(0)
    expect(registerSession).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(999)
    expect(registerSession).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(registerSession).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(3000)
    expect(registerSession).toHaveBeenCalledTimes(3)
    await vi.advanceTimersByTimeAsync(9000)
    expect(registerSession).toHaveBeenCalledTimes(4)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(registerSession).toHaveBeenCalledTimes(4)
    expect(useAuthStore.getState().sessionId).toBeNull()
  })

  it('keeps the session id once a retry gets through', async () => {
    registerSession.mockRejectedValueOnce(failWith(503)).mockResolvedValue({ sessionId: 'session-2' })
    renderHook(() => useSessionLifecycle())
    await vi.advanceTimersByTimeAsync(1000)
    expect(registerSession).toHaveBeenCalledTimes(2)
    expect(useAuthStore.getState().sessionId).toBe('session-2')
  })

  it.each([401, 403])('does not retry a %i', async (status) => {
    registerSession.mockRejectedValue(failWith(status))
    renderHook(() => useSessionLifecycle())
    await vi.advanceTimersByTimeAsync(20_000)
    expect(registerSession).toHaveBeenCalledTimes(1)
  })

  it('stops retrying once the shell unmounts', async () => {
    registerSession.mockRejectedValue(failWith())
    const { unmount } = renderHook(() => useSessionLifecycle())
    await vi.advanceTimersByTimeAsync(0)
    unmount()
    await vi.advanceTimersByTimeAsync(20_000)
    expect(registerSession).toHaveBeenCalledTimes(1)
  })

  it('registers once when StrictMode mounts the effect twice', async () => {
    let resolve: (v: { sessionId: string }) => void = () => {}
    registerSession.mockImplementation(() => new Promise((r) => { resolve = r }))
    const first = renderHook(() => useSessionLifecycle())
    first.unmount()
    const second = renderHook(() => useSessionLifecycle())
    resolve({ sessionId: 'session-1' })
    await vi.advanceTimersByTimeAsync(0)
    expect(registerSession).toHaveBeenCalledTimes(1)
    expect(useAuthStore.getState().sessionId).toBe('session-1')
    second.unmount()
  })

  it('heartbeats the registered session', async () => {
    registerSession.mockResolvedValue({ sessionId: 'session-1' })
    renderHook(() => useSessionLifecycle())
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000)
    expect(touchSession).toHaveBeenCalledWith('user-1', 'session-1')
  })
})
