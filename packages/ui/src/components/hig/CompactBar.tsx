/**
 * CompactBar — the phone's top bar (#756 §5, boards D3, L4, D7; R-45): as
 * tall as the safe area plus 44. It has no band: clear at rest, and the scroll
 * edge rises with the scroll as content passes under it (the shell's scroll
 * owner sets `--edge`). Once the large title is under it (`collapsed`), the
 * screen's name fades in, centred at 17 / 600, over 200 ms. On a pushed
 * screen it carries "‹ {previous screen}" from the first frame.
 *
 * `overlay` (root screens): the bar floats over the large title, which scrolls
 * under it. Otherwise (pushed screens) it holds its own height, so the title
 * never sits under it. A sticky list toolbar stuck under it joins its glass,
 * so the two read as one surface (L4).
 */
import { useRef, type MouseEvent, type ReactNode } from 'react'
import { ChevronLeft } from 'lucide-react'
import { cn, focusRingInset } from '../../utils'
import { useShellScroll, useShellScrollPart } from '../../hooks/useShellScroll'

export interface CompactBarBack {
  /** The previous screen's name ("Classes"), never just "Back". */
  label: string
  href?: string
  onPress?: () => void
  /** Show the ‹ chevron. Off for "Cancel" on a focused screen. @default true */
  chevron?: boolean
}

export interface CompactBarProps {
  /** The screen's name, shown once collapsed. Decorative: the page keeps its own h1. */
  title: string
  /** The large title is under the bar (or the screen has none): the bar carries the name. */
  collapsed: boolean
  back?: CompactBarBack
  /** Float over the content (root screens). @default false */
  overlay?: boolean
  /** At most one control at the trailing edge. */
  trailing?: ReactNode
  className?: string
}

/** The bar's height: the safe area plus 44. Content below a sticky bar sticks at this offset. */
export const COMPACT_BAR_HEIGHT = 'calc(var(--safe-top) + 44px)'

// The bar is a 1fr | title | 1fr grid: the title is centred while it fits and otherwise
// moves over rather than run under the back label, so "‹ Academics" and a long name
// both show on a 390 pt phone (#1264). The back label is capped so the title keeps room;
// with the title hidden at rest the label gets more (#1069, #1246). Words on the bar are
// tint-ink, never tint: tint drops under 4.5:1 over what scrolls under the edge (DK-7).
const BACK =
  'ef-press pointer-events-auto flex h-11 justify-self-start min-w-11 items-center gap-0.5 rounded-lg border-0 bg-transparent px-2 text-phone-body font-normal text-[rgb(var(--tint-ink))] no-underline'

export function CompactBar({ title, collapsed, back, overlay = false, trailing, className }: CompactBarProps) {
  const ref = useRef<HTMLDivElement>(null)
  useShellScrollPart('bar', ref)
  const look = useShellScroll((s) => s.barLook)
  const frost = useShellScroll((s) => s.barFrost)
  const onBack = back?.onPress
    ? (e: MouseEvent<HTMLAnchorElement>) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return
        e.preventDefault()
        back.onPress?.()
      }
    : undefined
  const chevron = back?.chevron !== false
  const backContent = back && (
    <>
      {chevron && <ChevronLeft aria-hidden="true" strokeWidth={2.4} className="h-5.5 w-5.5 flex-none" />}
      <span className="truncate">{back.label}</span>
    </>
  )

  return (
    <div
      ref={ref}
      data-compact-bar=""
      data-collapsed={collapsed ? 'true' : 'false'}
      className={cn(
        'ef-bar pointer-events-none sticky top-0 z-30 h-[calc(var(--safe-top)+44px)] flex-none',
        overlay && '-mb-[calc(var(--safe-top)+44px)]',
        look && `ef-look-${look}`,
        frost && 'ef-frost',
        className,
      )}
    >
      <div className="absolute inset-x-0 bottom-0 grid h-11 grid-cols-[minmax(max-content,1fr)_minmax(0,max-content)_minmax(max-content,1fr)] items-center ps-[max(0.5rem,var(--safe-left))] pe-[max(0.5rem,var(--safe-right))]">
        {back ? (
          back.href !== undefined ? (
            <a href={back.href} onClick={onBack} className={cn(BACK, collapsed ? 'max-w-[40vw]' : 'max-w-[60vw]', !chevron && 'ps-3', focusRingInset)}>
              {backContent}
            </a>
          ) : (
            <button type="button" onClick={back.onPress} className={cn(BACK, collapsed ? 'max-w-[40vw]' : 'max-w-[60vw]', !chevron && 'ps-3', focusRingInset)}>
              {backContent}
            </button>
          )
        ) : (
          <span />
        )}
        <span
          aria-hidden="true"
          data-bar-title=""
          className={cn(
            'min-w-0 truncate px-1 text-center text-phone-body font-semibold leading-5.5 text-[rgb(var(--text-primary))]',
            'transition-opacity duration-200 ease-out motion-reduce:transition-none',
            collapsed ? 'opacity-100' : 'opacity-0',
          )}
        >
          {title}
        </span>
        {trailing ? <span className="pointer-events-auto flex items-center justify-self-end">{trailing}</span> : <span />}
      </div>
    </div>
  )
}
