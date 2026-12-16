/**
 * CompactBar — the phone's top bar (#756 §5, boards D3, L4, D7): as tall as
 * the safe area plus 44. It is transparent at rest; once the page scrolls past
 * 28 it fills with glass and a 0.5px edge, and the screen's name fades in,
 * centred at 17 / 600, over 200 ms. On a pushed screen it carries
 * "‹ {previous screen}" from the first frame.
 *
 * `overlay` (root screens): the bar floats over the large title, which scrolls
 * under it. Otherwise (pushed screens) it holds its own height, so the title
 * never sits under it. Over a sticky list toolbar the bar drops its hairline
 * and the toolbar carries it, so the two read as one surface (L4).
 */
import type { MouseEvent, ReactNode } from 'react'
import { ChevronLeft } from 'lucide-react'
import { cn, focusRingInset } from '../../utils'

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
  collapsed: boolean
  back?: CompactBarBack
  /** Float over the content (root screens). @default false */
  overlay?: boolean
  /** Draw the 0.5px edge when collapsed. Off above a sticky toolbar. @default true */
  hairline?: boolean
  /** At most one control at the trailing edge. */
  trailing?: ReactNode
  className?: string
}

/** The bar's height: the safe area plus 44. Content below a sticky bar sticks at this offset. */
export const COMPACT_BAR_HEIGHT = 'calc(var(--safe-top) + 44px)'

// Capped at the title's inset (30vw: room for "‹ Academics" on a 390 pt phone) while the title shows, so a long back label truncates instead of running under it (#1069);
// with the title hidden the label has the room it needs ("Academics", not "Aca…", #1246).
const BACK =
  'pointer-events-auto flex h-11 min-w-11 items-center gap-0.5 rounded-lg border-0 bg-transparent px-2 text-phone-body font-normal text-[rgb(var(--tint))] no-underline'

export function CompactBar({ title, collapsed, back, overlay = false, hairline = true, trailing, className }: CompactBarProps) {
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
      data-compact-bar=""
      data-collapsed={collapsed ? 'true' : 'false'}
      className={cn(
        'pointer-events-none sticky top-0 z-30 h-[calc(var(--safe-top)+44px)] flex-none',
        'transition-[background-color,box-shadow] duration-200 ease-out motion-reduce:transition-none',
        overlay && '-mb-[calc(var(--safe-top)+44px)]',
        collapsed && 'ef-glass',
        collapsed && hairline && 'ef-glass-hairline',
        className,
      )}
    >
      <div className="absolute inset-x-0 bottom-0 flex h-11 items-center ps-[max(0.5rem,var(--safe-left))] pe-[max(0.5rem,var(--safe-right))]">
        {back &&
          (back.href !== undefined ? (
            <a href={back.href} onClick={onBack} className={cn(BACK, collapsed ? 'max-w-[30vw]' : 'max-w-[60vw]', !chevron && 'ps-3', focusRingInset)}>
              {backContent}
            </a>
          ) : (
            <button type="button" onClick={back.onPress} className={cn(BACK, collapsed ? 'max-w-[30vw]' : 'max-w-[60vw]', !chevron && 'ps-3', focusRingInset)}>
              {backContent}
            </button>
          ))}
        <span
          aria-hidden="true"
          className={cn(
            'absolute inset-x-[30vw] bottom-2.75 truncate text-center text-phone-body font-semibold leading-5.5 text-[rgb(var(--text-primary))]',
            'transition-opacity duration-200 ease-out motion-reduce:transition-none',
            collapsed ? 'opacity-100' : 'opacity-0',
          )}
        >
          {title}
        </span>
        {trailing && <span className="pointer-events-auto ms-auto flex flex-none items-center">{trailing}</span>}
      </div>
    </div>
  )
}
