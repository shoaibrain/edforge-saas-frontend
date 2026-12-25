import { useLayoutEffect, useState } from 'react'

/**
 * Whether the page on screen draws this part itself, so the shell leaves its own out (design 2.0.2: one head, one
 * offline line a page). Read once the page has rendered and again whenever it changes.
 */
export function usePagePart(selector: string, enabled: boolean): boolean {
  const [found, setFound] = useState(false)
  useLayoutEffect(() => {
    const pane = document.getElementById('main-content')
    if (!enabled || !pane) return
    const read = () => setFound(!!pane.querySelector(selector))
    read()
    const observer = new MutationObserver(read)
    observer.observe(pane, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [selector, enabled])
  return enabled && found
}
