import { useCallback, useEffect, useRef } from 'react'

/**
 * Android back (and the browser's back) closes an open sheet before it leaves
 * the page (#717 spec §10.5).
 *
 * While `open`, one history entry for the same URL is on top of the stack. A
 * back press pops it and calls `onClose`; closing the sheet any other way
 * removes the entry again, so the history never grows. The entry keeps the
 * router's own state fields, so the router sees the same location.
 *
 * Returns `leaveForNavigation`: a row that navigates away calls it, then
 * navigates with `replace`, so the destination takes over the sheet's entry
 * and closing skips `history.back()`. A late `back()` racing the navigation is
 * what sent the account sheet's rows to a module's 404 (SH-01, spec §11.1 a).
 */
export function useSheetHistory(open: boolean, onClose: () => void): () => void {
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const leavingRef = useRef(false)

  useEffect(() => {
    if (!open || typeof window === 'undefined') return
    leavingRef.current = false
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
      if (leavingRef.current) return
      const top = (window.history.state ?? {}) as Record<string, unknown>
      if (!poppedByBack && top.efSheet === key) window.history.back()
    }
  }, [open])

  return useCallback(() => {
    leavingRef.current = true
  }, [])
}
