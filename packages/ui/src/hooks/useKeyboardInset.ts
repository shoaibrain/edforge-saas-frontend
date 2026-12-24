import { useEffect, useState } from 'react'

/**
 * How far the soft keyboard covers the bottom of the layout viewport, in px (0 when it is down).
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
    const read = () => setInset(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)))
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
