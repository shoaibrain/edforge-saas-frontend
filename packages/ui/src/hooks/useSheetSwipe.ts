import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'

/*
 * The kit's sheet drag (kit shell.js drag(), design 2.0.1): the sheet follows the
 * finger from the grabber or the header, the scrim fades with it, and on release it
 * closes past a third of its height or on a flick faster than 0.6 px/ms on average.
 * Otherwise it springs back over duration-slow with ease-sheet. A close slides on from
 * the finger to 110% over 220ms ease-in, and the sheet leaves only when that ends.
 */

/** Average downward speed (px/ms, whole drag) that closes the sheet at any distance. */
const SWIPE_DISMISS_VELOCITY = 0.6
/** Distance for a sheet that can't be measured (height 0). */
const UNMEASURED_DISTANCE = 120

const SNAP_BACK = 'transform var(--duration-slow) var(--ease-sheet)'
const CLOSE_MS = 220
const CLOSE_OUT = `transform ${CLOSE_MS}ms var(--ease-in)`

/**
 * Pure decision: does a release at this drag state close the sheet?
 * `velocity` is the drag's average speed, distance over time since the press.
 * Exported for unit tests.
 */
export function shouldDismissSwipe(dy: number, velocity: number, sheetHeight: number): boolean {
  if (dy <= 0) return false
  const distance = sheetHeight > 0 ? sheetHeight / 3 : UNMEASURED_DISTANCE
  return dy > distance || velocity > SWIPE_DISMISS_VELOCITY
}

interface DragState {
  pointerId: number
  startY: number
  startT: number
}

/**
 * Swipe-down-to-close for a bottom sheet. Spread the returned handlers on the
 * grab zone (handle + header) only, never the scrolling body, so content
 * scrolling and form inputs are never hijacked. Disabled entirely when
 * `enabled` is false (closeDisabled, or prefers-reduced-motion).
 */
export function useSheetSwipe(
  panelRef: RefObject<HTMLElement | null>,
  { enabled, onDismiss, scrimRef }: { enabled: boolean; onDismiss: () => void; scrimRef?: RefObject<HTMLElement | null> },
) {
  const drag = useRef<DragState | null>(null)
  const leaving = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (leaving.current) clearTimeout(leaving.current) }, [])

  const setPanel = useCallback(
    (transform: string, transition: string) => {
      const el = panelRef.current
      if (!el) return
      el.style.transition = transition
      el.style.transform = transform
    },
    [panelRef],
  )
  const setScrim = useCallback(
    (opacity: string, transition = '') => {
      const el = scrimRef?.current
      if (!el) return
      el.style.transition = transition
      el.style.opacity = opacity
    },
    [scrimRef],
  )

  const onPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (!enabled || leaving.current || (e.pointerType === 'mouse' && e.button !== 0)) return
      // Let buttons inside the header (close X) keep their own click.
      if ((e.target as HTMLElement).closest('button, a, input, select, textarea')) return
      drag.current = { pointerId: e.pointerId, startY: e.clientY, startT: e.timeStamp }
      e.currentTarget.setPointerCapture?.(e.pointerId)
    },
    [enabled],
  )

  const onPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      const d = drag.current
      if (!d || e.pointerId !== d.pointerId) return
      const dy = Math.max(0, e.clientY - d.startY)
      setPanel(`translateY(${dy}px)`, 'none')
      const height = panelRef.current?.offsetHeight ?? 0
      if (height > 0) setScrim(String(Math.max(0, 1 - dy / height)))
    },
    [panelRef, setPanel, setScrim],
  )

  const finish = useCallback(
    (e: ReactPointerEvent<HTMLElement>, cancelled: boolean) => {
      const d = drag.current
      if (!d || e.pointerId !== d.pointerId) return
      drag.current = null
      e.currentTarget.releasePointerCapture?.(e.pointerId)
      const dy = Math.max(0, e.clientY - d.startY)
      const velocity = dy / Math.max(1, e.timeStamp - d.startT)
      const height = panelRef.current?.offsetHeight ?? 0
      if (!cancelled && shouldDismissSwipe(dy, velocity, height)) {
        setPanel('translateY(110%)', CLOSE_OUT)
        setScrim('0', 'opacity var(--duration-fast)')
        leaving.current = setTimeout(() => {
          leaving.current = null
          onDismiss()
        }, CLOSE_MS)
      } else {
        setPanel('', dy > 0 ? SNAP_BACK : '')
        setScrim('', dy > 0 ? 'opacity var(--duration-fast)' : '')
      }
    },
    [panelRef, onDismiss, setPanel, setScrim],
  )

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: (e: ReactPointerEvent<HTMLElement>) => finish(e, false),
    onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => finish(e, true),
  }
}
