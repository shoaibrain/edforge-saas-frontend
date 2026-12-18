import { useIsPhone, useMediaQuery } from '@edforge/ui'

/** A touch screen without hover: an iPad or an Android tablet, whatever its width. */
const TOUCH_QUERY = '(hover: none) and (pointer: coarse)'

/**
 * A tablet held in the hand (D-16, FS-6): wider than a phone, and touch is
 * its primary pointer. It gets the dock and the iPad head instead of the rail
 * or the sidebar; a tablet driven by a trackpad or mouse keeps those.
 */
export function useTouchWide(): boolean {
  const phone = useIsPhone()
  const touch = useMediaQuery(TOUCH_QUERY)
  return !phone && touch
}
