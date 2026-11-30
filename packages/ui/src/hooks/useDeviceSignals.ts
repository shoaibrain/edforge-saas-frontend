import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react'

/**
 * Device and network signals the phone screens read (#717 spec §3.0, §10.5).
 * Each reads its value synchronously on the first render and tolerates the
 * API being missing (older Android WebViews, jsdom), falling back to the
 * answer that keeps the screen working.
 */

// ---------------------------------------------------------------------------
// useInView — mount and fetch a below-the-fold panel only near the screen
// ---------------------------------------------------------------------------

/** True once the element comes within `rootMargin` of the viewport, and stays true. */
export function useInView<T extends Element>(rootMargin = '200px'): [RefObject<T | null>, boolean] {
  const ref = useRef<T | null>(null)
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined')

  useEffect(() => {
    if (seen) return
    const el = ref.current
    if (!el) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSeen(true)
          observer.disconnect()
        }
      },
      { rootMargin },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [seen, rootMargin])

  return [ref, seen]
}

// ---------------------------------------------------------------------------
// useConstrainedNetwork — Data Saver or 3G and slower
// ---------------------------------------------------------------------------

interface NetworkInformationLike extends EventTarget {
  saveData?: boolean
  effectiveType?: string
}

function connection(): NetworkInformationLike | undefined {
  if (typeof navigator === 'undefined') return undefined
  return (navigator as Navigator & { connection?: NetworkInformationLike }).connection
}

const SLOW = new Set(['slow-2g', '2g', '3g'])

/** Whether the user's connection asks for less: Data Saver on, or 3G and slower. */
export function isConstrainedNetwork(c: { saveData?: boolean; effectiveType?: string } | undefined): boolean {
  if (!c) return false
  return c.saveData === true || SLOW.has(c.effectiveType ?? '')
}

function subscribeConnection(callback: () => void): () => void {
  const c = connection()
  c?.addEventListener?.('change', callback)
  return () => c?.removeEventListener?.('change', callback)
}

/** True under Data Saver or an effective type of 3G or slower: charts and secondary panels stay unmounted. */
export function useConstrainedNetwork(): boolean {
  return useSyncExternalStore(
    subscribeConnection,
    () => isConstrainedNetwork(connection()),
    () => false,
  )
}

// ---------------------------------------------------------------------------
// useOnlineStatus — the honest offline banner
// ---------------------------------------------------------------------------

function subscribeOnline(callback: () => void): () => void {
  window.addEventListener('online', callback)
  window.addEventListener('offline', callback)
  return () => {
    window.removeEventListener('online', callback)
    window.removeEventListener('offline', callback)
  }
}

/** `navigator.onLine`, live. True when the browser cannot tell. */
export function useOnlineStatus(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false),
    () => true,
  )
}

// ---------------------------------------------------------------------------
// useKeyboardOpen — the soft keyboard is covering the bottom of the screen
// ---------------------------------------------------------------------------

/** The keyboard is open when the visual viewport is this much shorter than the layout viewport. */
export const KEYBOARD_THRESHOLD_PX = 150

export function isKeyboardOpen(innerHeight: number, visualHeight: number | undefined): boolean {
  if (visualHeight === undefined) return false
  return innerHeight - visualHeight > KEYBOARD_THRESHOLD_PX
}

function subscribeViewport(callback: () => void): () => void {
  const vv = window.visualViewport
  vv?.addEventListener('resize', callback)
  window.addEventListener('resize', callback)
  return () => {
    vv?.removeEventListener('resize', callback)
    window.removeEventListener('resize', callback)
  }
}

/**
 * True while the soft keyboard is up. The shell hides its tab bar then, and a
 * screen keeps its portrait layout instead of reading the shrunk viewport as a
 * landscape phone.
 */
export function useKeyboardOpen(): boolean {
  return useSyncExternalStore(
    subscribeViewport,
    () => isKeyboardOpen(window.innerHeight, window.visualViewport?.height),
    () => false,
  )
}
