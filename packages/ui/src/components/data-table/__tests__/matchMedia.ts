import { vi } from 'vitest'

/**
 * Installs a `window.matchMedia` that answers `min-width` queries for a given
 * viewport width. The global test stub answers `false` to everything, which
 * reads as a phone to `useIsPhone()`; tests about desktop chrome pin 1280.
 */
export function installMatchMedia(width: number) {
  window.matchMedia = vi.fn((query: string) => {
    const min = query.match(/min-width:\s*(\d+)px/)
    return {
      matches: min ? width >= Number(min[1]) : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }
  }) as unknown as typeof window.matchMedia
}
