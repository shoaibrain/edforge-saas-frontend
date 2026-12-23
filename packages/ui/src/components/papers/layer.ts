import { useEffect, useRef } from 'react'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { useMediaQuery } from '../../hooks/useMediaQuery'

export const EASE = 'cubic-bezier(.2,.8,.2,1)'
export const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
export const canAnimate = (el: Element | null | undefined): el is Element => !!el && typeof (el as Element).animate === 'function'

export type Device = 'phone' | 'ipad' | 'desktop'

/** The kit's three devices: the phone breakpoint, then touch without hover as the iPad. */
export function useDevice(): Device {
  const bp = useBreakpoint()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  return bp === 'phone' ? 'phone' : touch ? 'ipad' : 'desktop'
}

/** Width of one of n tiles across the screen, as the kit's across(). */
export const across = (n: number, gap: number, pad = 32) => Math.floor((Math.min(innerWidth, 1180) - pad - gap * (n - 1)) / n)

/* The tile is measured as it stands at rest: on touch React opens a layer while the tile is still pressed (scaled), which the kit never sees. */
export function atRest(src: Element) {
  const a = src.getBoundingClientRect()
  const on = src.closest<HTMLElement>('.ed-stand > *')
  const r = on?.getBoundingClientRect()
  const s = on && r && on.offsetWidth ? r.width / on.offsetWidth : 1
  if (!r || Math.abs(s - 1) < 0.001) return a
  const cx = r.left + r.width / 2
  const cy = r.top + r.height / 2
  const top = cy + (a.top - cy) / s
  const height = a.height / s
  return { left: cx + (a.left - cx) / s, top, width: a.width / s, height, bottom: top + height }
}

interface Layer {
  el: () => HTMLElement | null
  close: () => void
  key?: (e: KeyboardEvent) => void
}
const layers: Layer[] = []
let listening = false

function onKey(e: KeyboardEvent) {
  const top = layers[layers.length - 1]
  const el = top?.el()
  if (!top || !el) return
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    top.close()
  } else if (e.key === 'Tab') {
    const f = [...el.querySelectorAll<HTMLElement>('button,input,.ed-view')].filter((x) => x.offsetParent !== null && !(x as HTMLButtonElement).disabled)
    const a = f[0]
    const z = f[f.length - 1]
    const on = document.activeElement
    if (!a || !z) return
    if (e.shiftKey && (on === a || on === el)) {
      e.preventDefault()
      z.focus()
    } else if (!e.shiftKey && on === z) {
      e.preventDefault()
      a.focus()
    }
  } else top.key?.(e)
}

/** What the Reader and the Spread share: a full layer that keeps focus, closes on Escape and gives focus back. */
export function useLayer(ref: React.RefObject<HTMLElement | null>, close: () => void, key?: (e: KeyboardEvent) => void) {
  const me = useRef<Layer>({ el: () => ref.current, close, key })
  me.current.close = close
  me.current.key = key
  useEffect(() => {
    const layer = me.current
    layers.push(layer)
    if (!listening) {
      addEventListener('keydown', onKey, true)
      listening = true
    }
    ref.current?.focus({ preventScroll: true })
    return () => {
      layers.splice(layers.indexOf(layer), 1)
      if (!layers.length) {
        removeEventListener('keydown', onKey, true)
        listening = false
      }
    }
  }, [ref])
}
