import { useBreakpoint, useMediaQuery } from '@edforge/ui'

/**
 * Which chrome the shell draws (#711 §5) — exactly one navigation system each:
 * - phone-portrait: app bar + bottom tab bar
 * - phone-landscape: one 44px top bar with the tabs inline
 * - tablet: 68px icon rail
 * - desktop: 240px sidebar
 * Read synchronously on first render, so no frame shows the wrong chrome.
 */
export type ShellLayout = 'phone-portrait' | 'phone-landscape' | 'tablet' | 'desktop'

export function useShellLayout(): ShellLayout {
  const breakpoint = useBreakpoint()
  const shortViewport = useMediaQuery('(max-height: 500px) and (orientation: landscape)')
  if (breakpoint === 'phone') return shortViewport ? 'phone-landscape' : 'phone-portrait'
  return breakpoint
}
