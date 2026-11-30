/**
 * useBreakpoint — synchronous-first-paint breakpoint hook.
 *
 * Load-bearing: the FIRST render already returns the right breakpoint (no
 * desktop-chrome flash on phones), landscape phones count as phones, and
 * boundary changes re-render.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useBreakpoint, useIsPhone } from './useBreakpoint'

type Listener = (e: { matches: boolean }) => void

/** Evaluates comma-separated media query lists of min/max width/height terms. */
function evaluate(query: string, width: number, height: number): boolean {
  return query.split(',').some((part) =>
    [...part.matchAll(/\((min|max)-(width|height):\s*([\d.]+)px\)/g)].every(([, bound, axis, px]) => {
      const v = axis === 'width' ? width : height
      return bound === 'min' ? v >= Number(px) : v <= Number(px)
    }),
  )
}

function installMatchMedia(initialWidth: number, initialHeight = 900) {
  let width = initialWidth
  let height = initialHeight
  const listeners = new Map<string, Set<Listener>>()

  window.matchMedia = vi.fn((query: string) => ({
    get matches() {
      return evaluate(query, width, height)
    },
    media: query,
    addEventListener: (_: 'change', cb: Listener) => {
      if (!listeners.has(query)) listeners.set(query, new Set())
      listeners.get(query)!.add(cb)
    },
    removeEventListener: (_: 'change', cb: Listener) => {
      listeners.get(query)?.delete(cb)
    },
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia

  return {
    resize(nextWidth: number, nextHeight = height) {
      width = nextWidth
      height = nextHeight
      for (const [query, set] of listeners) {
        for (const cb of set) cb({ matches: evaluate(query, width, height) })
      }
    },
  }
}

describe('useBreakpoint', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it.each([
    [320, 900, 'phone'],
    [390, 844, 'phone'],
    [767, 900, 'phone'],
    [727, 400, 'phone'],
    [844, 390, 'phone'],
    [768, 1024, 'tablet'],
    [1023, 768, 'tablet'],
    [1024, 480, 'desktop'],
    [1440, 900, 'desktop'],
  ] as const)('%ix%i → %s on the FIRST render (no flash)', (width, height, expected) => {
    installMatchMedia(width, height)
    const { result } = renderHook(() => useBreakpoint())
    expect(result.current).toBe(expected)
  })

  it('re-renders across the 768 and 1024 boundaries and on rotation', () => {
    const mm = installMatchMedia(390, 844)
    const { result } = renderHook(() => useBreakpoint())
    expect(result.current).toBe('phone')

    act(() => mm.resize(820, 1180))
    expect(result.current).toBe('tablet')

    act(() => mm.resize(1280, 800))
    expect(result.current).toBe('desktop')

    act(() => mm.resize(844, 390))
    expect(result.current).toBe('phone')
  })

  it('useIsPhone tracks the phone breakpoint only', () => {
    const mm = installMatchMedia(390, 844)
    const { result } = renderHook(() => useIsPhone())
    expect(result.current).toBe(true)

    act(() => mm.resize(800, 1100))
    expect(result.current).toBe(false)
  })
})
