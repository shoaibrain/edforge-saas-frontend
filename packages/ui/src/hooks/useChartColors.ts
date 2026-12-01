/**
 * useChartColors — the six categorical chart colours (`--chart-cat-1..6`,
 * #717 F0b) resolved to `rgb(r g b)` strings for SVG attributes, re-read when
 * the `.dark` class on <html> flips.
 */

import { useMemo, useSyncExternalStore } from 'react'

const COUNT = 6

function subscribe(onChange: () => void) {
  if (typeof MutationObserver === 'undefined' || typeof document === 'undefined') return () => {}
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  return () => observer.disconnect()
}

const isDark = () => typeof document !== 'undefined' && document.documentElement.classList.contains('dark')

function readColors(): readonly string[] {
  const style = typeof document === 'undefined' ? null : getComputedStyle(document.documentElement)
  return Array.from({ length: COUNT }, (_, i) => {
    const rgb = style?.getPropertyValue(`--chart-cat-${i + 1}`).trim()
    return rgb ? `rgb(${rgb})` : 'currentColor'
  })
}

export function useChartColors(): readonly string[] {
  const dark = useSyncExternalStore(subscribe, isDark, () => false)
  return useMemo(() => readColors(), [dark])
}
