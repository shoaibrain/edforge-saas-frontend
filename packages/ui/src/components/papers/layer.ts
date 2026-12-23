import { useEffect, useRef } from 'react'

export const EASE = 'cubic-bezier(.2,.8,.2,1)'
export const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
export const canAnimate = (el: Element | null | undefined): el is Element => !!el && typeof (el as Element).animate === 'function'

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
