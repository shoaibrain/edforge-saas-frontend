import { useSyncExternalStore } from 'react'

/**
 * Canonical shell breakpoints (#711 §5):
 * - phone: width < 768px, or a landscape phone (height ≤ 500px, width < 1024px)
 * - tablet: 768–1023px
 * - desktop: ≥ 1024px
 */
export type Breakpoint = 'phone' | 'tablet' | 'desktop'

export const PHONE_QUERY = '(max-width: 767px), (max-height: 500px) and (max-width: 1023px) and (orientation: landscape)'
const DESKTOP_QUERY = '(min-width: 1024px)'
export const PHONE_LANDSCAPE_QUERY = '(max-height: 500px) and (max-width: 1023px) and (orientation: landscape)'

function subscribe(callback: () => void): () => void {
  const phone = window.matchMedia(PHONE_QUERY)
  const desktop = window.matchMedia(DESKTOP_QUERY)
  phone.addEventListener('change', callback)
  desktop.addEventListener('change', callback)
  return () => {
    phone.removeEventListener('change', callback)
    desktop.removeEventListener('change', callback)
  }
}

function getSnapshot(): Breakpoint {
  if (window.matchMedia(PHONE_QUERY).matches) return 'phone'
  if (window.matchMedia(DESKTOP_QUERY).matches) return 'desktop'
  return 'tablet'
}

function getServerSnapshot(): Breakpoint {
  return 'desktop'
}

/**
 * Returns the current breakpoint, read synchronously on first render, so
 * components that swap whole chrome trees per breakpoint never paint one
 * frame of the wrong layout.
 */
export function useBreakpoint(): Breakpoint {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}

export function useIsPhone(): boolean {
  return useBreakpoint() === 'phone'
}

function subscribeLandscape(callback: () => void): () => void {
  const query = window.matchMedia(PHONE_LANDSCAPE_QUERY)
  query.addEventListener('change', callback)
  return () => query.removeEventListener('change', callback)
}

/**
 * A phone held upright: the phone experience's glass bars and lean titles (#756 scope). Landscape keeps its inline bar.
 */
export function useIsPhonePortrait(): boolean {
  const phone = useIsPhone()
  const landscape = useSyncExternalStore(subscribeLandscape, () => window.matchMedia(PHONE_LANDSCAPE_QUERY).matches, () => false)
  return phone && !landscape
}
