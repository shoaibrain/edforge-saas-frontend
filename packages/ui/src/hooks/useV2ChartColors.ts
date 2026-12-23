/**
 * useV2ChartColors — theme-reactive chart colours read from the theme tokens.
 *
 * Recharts writes colours into SVG attributes, where `var()` is not reliable,
 * so the hook resolves the live token values (packages/theme/src/base.css) and
 * re-reads them when the theme on <html> (`data-theme`) changes. Series 1 is the brand
 * tint; there are no hex copies to drift from the tokens.
 */

import { useState, useSyncExternalStore } from 'react'

export interface V2ChartColors {
  line: string
  fill: string
  threshold: string
  grid: string
  tick: string
  tooltipBg: string
  tooltipBorder: string
  pointBorder: string
  series: readonly string[]
}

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

function readPalette(): V2ChartColors {
  const style = typeof document === 'undefined' ? null : getComputedStyle(document.documentElement)
  const color = (token: string, alpha?: number) => {
    const rgb = style?.getPropertyValue(`--${token}`).trim()
    if (!rgb) return 'currentColor'
    return alpha === undefined ? `rgb(${rgb})` : `rgb(${rgb} / ${alpha})`
  }
  return {
    line: color('tint'),
    fill: color('tint', 0.12),
    threshold: color('state-warning-border', 0.55),
    grid: color('text-primary', 0.08),
    tick: color('text-tertiary'),
    tooltipBg: color('background-elevated'),
    tooltipBorder: color('border-primary', 0.35),
    pointBorder: color('background-secondary'),
    series: [
      color('tint'),
      color('crayon-blue'),
      color('crayon-violet'),
      color('crayon-gold'),
      color('crayon-orange'),
    ],
  }
}

export function useV2ChartColors(): V2ChartColors {
  const theme = useSyncExternalStore(subscribe, currentTheme, () => 'light')
  // The palette lives in CSS variables, not in React: read it again when the theme changes.
  const [read, setRead] = useState(() => ({ theme, palette: readPalette() }))
  if (read.theme === theme) return read.palette
  const next = { theme, palette: readPalette() }
  setRead(next)
  return next.palette
}
