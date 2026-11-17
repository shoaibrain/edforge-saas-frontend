/**
 * useV2ChartColors — theme-reactive chart colours from the crayon box.
 *
 * Recharts takes colour strings, not CSS custom properties, so the values below
 * mirror the crayon and surface tokens in packages/theme/src/base.css. The theme
 * is read from the `.dark` class on <html>, the same switch the tokens use, so
 * every MFE gets the right palette whatever store it keeps its theme in.
 */

import { useMemo, useSyncExternalStore } from 'react'

const PALETTE = {
  light: {
    line: '#2f7d84',
    fill: 'rgba(47, 125, 132, 0.10)',
    threshold: 'rgba(206, 145, 51, 0.55)',
    grid: 'rgba(29, 53, 51, 0.08)',
    tick: '#5b6f6c',
    tooltipBg: '#ffffff',
    tooltipBorder: '#c9d8cf',
    pointBorder: '#ffffff',
    series: ['#2f7d84', '#486ad9', '#754fc5', '#ce9133', '#e5844d'],
  },
  dark: {
    line: '#4f9ea3',
    fill: 'rgba(79, 158, 163, 0.14)',
    threshold: 'rgba(209, 160, 82, 0.55)',
    grid: 'rgba(228, 237, 232, 0.07)',
    tick: '#93a69e',
    tooltipBg: '#22302c',
    tooltipBorder: '#2c3b37',
    pointBorder: '#1a2522',
    series: ['#4f9ea3', '#6f88e0', '#9479d6', '#d1a052', '#e08f62'],
  },
} as const

export type V2ChartColors = (typeof PALETTE)['light' | 'dark']

function subscribe(onChange: () => void) {
  if (typeof MutationObserver === 'undefined' || typeof document === 'undefined') return () => {}
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  return () => observer.disconnect()
}

const isDark = () => typeof document !== 'undefined' && document.documentElement.classList.contains('dark')

export function useV2ChartColors(): V2ChartColors {
  const dark = useSyncExternalStore(subscribe, isDark, () => false)
  return useMemo(() => PALETTE[dark ? 'dark' : 'light'], [dark])
}
