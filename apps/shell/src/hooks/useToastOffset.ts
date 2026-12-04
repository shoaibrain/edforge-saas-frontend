/**
 * The toaster's bottom offset on a phone held upright (SH-6): measured from
 * the dock or the bottom bar on screen whenever a toast comes or goes, the
 * route changes, a screen publishes its chrome, or the viewport resizes. Off
 * a phone held upright it returns undefined, and the toaster keeps its own
 * offsets (§6.8).
 */
import { useEffect, useState, type RefObject } from 'react'
import { useRouterState } from '@tanstack/react-router'
import { useIsPhonePortrait } from '@edforge/ui'
import { subscribePhoneChrome } from '@edforge/config/phone-chrome'
import { TOAST_BOTTOM_BARE, TOAST_BOTTOM_FALLBACK, chromeTops, toastBottom } from '../lib/toast-offset'

/** `box` holds the toaster: a toast added or removed there re-measures. */
export function useToastOffset(box: RefObject<HTMLElement | null>): { bottom: string } | undefined {
  const portrait = useIsPhonePortrait()
  const href = useRouterState({ select: (s) => s.location.href })
  const [bottom, setBottom] = useState(TOAST_BOTTOM_FALLBACK)

  useEffect(() => {
    if (!portrait) return
    let frame = 0
    const measure = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const px = toastBottom(window.innerHeight, chromeTops())
        setBottom(px === null ? TOAST_BOTTOM_BARE : `${px}px`)
      })
    }
    measure()
    const toasts = new MutationObserver(measure)
    if (box.current) toasts.observe(box.current, { childList: true, subtree: true })
    const unsubscribe = subscribePhoneChrome(measure)
    window.addEventListener('resize', measure)
    return () => {
      cancelAnimationFrame(frame)
      toasts.disconnect()
      unsubscribe()
      window.removeEventListener('resize', measure)
    }
  }, [portrait, href, box])

  return portrait ? { bottom } : undefined
}
