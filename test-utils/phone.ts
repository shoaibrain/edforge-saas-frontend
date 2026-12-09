/**
 * Viewport helpers for phone tests (#717 F0b). They replace the per-file
 * `window.matchMedia` stubs: `matchMedia` answers every query from one
 * viewport, so `useIsPhone`, `useShellLayout` and the `phone:` queries agree,
 * and a change notifies listeners, so a mounted component follows it.
 *
 *   beforeEach(() => setPhone())
 *   afterEach(() => resetViewport())
 *
 * Supports `min-`/`max-width`, `min-`/`max-height` and `orientation`, joined
 * by `and` and `,`. Any other feature (reduced motion, colour scheme) is false.
 */

interface Viewport {
  width: number
  height: number
}

const PHONE: Viewport = { width: 390, height: 844 }
const LANDSCAPE_PHONE: Viewport = { width: 727, height: 400 }
const TABLET: Viewport = { width: 820, height: 1180 }
const DESKTOP: Viewport = { width: 1024, height: 768 }

let viewport: Viewport | null = null
const queries = new Map<string, Set<(event: { matches: boolean; media: string }) => void>>()
const original = typeof window !== 'undefined' ? window.matchMedia : undefined

function feature(part: string, v: Viewport): boolean {
  const m = part.trim().match(/^\(\s*([a-z-]+)\s*:\s*([a-z0-9.]+)\s*\)$/)
  if (!m) return false
  const [, name, raw] = m
  const px = parseFloat(raw)
  switch (name) {
    case 'max-width':
      return v.width <= px
    case 'min-width':
      return v.width >= px
    case 'max-height':
      return v.height <= px
    case 'min-height':
      return v.height >= px
    case 'orientation':
      return raw === (v.width > v.height ? 'landscape' : 'portrait')
    default:
      return false
  }
}

function matches(query: string, v: Viewport): boolean {
  return query.split(',').some((alternative) => alternative.split(/\band\b/).every((part) => feature(part, v)))
}

function install(next: Viewport): void {
  const before = new Map([...queries.keys()].map((q) => [q, viewport ? matches(q, viewport) : false]))
  viewport = next
  window.matchMedia = ((query: string) => {
    if (!queries.has(query)) queries.set(query, new Set())
    const listeners = queries.get(query)!
    return {
      get matches() {
        return viewport ? matches(query, viewport) : false
      },
      media: query,
      onchange: null,
      addEventListener: (_type: string, listener: (event: { matches: boolean; media: string }) => void) => listeners.add(listener),
      removeEventListener: (_type: string, listener: (event: { matches: boolean; media: string }) => void) => listeners.delete(listener),
      addListener: (listener: (event: { matches: boolean; media: string }) => void) => listeners.add(listener),
      removeListener: (listener: (event: { matches: boolean; media: string }) => void) => listeners.delete(listener),
      dispatchEvent: () => false,
    }
  }) as unknown as typeof window.matchMedia
  for (const [query, listeners] of queries) {
    const now = matches(query, next)
    if (before.get(query) !== now) listeners.forEach((listener) => listener({ matches: now, media: query }))
  }
}

/** A 390 × 844 phone in portrait (or another size). */
export function setPhone(size: Partial<Viewport> = {}): void {
  install({ ...PHONE, ...size })
}

/** A 727 × 400 phone on its side. */
export function setLandscapePhone(): void {
  install(LANDSCAPE_PHONE)
}

/** An 820 × 1180 tablet in portrait: the 768–1023 px shell (top bar and rail). */
export function setTablet(size: Partial<Viewport> = {}): void {
  install({ ...TABLET, ...size })
}

/** A 1024 px desktop, the size desktop tests assume (or a wider one). */
export function setDesktop(size: Partial<Viewport> = {}): void {
  install({ ...DESKTOP, ...size })
}

/** Back to the setup file's `matchMedia`; listeners are dropped. */
export function resetViewport(): void {
  viewport = null
  queries.clear()
  if (original) window.matchMedia = original
}
