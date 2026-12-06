/**
 * S1-20: the shell keeps Chrome's `beforeinstallprompt` from boot and the
 * hook offers it once; iOS Safari gets the Share how-to; nothing is offered
 * from the home screen or after the app is installed.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { installWay, isIosSafari, listenForInstallPrompt, promptInstall, resetInstallPrompt, useInstallPrompt } from '../useInstallPrompt'

const IPHONE_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
const IPHONE_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0 Mobile/15E148 Safari/604.1'
const ANDROID_CHROME = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36'

function fakePromptEvent(outcome: 'accepted' | 'dismissed' = 'accepted') {
  const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
  event.prompt = vi.fn(async () => undefined)
  event.userChoice = Promise.resolve({ outcome })
  return event
}

function standalone(on: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: on && q === '(display-mode: standalone)', addEventListener() {}, removeEventListener() {} }))
}

afterEach(() => {
  resetInstallPrompt()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('useInstallPrompt (S1-20)', () => {
  it('keeps the browser prompt, offers it, and uses it once', async () => {
    standalone(false)
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ANDROID_CHROME)
    listenForInstallPrompt()
    const { result } = renderHook(() => useInstallPrompt())
    expect(result.current.way).toBeNull()

    const event = fakePromptEvent('accepted')
    act(() => {
      window.dispatchEvent(event)
    })
    expect(event.defaultPrevented).toBe(true)
    expect(result.current.way).toBe('prompt')

    let outcome: string | undefined
    await act(async () => {
      outcome = await result.current.install()
    })
    expect(event.prompt).toHaveBeenCalledTimes(1)
    expect(outcome).toBe('accepted')
    expect(result.current.way).toBeNull()
    expect(await promptInstall()).toBe('unavailable')
  })

  it('hides once the app is installed', () => {
    standalone(false)
    listenForInstallPrompt()
    const { result } = renderHook(() => useInstallPrompt())
    act(() => {
      window.dispatchEvent(fakePromptEvent())
    })
    expect(result.current.way).toBe('prompt')
    act(() => {
      window.dispatchEvent(new Event('appinstalled'))
    })
    expect(result.current.way).toBeNull()
  })

  it('offers the Share how-to on iOS Safari only, and nothing from the home screen', () => {
    standalone(false)
    const ua = vi.spyOn(navigator, 'userAgent', 'get')
    ua.mockReturnValue(IPHONE_SAFARI)
    expect(isIosSafari()).toBe(true)
    expect(installWay()).toBe('ios')
    ua.mockReturnValue(IPHONE_CHROME)
    expect(installWay()).toBeNull()
    ua.mockReturnValue(IPHONE_SAFARI)
    standalone(true)
    expect(installWay()).toBeNull()
    standalone(false)
    Object.defineProperty(navigator, 'standalone', { configurable: true, value: true })
    try {
      expect(installWay()).toBeNull()
    } finally {
      Reflect.deleteProperty(navigator, 'standalone')
    }
  })

  it('listens once however often it is asked', () => {
    const add = vi.spyOn(window, 'addEventListener')
    listenForInstallPrompt()
    listenForInstallPrompt()
    expect(add.mock.calls.filter(([type]) => type === 'beforeinstallprompt')).toHaveLength(1)
  })
})
