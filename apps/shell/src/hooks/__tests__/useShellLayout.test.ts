import { describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useShellLayout } from '../useShellLayout'

function viewport(width: number, height: number) {
  const evaluate = (query: string) =>
    query.split(',').some(
      (part) =>
        [...part.matchAll(/\((min|max)-(width|height):\s*([\d.]+)px\)/g)].every(([, bound, axis, px]) => {
          const v = axis === 'width' ? width : height
          return bound === 'min' ? v >= Number(px) : v <= Number(px)
        }) && (!part.includes('orientation: landscape') || width > height),
    )
  window.matchMedia = vi.fn((query: string) => ({
    matches: evaluate(query),
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia
}

describe('useShellLayout — one chrome per viewport (#711 §5)', () => {
  it.each([
    [390, 844, 'phone-portrait'],
    // The keyboard shrinks a portrait phone's viewport under 500px tall: still portrait.
    [360, 420, 'phone-portrait'],
    [390, 480, 'phone-portrait'],
    [727, 400, 'phone-landscape'],
    [844, 390, 'phone-landscape'],
    [820, 1180, 'tablet'],
    [1024, 768, 'desktop'],
    [1440, 900, 'desktop'],
  ] as const)('%ix%i → %s', (w, h, expected) => {
    viewport(w, h)
    expect(renderHook(() => useShellLayout()).result.current).toBe(expected)
  })
})
