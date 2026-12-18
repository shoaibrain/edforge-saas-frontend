import { useLayoutEffect, useRef, useState } from 'react'
import type { FitVariant } from '../../lib/calendar/fit'

/**
 * Measures an element that holds a fixed room and steps through `variants`
 * until nothing overflows it: full title, short title, then the place and the
 * sublines go. `key` names the inputs; a new key starts over from the fullest.
 */
export function useFitVariant<E extends HTMLElement>(variants: readonly FitVariant[], key: string) {
  const ref = useRef<E>(null)
  const [state, setState] = useState({ key, at: 0 })
  const at = Math.min(state.key === key ? state.at : 0, variants.length - 1)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const overflows = el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1
    if (overflows && at < variants.length - 1) setState({ key, at: at + 1 })
  }, [at, key, variants.length])

  useLayoutEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    let width = el.clientWidth
    const watch = new ResizeObserver(() => {
      if (el.clientWidth === width) return
      width = el.clientWidth
      setState({ key, at: 0 })
    })
    watch.observe(el)
    return () => watch.disconnect()
  }, [key])

  return [ref, variants[at]!, at] as const
}
