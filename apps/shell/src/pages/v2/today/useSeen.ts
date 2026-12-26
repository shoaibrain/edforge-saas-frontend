/**
 * Whether a part of the page has come into view, so what only it needs is read
 * then and not when the app opens. Once seen it stays seen. Until then the
 * part holds its place as loading, never as empty.
 */
import { useCallback, useRef, useState } from 'react'

export function useSeen(): [(node: Element | null) => void, boolean] {
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined')
  const watch = useRef<IntersectionObserver | null>(null)
  const ref = useCallback((node: Element | null) => {
    watch.current?.disconnect()
    if (!node || typeof IntersectionObserver === 'undefined') return
    watch.current = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return
        setSeen(true)
        watch.current?.disconnect()
      },
      // A little before it shows, so it has usually arrived by the time it is read.
      { rootMargin: '200px' },
    )
    watch.current.observe(node)
  }, [])
  return [ref, seen]
}
