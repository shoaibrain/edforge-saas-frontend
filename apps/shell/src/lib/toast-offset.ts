/**
 * Where the shell's one toaster puts its toasts on a phone held upright
 * (spec #756 §5, spike SH-6): above the dock or a screen's bottom bar (a Save
 * bar, the mark-entry toolbar), never over them, so a toast never blocks
 * "Save". Measured from the chrome on screen rather than per screen: the dock
 * marks itself `data-dock`, and MobilePageFrame wraps its bottom bar in
 * `data-bottom-bar`.
 */

/** The bottom chrome toasts must clear. */
export const BOTTOM_CHROME = '[data-dock], [data-bottom-bar]'

/** Space between a toast and the chrome under it. */
export const TOAST_GAP = 16

/**
 * Before the first measure: the dock's lift (28px, or the home indicator's
 * inset when taller), its tallest item (58px) and the gap.
 */
export const TOAST_BOTTOM_FALLBACK = 'calc(max(28px, var(--safe-bottom)) + 74px)'

/** Neither dock nor bar on screen: clear the home indicator. */
export const TOAST_BOTTOM_BARE = 'max(16px, var(--safe-bottom))'

/**
 * The toaster's bottom offset in px that keeps toasts `gap` above the highest
 * top of the chrome on screen; null when none shows.
 */
export function toastBottom(viewportHeight: number, tops: readonly number[], gap = TOAST_GAP): number | null {
  const shown = tops.filter((top) => Number.isFinite(top) && top < viewportHeight)
  if (shown.length === 0) return null
  return Math.ceil(viewportHeight - Math.min(...shown) + gap)
}

/** The tops of the bottom chrome on screen. A `display: contents` marker has no box, so its children's count. */
export function chromeTops(root: ParentNode = document): number[] {
  const tops: number[] = []
  root.querySelectorAll<HTMLElement>(BOTTOM_CHROME).forEach((el) => {
    const boxes = el.getClientRects().length > 0 ? [el.getBoundingClientRect()] : Array.from(el.children, (child) => child.getBoundingClientRect())
    for (const box of boxes) if (box.height > 0) tops.push(box.top)
  })
  return tops
}
