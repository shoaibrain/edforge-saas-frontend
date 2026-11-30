import { useCallback, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'

/** Drag distance (px) past which releasing dismisses the sheet. */
export const SWIPE_DISMISS_DISTANCE = 120
/** Fraction of the sheet's height that also counts as "far enough". */
export const SWIPE_DISMISS_FRACTION = 0.25
/** Downward fling speed (px/ms) that dismisses regardless of distance. */
export const SWIPE_DISMISS_VELOCITY = 0.5

const SNAP_BACK = 'transform 200ms cubic-bezier(0.32, 0.72, 0, 1)'
const FLING_OUT = 'transform 180ms cubic-bezier(0.4, 0, 1, 1)'

/**
 * Pure decision: does a release at this drag state dismiss the sheet?
 * Exported for unit tests.
 */
export function shouldDismissSwipe(dy: number, velocity: number, sheetHeight: number): boolean {
  if (dy <= 0) return false
  // An unmeasurable sheet (height 0) falls back to the fixed distance.
  const distance =
    sheetHeight > 0
      ? Math.min(SWIPE_DISMISS_DISTANCE, sheetHeight * SWIPE_DISMISS_FRACTION)
      : SWIPE_DISMISS_DISTANCE
  return dy >= distance || velocity >= SWIPE_DISMISS_VELOCITY
}

interface DragState {
  pointerId: number
  startY: number
  lastY: number
  lastT: number
  velocity: number
}

/**
 * Swipe-down-to-dismiss for a bottom sheet. Spread the returned handlers on
 * the grab zone (handle + header) only — never the scrolling body — so
 * content scrolling and form inputs are never hijacked.
 *
 * The panel follows the finger via an inline transform (upward drags are
 * clamped to 0). On release it either flings out and calls `onDismiss`, or
 * snaps back. Disabled entirely when `enabled` is false (closeDisabled, or
 * prefers-reduced-motion).
 */
export function useSheetSwipe(
  panelRef: RefObject<HTMLElement | null>,
  { enabled, onDismiss }: { enabled: boolean; onDismiss: () => void },
) {
  const drag = useRef<DragState | null>(null)

  const setPanel = useCallback(
    (transform: string, transition: string) => {
      const el = panelRef.current
      if (!el) return
      el.style.transition = transition
      el.style.transform = transform
    },
    [panelRef],
  )

  const onPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (!enabled || (e.pointerType === 'mouse' && e.button !== 0)) return
      // Let buttons inside the header (close X) keep their own click.
      if ((e.target as HTMLElement).closest('button, a, input, select, textarea')) return
      drag.current = {
        pointerId: e.pointerId,
        startY: e.clientY,
        lastY: e.clientY,
        lastT: performance.now(),
        velocity: 0,
      }
      e.currentTarget.setPointerCapture?.(e.pointerId)
    },
    [enabled],
  )

  const onPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      const d = drag.current
      if (!d || e.pointerId !== d.pointerId) return
      const now = performance.now()
      const dt = now - d.lastT
      if (dt > 0) d.velocity = (e.clientY - d.lastY) / dt
      d.lastY = e.clientY
      d.lastT = now
      const dy = Math.max(0, e.clientY - d.startY)
      setPanel(`translateY(${dy}px)`, 'none')
    },
    [setPanel],
  )

  const finish = useCallback(
    (e: ReactPointerEvent<HTMLElement>, cancelled: boolean) => {
      const d = drag.current
      if (!d || e.pointerId !== d.pointerId) return
      drag.current = null
      e.currentTarget.releasePointerCapture?.(e.pointerId)
      const dy = Math.max(0, e.clientY - d.startY)
      const height = panelRef.current?.getBoundingClientRect().height ?? 0
      if (!cancelled && shouldDismissSwipe(dy, d.velocity, height)) {
        // Fling to the same place the leave transition ends, so handing over
        // to Headless UI's unmount shows no jump.
        setPanel('translateY(100%)', FLING_OUT)
        onDismiss()
      } else if (dy > 0) {
        setPanel('', SNAP_BACK)
      } else {
        setPanel('', '')
      }
    },
    [panelRef, onDismiss, setPanel],
  )

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: (e: ReactPointerEvent<HTMLElement>) => finish(e, false),
    onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => finish(e, true),
  }
}
