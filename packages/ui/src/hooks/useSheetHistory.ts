import { useEffect, useRef } from 'react'

/**
 * Android back (and the browser's back) closes an open sheet before it leaves
 * the page (#717 spec §10.5).
 *
 * While `open`, one history entry for the same URL is on top of the stack. A
 * back press pops it and calls `onClose`; closing the sheet any other way
 * removes the entry again, so the history never grows. The entry keeps the
 * router's own state fields, so the router sees the same location.
 */
export function useSheetHistory(open: boolean, onClose: () => void): void {
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!open || typeof window === 'undefined') return
    const key = `ef-sheet-${Math.random().toString(36).slice(2)}`
    const current = (window.history.state ?? {}) as Record<string, unknown>
    window.history.pushState({ ...current, efSheet: key }, '')

    let poppedByBack = false
    const onPop = () => {
      poppedByBack = true
      onCloseRef.current()
    }
    window.addEventListener('popstate', onPop)

    return () => {
      window.removeEventListener('popstate', onPop)
      const top = (window.history.state ?? {}) as Record<string, unknown>
      if (!poppedByBack && top.efSheet === key) window.history.back()
    }
  }, [open])
}
