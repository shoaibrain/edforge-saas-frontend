import { useState } from 'react'

/**
 * Returns `value`, or — while `value` is null/undefined — the last non-null
 * value seen.
 *
 * For overlays driven by data rather than a boolean (`open={!!member}`):
 * when the data clears, the dialog's leave transition still needs something
 * to render, so it keeps showing the last record instead of blanking out
 * mid-animation.
 *
 * @example
 * const shown = useRetainedValue(member)
 * <Drawer open={!!member} …>{shown && <Profile member={shown} />}</Drawer>
 */
export function useRetainedValue<T>(value: T | null | undefined): T | null | undefined {
  const [last, setLast] = useState(value)
  // Adjust state during render (React's documented pattern for deriving
  // state from props) — no effect, so there is never a frame with stale data.
  if (value !== null && value !== undefined && value !== last) setLast(value)
  return value ?? last
}
