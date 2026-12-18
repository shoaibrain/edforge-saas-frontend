/**
 * Virtual rows (FS-15, DT-3): a long list draws only the rows near the
 * screen, so 2,412 students scroll like 40. Rows keep a minimum height and
 * are measured, so a Nepali name that wraps still lines up (T-4). The list
 * scrolls with the page: the virtualizer reads the page's own scroll
 * container (or the window), offset by where the list starts in it.
 *
 * Short lists draw every row (fewer than `VIRTUAL_FROM`), which keeps them
 * plain for find-in-page and print.
 */
import { useLayoutEffect, useState, type RefObject } from 'react'
import { useVirtualizer, useWindowVirtualizer, type Virtualizer } from '@tanstack/react-virtual'
import { scrollContainerOf } from '../../hooks/useScrolledPast'

/** From this many rows the list draws only what is near the screen. */
export const VIRTUAL_FROM = 60

export interface VirtualRowsOptions {
  count: number
  /** The first estimate of an entry's height; entries are measured once drawn. */
  estimate: (index: number) => number
  /** The element the list starts at (the tbody, the cards, the phone list). */
  anchor: RefObject<HTMLElement | null>
  enabled: boolean
  /** Rows drawn beyond each edge of the screen. @default 8 */
  overscan?: number
}

export type VirtualRows = Virtualizer<HTMLElement, Element> | Virtualizer<Window, Element>

/** Where the scroller is: an element, the window (null), or not looked for yet (undefined). */
type Scroller = HTMLElement | null | undefined

export function useVirtualRows({ count, estimate, anchor, enabled, overscan = 8 }: VirtualRowsOptions): VirtualRows | null {
  const [scroller, setScroller] = useState<Scroller>(undefined)
  const [margin, setMargin] = useState(0)

  useLayoutEffect(() => {
    const el = anchor.current
    if (!enabled || !el) return
    const sc = scrollContainerOf(el)
    if (sc !== scroller) setScroller(sc)
    const top = sc ? el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop : el.getBoundingClientRect().top + window.scrollY
    if (Math.abs(top - margin) > 0.5) setMargin(top)
  })

  const inElement = useVirtualizer<HTMLElement, Element>({
    count,
    getScrollElement: () => scroller ?? null,
    estimateSize: estimate,
    overscan,
    scrollMargin: margin,
    enabled: enabled && !!scroller,
  })
  const inWindow = useWindowVirtualizer({
    count,
    estimateSize: estimate,
    overscan,
    scrollMargin: margin,
    enabled: enabled && scroller === null,
  })
  if (!enabled || scroller === undefined) return null
  return scroller ? inElement : inWindow
}

/** The space before the first drawn entry and after the last, for spacer rows. */
export function virtualPads(v: VirtualRows): { before: number; after: number } {
  const items = v.getVirtualItems()
  if (items.length === 0) return { before: 0, after: 0 }
  const margin = v.options.scrollMargin
  return {
    before: Math.max(0, items[0]!.start - margin),
    after: Math.max(0, v.getTotalSize() - (items[items.length - 1]!.end - margin)),
  }
}
