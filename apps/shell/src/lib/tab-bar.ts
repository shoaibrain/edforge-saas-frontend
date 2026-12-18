/**
 * The dock's timing and its scroll rule (#756 §4.3, §4.4), and the module a
 * place's route loads. Pure, so they are unit-tested.
 */

function pathOf(href: string): string {
  return href.split('?')[0]
}

/** The module remote a tab's route loads, for press-to-preload. */
export function remoteForPath(href: string): 'academics' | 'people' | 'finance' | null {
  const p = pathOf(href)
  if (p.startsWith('/academics')) return 'academics'
  if (p.startsWith('/people')) return 'people'
  if (p.startsWith('/finance')) return 'finance'
  return null
}

/** Press and hold opens the module switcher after this long. */
export const DOCK_HOLD_MS = 420
/** The dock ignores taps until the content has been still this long, so a tap that only stops a fling never lands on a tab. */
const DOCK_STILL_MS = 120
/** A tap on the dock counts only once the content has been still for DOCK_STILL_MS. */
export function dockTapAllowed(now: number, lastScrollAt: number): boolean {
  return now - lastScrollAt >= DOCK_STILL_MS
}
