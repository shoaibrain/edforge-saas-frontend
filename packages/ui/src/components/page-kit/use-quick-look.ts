/**
 * useQuickLook — a list's rows wired to Quick look in the page (`?sel=`,
 * #790 S6-07). On tablet and desktop a row links to its own quick look and a
 * plain click toggles it (clicking the open row closes it); closing hands
 * focus back to the row's link. On a phone a row pushes the record.
 */
import { useCallback } from 'react'
import { useIsPhone } from '../../hooks/useBreakpoint'
import { searchHref } from '../data-table/row-href'

export interface UseQuickLookOptions {
  /** The open row (`?sel=`). */
  sel: string | undefined
  /** Write `?sel=` (undefined clears it), e.g. `useListUrlState`'s `select`. */
  onSelect: (id: string | undefined) => void
  /** The record's own page, pushed on a phone. */
  recordHref: (id: string) => string
  /** The app's navigation to an href (a phone row, the footer link). */
  onPush: (href: string) => void
}

export interface QuickLook {
  /** True while a row is open: pass it to `visibleFields` so the table keeps its key columns. */
  open: boolean
  isOpen: (id: string) => boolean
  /** A row's link: its quick look (or this page without `?sel=` for the open row); the record on a phone. */
  href: (id: string) => string
  /** A plain click on a row: toggles its quick look, or pushes the record on a phone. */
  onOpen: (id: string) => void
  /** Esc, ×: clears `?sel=` and hands focus back to the row. */
  close: () => void
  /** The footer link's props for QuickLookPanel `fullRecord`. */
  fullRecord: (id: string, label: string) => { href: string; label: string; onOpen: () => void }
}

/** Focus the row's link (RowLink sets `data-row-id`) once the list has drawn. */
function focusRow(id: string): void {
  if (typeof window === 'undefined') return
  window.requestAnimationFrame(() => {
    const safe = id.replace(/["\\]/g, '\\$&')
    const el = document.querySelector<HTMLElement>(`[data-row-id="${safe}"]`)
    el?.focus()
  })
}

export function useQuickLook({ sel, onSelect, recordHref, onPush }: UseQuickLookOptions): QuickLook {
  const isPhone = useIsPhone()
  const href = useCallback((id: string) => (isPhone ? recordHref(id) : searchHref({ sel: sel === id ? undefined : id })), [isPhone, recordHref, sel])
  const onOpen = useCallback(
    (id: string) => {
      if (isPhone) onPush(recordHref(id))
      else onSelect(sel === id ? undefined : id)
    },
    [isPhone, onPush, recordHref, onSelect, sel],
  )
  const close = useCallback(() => {
    if (!sel) return
    onSelect(undefined)
    focusRow(sel)
  }, [sel, onSelect])
  const fullRecord = useCallback((id: string, label: string) => ({ href: recordHref(id), label, onOpen: () => onPush(recordHref(id)) }), [recordHref, onPush])
  return { open: !!sel, isOpen: (id) => sel === id, href, onOpen, close, fullRecord }
}
