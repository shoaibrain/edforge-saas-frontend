/**
 * TopBar: the phone's top bar (FS-7, R-45, DK-7; kit `phoneBar()`), as tall
 * as the safe area plus 52. It has no band: clear at rest, and the scroll
 * edge rises with the scroll as content passes under it (the shell's scroll
 * owner sets `--edge`). Once the large title is under it (`titled`), the
 * screen's name moves in, centred at 17 / 600. On a pushed screen it carries
 * "‹ {previous screen}" from the first frame, as a round glass button.
 *
 * `overlay` (root screens): the bar floats over the large title, which
 * scrolls under it. Otherwise (pushed screens) it holds its own height, so
 * the title never sits under it. A sticky list toolbar stuck under it joins
 * its glass, so the two read as one surface (L4). The phone bar carries no
 * search: search lives in the dock (DK-13).
 */
import { useRef, type MouseEvent, type ReactNode } from 'react'
import { ChevronLeft } from 'lucide-react'
import { useDockOwnsBack } from '@edforge/config/dock-place'
import type { AppPath } from '@edforge/config/back'
import { cn, focusRing } from '../../utils'
import { useShellScroll, useShellScrollPart } from '../../hooks/useShellScroll'

export interface TopBarBack {
  /** The previous screen's name ("Classes"), never just "Back". */
  label: string
  href?: AppPath
  onPress?: () => void
  /** Show the ‹ chevron. Off for "Cancel" on a focused screen. @default true */
  chevron?: boolean
}

export interface TopBarProps {
  /** The screen's name, shown once titled. Decorative: the page keeps its own h1. */
  title: string
  /** The large title is under the bar (or the screen has none): the bar carries the name. */
  titled: boolean
  back?: TopBarBack
  /** Float over the content (root screens). @default false */
  overlay?: boolean
  /** At most one control at the trailing edge: a round glass button, or you (the 36px avatar) inside a module. */
  trailing?: ReactNode
  /**
   * A list's line under the title once titled (kit `.pbar.pl-sub`): 15 / 600 over 12 / 500, the line in the tint when
   * narrowed; pressing it opens the list's Show sheet.
   */
  line?: { text: string; filtered: boolean; say: string; open: () => void } | null
  /** The shell's own glass over a page that draws its head: it gives way to a bar the page draws. */
  glass?: boolean
  className?: string
}

/** The bar's height: the safe area plus 52. Content below a sticky bar sticks at this offset. */
export const TOP_BAR_HEIGHT = 'calc(var(--safe-top) + 52px)'

// A 1fr | title | 1fr grid: the title is centred while it fits and otherwise moves over
// rather than run under the back button (#1264). The back button is capped so the title
// keeps room. The 36px pill reaches 44px with its ::after. Words on glass are text-primary; only the chevron takes the tint (DK-7).
const BACK = cn(
  'ef-glass-clear-control ef-press pointer-events-auto relative flex h-9 min-w-9 items-center justify-self-start rounded-full border-0 pe-3 ps-1 text-base font-medium leading-5 text-[rgb(var(--text-primary))] no-underline after:absolute after:-inset-[5px] after:content-[""]',
  focusRing,
)

/** The glass back pill, "‹ Students": the phone's top bar and a tablet's head (kit `.pback`). */
export function BackPill({ back, className }: { back: TopBarBack; className?: string }) {
  const chevron = back.chevron !== false
  const cls = cn(BACK, !chevron && 'ps-3', className)
  const content = (
    <>
      {chevron && <ChevronLeft aria-hidden="true" strokeWidth={2} className="h-6 w-6 flex-none stroke-2 text-[rgb(var(--tint))]" />}
      <span className="truncate">{back.label}</span>
    </>
  )
  if (back.href !== undefined) {
    const onClick = back.onPress
      ? (e: MouseEvent<HTMLAnchorElement>) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey) return
          e.preventDefault()
          back.onPress?.()
        }
      : undefined
    return (
      <a href={back.href} onClick={onClick} data-back-pill="" className={cls}>
        {content}
      </a>
    )
  }
  return (
    <button type="button" onClick={back.onPress} data-back-pill="" className={cls}>
      {content}
    </button>
  )
}

export function TopBar({ title, titled, back, overlay = false, trailing, line, glass, className }: TopBarProps) {
  const ref = useRef<HTMLDivElement>(null)
  useShellScrollPart('bar', ref)
  const look = useShellScroll((s) => s.barLook)
  const frost = useShellScroll((s) => s.barFrost)
  // While the dock leads with Back, the bar draws none of its own (design 2.0.2: Back moves into the dock).
  const dockBack = useDockOwnsBack()
  const shown = dockBack ? undefined : back
  return (
    <div
      ref={ref}
      data-top-bar=""
      data-glass-bar={glass ? '' : undefined}
      data-titled={titled ? 'true' : 'false'}
      className={cn(
        'ef-bar pointer-events-none sticky top-0 z-30 h-[calc(var(--safe-top)+52px)] flex-none',
        overlay && '-mb-[calc(var(--safe-top)+52px)]',
        look && `ef-look-${look}`,
        frost && 'ef-frost',
        className,
      )}
    >
      <div className="absolute inset-x-0 bottom-0 grid h-13 grid-cols-[minmax(max-content,1fr)_minmax(0,max-content)_minmax(max-content,1fr)] items-center gap-2 ps-[max(0.5rem,var(--safe-left))] pe-[max(0.75rem,var(--safe-right))]">
        {shown ? <BackPill back={shown} className={cn('z-10', titled ? 'max-w-[40vw]' : 'max-w-[60vw]')} /> : <span />}
        {line ? <span /> : null}
        {line ? (
          <button
            type="button"
            data-bar-title=""
            aria-haspopup="dialog"
            aria-label={line.say}
            tabIndex={titled ? 0 : -1}
            aria-hidden={titled ? undefined : true}
            onClick={line.open}
            className={cn(
              'absolute inset-0 flex min-w-0 flex-col items-center justify-center border-0 bg-transparent px-30 text-center',
              'transition-[opacity,translate] duration-[var(--duration-base)] ease-[var(--ease-out)] motion-reduce:transition-none',
              titled ? 'pointer-events-auto translate-y-0 opacity-100' : 'translate-y-1.5 opacity-0 motion-reduce:translate-y-0',
              focusRing,
            )}
          >
            <span className="max-w-full truncate text-phone-subhead font-semibold leading-4.5 text-[rgb(var(--text-primary))]">{title}</span>
            <span className={cn('max-w-full truncate text-xs font-medium leading-3.75 tabular-nums', line.filtered ? 'text-tint-ink' : 'text-[rgb(var(--text-secondary))]')}>{line.text}</span>
          </button>
        ) : (
          <span
            aria-hidden="true"
            data-bar-title=""
            className={cn(
              'min-w-0 truncate px-1 text-center text-phone-body font-semibold leading-5.5 text-[rgb(var(--text-primary))]',
              'transition-[opacity,translate] duration-[var(--duration-base)] ease-[var(--ease-out)] motion-reduce:transition-none',
              titled ? 'translate-y-0 opacity-100' : 'translate-y-1.5 opacity-0 motion-reduce:translate-y-0',
            )}
          >
            {title}
          </span>
        )}
        {trailing ? <span className="pointer-events-auto relative z-10 col-start-3 flex items-center justify-self-end">{trailing}</span> : <span />}
      </div>
    </div>
  )
}
