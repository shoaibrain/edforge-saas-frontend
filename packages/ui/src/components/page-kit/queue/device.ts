import { useEffect, useRef } from 'react'
import { useIsPhone } from '../../../hooks/useBreakpoint'
import { useMediaQuery } from '../../../hooks/useMediaQuery'

export type QueueDevice = 'phone' | 'ipad' | 'desktop'

/** Phone below 768; iPad is a touch screen wider than that (the 1180 iPad included); desktop otherwise. */
export function useQueueDevice(): QueueDevice {
  const phone = useIsPhone()
  const desktopWidth = useMediaQuery('(min-width: 1024px)')
  const coarse = useMediaQuery('(pointer: coarse)')
  if (phone) return 'phone'
  return desktopWidth && !coarse ? 'desktop' : 'ipad'
}

function cssVar(name: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return value || fallback
}

/** The panel slides in from the right edge (kit `panel-in`): WAAPI can't read var(), so the tokens are read here. */
export function usePanelSlide<T extends HTMLElement>(open: boolean) {
  const ref = useRef<T | null>(null)
  useEffect(() => {
    const el = ref.current
    if (!open || !el || typeof el.animate !== 'function') return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    try {
      el.animate([{ transform: 'translateX(100%)' }, { transform: 'translateX(0)' }], {
        duration: parseFloat(cssVar('--duration-slow', '320ms')) || 320,
        easing: cssVar('--ease-sheet', 'cubic-bezier(0.32, 0.72, 0, 1)'),
      })
    } catch {
      /* an easing the browser refuses: no slide */
    }
  }, [open])
  return ref
}
