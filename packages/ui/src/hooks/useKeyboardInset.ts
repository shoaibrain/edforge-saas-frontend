import { useEffect, useState } from 'react'

/** The kit's rule (kit/shell.js): the keyboard is up only when it covers more than 120px, so a collapsing URL bar or an accessory bar moves nothing. */
const KEYBOARD_MIN_PX = 120

/**
 * How far the soft keyboard covers the bottom of the layout viewport, in px (0 when it is down, or covers 120px or less).
 * iOS Safari keeps fixed elements on the layout viewport, so a bottom sheet lifts by this much to
 * keep its commit button above the keyboard (S1 forms brief, step 4).
 */
export function useKeyboardInset(active = true): number {
  const [inset, setInset] = useState(0)
  useEffect(() => {
    const vv = typeof window === 'undefined' ? undefined : window.visualViewport
    if (!active || !vv) {
      setInset(0)
      return
    }
    const read = () => {
      const covered = Math.round(window.innerHeight - vv.height - vv.offsetTop)
      setInset(covered > KEYBOARD_MIN_PX ? covered : 0)
    }
    read()
    vv.addEventListener('resize', read)
    vv.addEventListener('scroll', read)
    return () => {
      vv.removeEventListener('resize', read)
      vv.removeEventListener('scroll', read)
    }
  }, [active])
  return inset
}
