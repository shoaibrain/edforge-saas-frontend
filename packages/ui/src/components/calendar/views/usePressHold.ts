import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react'

const HOLD = 500
const DRIFT = 10

/**
 * A tap does one thing; pressing and holding, a right click or the menu key
 * does the other. A hold that fires swallows the click that follows it.
 */
export function usePressHold(onTap: () => void, onHold: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const from = useRef({ x: 0, y: 0 })
  const held = useRef(false)
  const stop = () => clearTimeout(timer.current)
  useEffect(() => stop, [])
  return {
    onPointerDown: (event: PointerEvent) => {
      held.current = false
      if (event.button !== 0) return
      from.current = { x: event.clientX, y: event.clientY }
      stop()
      timer.current = setTimeout(() => {
        held.current = true
        onHold()
      }, HOLD)
    },
    onPointerMove: (event: PointerEvent) => {
      if (Math.hypot(event.clientX - from.current.x, event.clientY - from.current.y) > DRIFT) stop()
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onPointerLeave: stop,
    onContextMenu: (event: MouseEvent) => {
      event.preventDefault()
      stop()
      if (held.current) return
      held.current = true
      onHold()
    },
    onClick: (event: MouseEvent) => {
      const byPointer = event.detail > 0
      const wasHeld = held.current
      held.current = false
      if (!wasHeld || !byPointer) onTap()
    },
  }
}
