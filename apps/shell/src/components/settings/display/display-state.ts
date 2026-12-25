import { useSyncExternalStore } from 'react'
import { useThemeStore, type Contrast, type Glass, type Theme } from '../../../stores/theme.store'

const REDUCE_TRANSPARENCY = '(prefers-reduced-transparency: reduce)'

function subscribeReduce(listener: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {}
  const query = window.matchMedia(REDUCE_TRANSPARENCY)
  query.addEventListener?.('change', listener)
  return () => query.removeEventListener?.('change', listener)
}

function reducesTransparency(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(REDUCE_TRANSPARENCY).matches
}

export interface DisplayState {
  theme: Theme
  contrast: Contrast
  glass: Glass
  /** The theme drawn now: dark, and more contrast, whether chosen or followed from the device. */
  dark: boolean
  moreContrast: boolean
  reduceTransparency: boolean
  /** Glass stays Solid: the device asks for less transparency, or more contrast is on. */
  locked: boolean
}

export function useDisplayState(): DisplayState {
  const theme = useThemeStore((s) => s.theme)
  const contrast = useThemeStore((s) => s.contrast)
  const glass = useThemeStore((s) => s.glass)
  const dataTheme = useThemeStore((s) => s.dataTheme)
  const reduceTransparency = useSyncExternalStore(subscribeReduce, reducesTransparency, () => false)
  const moreContrast = dataTheme.endsWith('more-contrast')
  return { theme, contrast, glass, dark: dataTheme.startsWith('dark'), moreContrast, reduceTransparency, locked: reduceTransparency || moreContrast }
}

/** The Display row's value in words: "Automatic", "Dark, more contrast", "Light, tinted glass". */
export function displaySummary(d: DisplayState, t: (key: string) => string): string {
  const parts = [d.theme === 'system' ? t('account.automatic') : d.dark ? t('account.dark') : t('account.light')]
  if (d.contrast !== 'system' && d.moreContrast) parts.push(t('account.display.moreContrast'))
  if (!d.locked && d.glass !== 'clear') parts.push(t(d.glass === 'tinted' ? 'account.display.tintedGlass' : 'account.display.solidGlass'))
  return parts.join(', ')
}
