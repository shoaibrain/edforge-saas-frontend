import { useEffect, useState } from 'react'

/**
 * Returns true when the viewport matches the given media query.
 * Reads the query synchronously on first render (so a responsive layout such
 * as QuickDrawer's side/sheet switch never paints one frame of the wrong
 * mode); false during SSR or where matchMedia is unavailable.
 */
function readQuery(query: string): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(query).matches
    : false
}

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => readQuery(query))

  useEffect(() => {
    const mql = window.matchMedia(query)
    setMatches(mql.matches)

    const onChange = (e: MediaQueryListEvent) => setMatches(e.matches)
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [query])

  return matches
}
