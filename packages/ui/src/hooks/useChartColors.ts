/**
 * useChartColors — the six categorical chart colours (`--chart-cat-1..6`,
 * #717 F0b) resolved to `rgb(r g b)` strings for SVG attributes, re-read when
 * the theme on <html> (`data-theme`, one of four) changes.
 */

import { useMemo, useSyncExternalStore } from 'react'

const COUNT = 6

function subscribe(onChange: () => void) {
  if (typeof MutationObserver === 'undefined' || typeof document === 'undefined') return () => {}
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] })
  return () => observer.disconnect()
}

/** The theme on <html> (FS-4): one of the four, so a contrast change re-reads the colours too. */
const currentTheme = () => {
  if (typeof document === 'undefined') return 'light'
  const root = document.documentElement
  return root.dataset.theme ?? (root.classList.contains('dark') ? 'dark' : 'light')
}

function readColors(): readonly string[] {
  const style = typeof document === 'undefined' ? null : getComputedStyle(document.documentElement)
  return Array.from({ length: COUNT }, (_, i) => {
    const rgb = style?.getPropertyValue(`--chart-cat-${i + 1}`).trim()
    return rgb ? `rgb(${rgb})` : 'currentColor'
  })
}

export function useChartColors(): readonly string[] {
  const theme = useSyncExternalStore(subscribe, currentTheme, () => 'light')
  // `theme` is the trigger: the colours are read from CSS variables that change with it.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => readColors(), [theme])
}
