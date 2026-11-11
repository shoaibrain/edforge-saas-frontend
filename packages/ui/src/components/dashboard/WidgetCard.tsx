/**
 * ⑤ WidgetCard + WidgetGrid — the dashboard section-card recipe.
 *
 * One config-driven card that every dashboard block composes, so there are no
 * bespoke per-widget cards. `WidgetGrid` lays out a 12-column grid; each
 * `WidgetCard` spans `span` columns (collapsing to full width below `md`).
 *
 * Rules (from the handoff):
 * - Header: title (+ optional animated icon) and subtitle on the left; exactly
 *   ONE of `metric` (a quiet stat) or `link` (a "View all →") on the right.
 * - States are first-class: `loading` → shimmer skeleton; `empty` → centered
 *   icon + title (+ optional subtitle). No blank cards.
 * - `children` is the one required body slot; `footer` is optional.
 *
 * Phones (<640px): cards stack full-width by default. `WidgetGrid
 * phoneLayout="rail"` instead lays them out as a horizontally swipeable rail
 * (one card plus a peek of the next, scroll-snap) with pager dots. Empty
 * states shrink to a compact row.
 */
import { Children, useCallback, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, Inbox } from 'lucide-react'
import { AnimatedIcon, type IconName } from '../motion'
import { cn, focusRing } from '../../utils'
import { useIsPhone } from '../../hooks/useBreakpoint'

export type WidgetSpan = 3 | 4 | 5 | 6 | 7 | 8 | 12
export type WidgetState = 'ready' | 'loading' | 'empty'

interface WidgetCardBase {
  title: string
  iconSignature?: IconName
  subtitle?: string
  /** Columns on the 12-col grid (default 12). */
  span?: WidgetSpan
  state?: WidgetState
  empty?: { iconSignature?: IconName; title: string; subtitle?: string }
  /** The one required body slot. */
  children: ReactNode
  footer?: ReactNode
  className?: string
}

// Exactly one header-right affordance: a quiet metric OR a link (never both).
type WidgetRight =
  | { metric?: string; link?: never }
  | { link?: { label: string; href: string }; metric?: never }

export type WidgetCardProps = WidgetCardBase & WidgetRight

// Static so Tailwind's JIT sees the literal classes. Base is full-width on
// mobile; the md: override applies the configured span.
const SPAN_CLASS: Record<WidgetSpan, string> = {
  3: 'md:col-span-3',
  4: 'md:col-span-4',
  5: 'md:col-span-5',
  6: 'md:col-span-6',
  7: 'md:col-span-7',
  8: 'md:col-span-8',
  12: 'md:col-span-12',
}

export interface WidgetGridLabels {
  /** Accessible name of the phone rail (a labelled carousel group). Default "Widgets". */
  rail?: string
  /** Pager dot label. Default "Show card {index} of {count}". */
  goTo?: (index: number, count: number) => string
}

export function WidgetGrid({
  children,
  className,
  phoneLayout = 'stack',
  labels,
}: {
  children: ReactNode
  className?: string
  /** `rail`: a swipeable card rail below 640px instead of a vertical stack. */
  phoneLayout?: 'stack' | 'rail'
  labels?: WidgetGridLabels
}) {
  const isPhone = useIsPhone()
  if (phoneLayout === 'rail' && isPhone) {
    return (
      <WidgetRail className={className} labels={labels}>
        {children}
      </WidgetRail>
    )
  }
  return <div className={cn('grid grid-cols-12 gap-4', className)}>{children}</div>
}

/**
 * Phone rail: cards at 86% width so the next one peeks in, snap to start,
 * bleed to the screen edge (the parent pads 16px on phones). Pager dots
 * track the scroll position and jump to a card.
 */
function WidgetRail({
  children,
  className,
  labels,
}: {
  children: ReactNode
  className?: string
  labels?: WidgetGridLabels
}) {
  const items = Children.toArray(children)
  const count = items.length
  const scrollerRef = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)
  const goTo = labels?.goTo ?? ((index: number, total: number) => `Show card ${index} of ${total}`)

  const handleScroll = useCallback(() => {
    const el = scrollerRef.current
    if (!el || count < 2) return
    const cards = Array.from(el.children) as HTMLElement[]
    const start = el.getBoundingClientRect().left
    let best = 0
    let bestDist = Infinity
    cards.forEach((card, i) => {
      const dist = Math.abs(card.getBoundingClientRect().left - start - 16)
      if (dist < bestDist) {
        bestDist = dist
        best = i
      }
    })
    setActive(best)
  }, [count])

  const scrollToCard = (index: number) => {
    const card = scrollerRef.current?.children[index] as HTMLElement | undefined
    card?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest', inline: 'start' })
    setActive(index)
  }

  return (
    <div className={cn('flex flex-col gap-2.5', className)} data-widget-rail="">
      <div
        ref={scrollerRef}
        role="group"
        aria-roledescription="carousel"
        aria-label={labels?.rail ?? 'Widgets'}
        onScroll={handleScroll}
        className={cn(
          // items-start: each card keeps its own height, so a compact empty
          // card isn't stretched to the tallest one.
          '-mx-4 flex items-start gap-3 overflow-x-auto px-4 scroll-px-4 snap-x snap-mandatory',
          '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
          // Cards: 86% wide so the next one peeks in.
          '[&>*]:w-[86%] [&>*]:flex-shrink-0 [&>*]:snap-start',
        )}
      >
        {items}
      </div>
      {count > 1 && (
        <div className="flex items-center justify-center gap-1.5" data-widget-rail-dots="">
          {items.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={goTo(i + 1, count)}
              aria-current={i === active ? 'true' : undefined}
              onClick={() => scrollToCard(i)}
              className={cn(
                // 24px hit target around a small dot.
                'grid h-6 w-6 place-items-center rounded-full',
                focusRing,
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'block h-1.5 rounded-full transition-all duration-[var(--motion-duration-fast)] motion-reduce:transition-none',
                  i === active
                    ? 'w-4 bg-[rgb(var(--action-primary-bg))]'
                    : 'w-1.5 bg-[rgb(var(--border-primary))]',
                )}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function WidgetCard({
  title,
  iconSignature,
  subtitle,
  span = 12,
  state = 'ready',
  empty,
  children,
  footer,
  className,
  ...right
}: WidgetCardProps) {
  const { metric, link } = right as { metric?: string; link?: { label: string; href: string } }

  let body: ReactNode
  if (state === 'loading') {
    body = <div className="h-32 w-full animate-pulse rounded-lg bg-[rgb(var(--background-tertiary))]" />
  } else if (state === 'empty') {
    body = (
      <div className="flex min-h-32 flex-col items-center justify-center gap-2 py-6 text-center max-sm:min-h-0 max-sm:py-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-tertiary))]">
          <AnimatedIcon name={empty?.iconSignature} icon={Inbox} size={20} applyAccent={false} />
        </span>
        <div className="text-sm font-medium text-[rgb(var(--text-secondary))]">
          {empty?.title ?? 'Nothing here yet'}
        </div>
        {empty?.subtitle ? (
          <div className="text-xs text-[rgb(var(--text-tertiary))]">{empty.subtitle}</div>
        ) : null}
      </div>
    )
  } else {
    body = children
  }

  return (
    <section
      className={cn(
        'col-span-12 flex flex-col rounded-xl border border-[rgb(var(--border-primary)/0.35)]',
        'bg-[rgb(var(--background-secondary))] shadow-[0_1px_3px_0_rgb(0_0_0/0.06)]',
        SPAN_CLASS[span],
        className,
      )}
    >
      <header className="flex items-start justify-between gap-3 px-4 pt-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold text-[rgb(var(--text-primary))]">
            {iconSignature ? (
              <span className="text-[rgb(var(--text-secondary))]">
                <AnimatedIcon name={iconSignature} size={17} applyAccent={false} />
              </span>
            ) : null}
            <span className="truncate">{title}</span>
          </div>
          {subtitle ? (
            <div className="mt-0.5 truncate text-xs text-[rgb(var(--text-tertiary))]">{subtitle}</div>
          ) : null}
        </div>
        <div className="shrink-0">
          {link ? (
            <a
              href={link.href}
              className="inline-flex items-center gap-1 text-xs font-medium text-[rgb(var(--text-secondary))] transition-colors hover:text-[rgb(var(--text-primary))]"
            >
              {link.label}
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            </a>
          ) : metric ? (
            <span className="whitespace-nowrap text-xs font-semibold tabular-nums text-[rgb(var(--text-secondary))]">
              {metric}
            </span>
          ) : null}
        </div>
      </header>

      <div className="px-4 py-4">{body}</div>

      {footer ? (
        <div className="mt-auto border-t border-[rgb(var(--border-primary)/0.25)] px-4 py-2.5 text-sm">
          {footer}
        </div>
      ) : null}
    </section>
  )
}
