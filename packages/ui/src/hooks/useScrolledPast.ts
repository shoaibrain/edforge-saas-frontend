import { useEffect, useState, type RefObject } from 'react'

const SCROLLABLE = /(auto|scroll|overlay)/

/** The element that scrolls `el`: its nearest scrolling ancestor, else the shell's content pane, else the page. */
export function scrollContainerOf(el: HTMLElement): HTMLElement | null {
  for (let node = el.parentElement; node; node = node.parentElement) {
    if (SCROLLABLE.test(getComputedStyle(node).overflowY)) return node
  }
  return el.closest<HTMLElement>('#main-content')
}

/**
 * True once the content has scrolled more than `threshold` px (#756 §5: the
 * compact bar fills with glass past 28). `container` measures the scroll
 * container's own scrollTop; `element` measures how far `ref`'s element has
 * moved above the container's top, for a frame that does not start at the top.
 */
export function useScrolledPast(ref: RefObject<HTMLElement | null>, threshold: number, origin: 'container' | 'element' = 'container', enabled = true): boolean {
  const [past, setPast] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!enabled || !el) return
    const container = scrollContainerOf(el)
    const target: HTMLElement | Window = container ?? window
    const measure = () => {
      let y: number
      if (origin === 'container') {
        y = container ? container.scrollTop : window.scrollY
      } else {
        const top = container ? container.getBoundingClientRect().top : 0
        y = top - el.getBoundingClientRect().top
      }
      setPast(y > threshold)
    }
    measure()
    target.addEventListener('scroll', measure, { passive: true })
    return () => target.removeEventListener('scroll', measure)
  }, [ref, threshold, origin, enabled])

  return enabled && past
}
