/**
 * Device signals and Android back for sheets (#717 PR-A).
 */
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { isConstrainedNetwork, isKeyboardOpen, KEYBOARD_THRESHOLD_PX, useOnlineStatus } from '../useDeviceSignals'
import { useSheetHistory } from '../useSheetHistory'

describe('isConstrainedNetwork', () => {
  it('is true under Data Saver or 3G and slower, false otherwise or when unknown', () => {
    expect(isConstrainedNetwork({ saveData: true, effectiveType: '4g' })).toBe(true)
    expect(isConstrainedNetwork({ effectiveType: '3g' })).toBe(true)
    expect(isConstrainedNetwork({ effectiveType: 'slow-2g' })).toBe(true)
    expect(isConstrainedNetwork({ effectiveType: '4g' })).toBe(false)
    expect(isConstrainedNetwork(undefined)).toBe(false)
  })
})

describe('isKeyboardOpen', () => {
  it('needs the visual viewport to shrink by more than the threshold', () => {
    expect(isKeyboardOpen(740, 740 - KEYBOARD_THRESHOLD_PX - 1)).toBe(true)
    expect(isKeyboardOpen(740, 700)).toBe(false)
    expect(isKeyboardOpen(740, undefined)).toBe(false)
  })
})

describe('useOnlineStatus', () => {
  afterEach(() => vi.restoreAllMocks())

  it('follows the online and offline events', () => {
    const onLine = vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(true)
    const { result } = renderHook(() => useOnlineStatus())
    expect(result.current).toBe(true)
    onLine.mockReturnValue(false)
    act(() => void window.dispatchEvent(new Event('offline')))
    expect(result.current).toBe(false)
  })
})

describe('useSheetHistory', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('pushes one entry while open and closes on back', () => {
    const push = vi.spyOn(window.history, 'pushState')
    const onClose = vi.fn()
    renderHook(({ open }) => useSheetHistory(open, onClose), { initialProps: { open: true } })
    act(() => void vi.runAllTimers())
    expect(push).toHaveBeenCalledTimes(1)
    act(() => void window.dispatchEvent(new PopStateEvent('popstate')))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('removes its entry when the sheet closes another way', () => {
    let state: Record<string, unknown> | null = null
    vi.spyOn(window.history, 'state', 'get').mockImplementation(() => state)
    vi.spyOn(window.history, 'pushState').mockImplementation((s) => {
      state = s as Record<string, unknown>
    })
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => undefined)
    const { rerender } = renderHook(({ open }) => useSheetHistory(open, vi.fn()), { initialProps: { open: true } })
    act(() => void vi.runAllTimers())
    rerender({ open: false })
    expect(back).toHaveBeenCalledTimes(1)
  })

  it('pushes once under StrictMode and does not close the sheet it opened', () => {
    const push = vi.spyOn(window.history, 'pushState')
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => undefined)
    const onClose = vi.fn()
    renderHook(() => useSheetHistory(true, onClose), { wrapper: StrictMode })
    act(() => void vi.runAllTimers())
    expect(push).toHaveBeenCalledTimes(1)
    expect(back).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('does nothing while closed', () => {
    const push = vi.spyOn(window.history, 'pushState')
    renderHook(() => useSheetHistory(false, vi.fn()))
    expect(push).not.toHaveBeenCalled()
  })
})
