/**
 * TodayCard — the light moment card at the top of every staff Home
 * (#717 spec §10.2, §11.19 K-3): the area's soft surface, the headline in the
 * area's ink, an area tile beside the eyebrow, the ring or sparkline in the
 * area colour, and at most one action as a filled tint button. On a phone on
 * its side the card stays within half the screen's height (TD-12).
 *
 * With `variant`, it is a card in the phone Today row (#756 §6.1, board T1):
 * 280 × 212, radius 26, a 32px chip and the label, the figure at 32 / 38, a
 * caption always two lines high, and a 44px pill button. `brand` is the lead
 * card on the brand gradient with white text and a white button; a crayon is
 * its soft fill and ink, a crayon chip and a cell-coloured button. Put the
 * cards in a TodayCardRow, which snaps and shows the page dots.
 */
import { Children, useEffect, useRef, useState, type ElementType, type MouseEvent, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn, focusRing } from '../../utils'
import { AvatarStack, type AvatarStackProps } from './AvatarStack'
import { CRAYON_FILL, CRAYON_INK, CRAYON_SURFACE, type AreaTone, type CrayonHue } from './tones'

export interface TodayCardAction {
  label: string
  href?: string
  onPress?: () => void
  icon?: LucideIcon
}

export interface TodayCardProps {
  /**
   * The phone Today row's card (#756 §6.1): `brand` for the lead card, a
   * crayon for the rest. Then `eyebrow` is the label beside the chip and the
   * card's heading, `title` the figure (text, so the headings list reads the
   * cards' names), `subtitle` the two-line caption; `area`, `pill`, `visual`,
   * `people` and `children` are not drawn.
   */
  variant?: 'brand' | CrayonHue
  /** The area the moment belongs to: its soft surface, ink and tile. @default 'academics' */
  area?: AreaTone
  /** The area tile's icon, beside the eyebrow. */
  icon?: LucideIcon
  /** Small line naming the moment, e.g. "Now · attendance". */
  eyebrow?: ReactNode
  /** A pill beside the eyebrow, e.g. "In 25 min · 10:00". */
  pill?: ReactNode
  /** The headline: "Class 5 A · Science", "38 of 41 classes marked". */
  title: ReactNode
  subtitle?: ReactNode
  /** Heading level of the title. @default 2 */
  headingLevel?: 1 | 2
  /** Beside the headline: a ring in the area colour. */
  visual?: ReactNode
  /** Faces under the title, with a caption such as "41 students". */
  people?: Omit<AvatarStackProps, 'on'> & { caption?: ReactNode }
  /** Free content between the title and the action (a sparkline, a search field). Hidden on a phone on its side. */
  children?: ReactNode
  action?: TodayCardAction
  className?: string
}

const SURFACE: Record<AreaTone, string> = {
  academics: 'bg-[rgb(var(--area-academics-soft))]',
  finance: 'bg-[rgb(var(--area-finance-soft))]',
  people: 'bg-[rgb(var(--area-people-soft))]',
}

const INK: Record<AreaTone, string> = {
  academics: 'text-[rgb(var(--area-academics-ink))]',
  finance: 'text-[rgb(var(--area-finance-ink))]',
  people: 'text-[rgb(var(--area-people-ink))]',
}

const TILE: Record<AreaTone, string> = {
  academics: 'bg-[rgb(var(--area-academics-tile))]',
  finance: 'bg-[rgb(var(--area-finance-tile))]',
  people: 'bg-[rgb(var(--area-people-tile))]',
}

export function TodayCard(props: TodayCardProps) {
  return props.variant ? <TodayDeckCard {...props} variant={props.variant} /> : <TodayMomentCard {...props} />
}

function TodayMomentCard({
  area = 'academics',
  icon: Icon,
  eyebrow,
  pill,
  title,
  subtitle,
  headingLevel = 2,
  visual,
  people,
  children,
  action,
  className,
}: TodayCardProps) {
  const Heading: ElementType = headingLevel === 1 ? 'h1' : 'h2'

  return (
    <section
      data-area={area}
      className={cn(
        'relative isolate flex flex-col gap-3 overflow-hidden rounded-[22px] p-4',
        'phone-landscape:max-h-[50dvh] phone-landscape:flex-row phone-landscape:flex-wrap phone-landscape:items-center phone-landscape:gap-x-4 phone-landscape:gap-y-2 phone-landscape:py-3',
        SURFACE[area],
        className,
      )}
    >
      {(eyebrow || pill || Icon) && (
        <div className="flex flex-wrap items-center gap-2 text-sm phone-landscape:w-full">
          {Icon && (
            <span
              aria-hidden="true"
              className={cn(
                /* allow-hardcoded-color: white icon on the saturated area tile in both themes, as AreaTile */
                'grid h-7 w-7 place-items-center rounded-lg text-white',
                TILE[area],
              )}
            >
              <Icon className="h-4 w-4" />
            </span>
          )}
          {eyebrow && <span className={cn('font-semibold', INK[area])}>{eyebrow}</span>}
          {pill && (
            <span className="inline-flex h-6.5 items-center gap-1.5 rounded-full bg-[rgb(var(--background-secondary))] px-2.5 font-semibold text-[rgb(var(--text-primary))]">
              {pill}
            </span>
          )}
        </div>
      )}
      <div className="flex min-w-0 items-center gap-4 phone-landscape:flex-1">
        {visual && <div className="flex-none phone-landscape:hidden">{visual}</div>}
        <div className="min-w-0 flex-1">
          <Heading className={cn('m-0 text-2xl font-bold leading-tight tracking-tight phone-landscape:text-lg', INK[area])}>{title}</Heading>
          {subtitle && <p className="m-0 mt-0.5 text-base text-[rgb(var(--text-secondary))]">{subtitle}</p>}
        </div>
      </div>
      {people && <TodayPeople people={people} />}
      {children && <div className="phone-landscape:hidden">{children}</div>}
      {action && <TodayCardButton action={action} />}
    </section>
  )
}

function TodayPeople({ people }: { people: NonNullable<TodayCardProps['people']> }) {
  const { caption, ...stack } = people
  return (
    <div className="flex items-center gap-2.5 phone-landscape:hidden">
      <AvatarStack {...stack} on="surface" />
      {caption && <span className="text-sm text-[rgb(var(--text-secondary))]">{caption}</span>}
    </div>
  )
}

function TodayCardButton({ action }: { action: TodayCardAction }) {
  const Icon = action.icon
  const cls = cn(
    'flex h-12 items-center justify-center gap-2 rounded-[14px] border-0 bg-[rgb(var(--tint))] px-4 text-base font-semibold text-[rgb(var(--on-tint))] no-underline',
    'phone-landscape:h-11 phone-landscape:flex-none',
    'active:opacity-90',
    focusRing,
  )
  const content = (
    <>
      {Icon && <Icon aria-hidden="true" className="h-4.5 w-4.5" />}
      {action.label}
    </>
  )
  if (action.href !== undefined) {
    const onClick = action.onPress
      ? (e: MouseEvent<HTMLAnchorElement>) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey) return
          e.preventDefault()
          action.onPress?.()
        }
      : undefined
    return (
      <a href={action.href} onClick={onClick} className={cls}>
        {content}
      </a>
    )
  }
  return (
    <button type="button" onClick={action.onPress} className={cls}>
      {content}
    </button>
  )
}

// ---------------------------------------------------------------------------
// The phone Today row (#756 §6.1, §3.3)
// ---------------------------------------------------------------------------

function TodayDeckCard({ variant, icon: Icon, eyebrow, title, subtitle, headingLevel = 2, action, className }: TodayCardProps & { variant: 'brand' | CrayonHue }) {
  const Heading: ElementType = headingLevel === 1 ? 'h1' : 'h2'
  // The label names the card in the headings list; without one the figure does.
  const Figure: ElementType = eyebrow ? 'p' : Heading
  const brand = variant === 'brand'
  return (
    <section
      data-variant={variant}
      className={cn(
        'box-border flex h-53 w-70 flex-none snap-start flex-col rounded-[26px] px-4 pb-3.5 pt-4',
        brand ? 'bg-[image:var(--brand-gradient)] text-[rgb(var(--text-on-accent))]' : CRAYON_SURFACE[variant],
        className,
      )}
    >
      <div className="flex items-center gap-2.5">
        {Icon && (
          <span
            aria-hidden="true"
            className={cn(
              /* allow-hardcoded-color: white icon on the saturated crayon chip in both themes, as AreaTile */
              'grid h-8 w-8 flex-none place-items-center rounded-[10px] text-white',
              brand ? 'bg-[rgb(var(--text-on-accent)/0.2)]' : CRAYON_FILL[variant],
            )}
          >
            <Icon strokeWidth={2.2} className="h-4.5 w-4.5" />
          </span>
        )}
        {/* text-inherit: the base h2 rule would paint the label text-primary on the card's gradient or fill. */}
        {eyebrow && <Heading className="m-0 min-w-0 truncate text-phone-subhead font-semibold text-inherit">{eyebrow}</Heading>}
      </div>
      <Figure className="m-0 mt-auto truncate text-phone-figure font-bold leading-9.5 tracking-[-0.02em] tabular-nums text-inherit">{title}</Figure>
      <p className="m-0 mt-0.5 line-clamp-2 min-h-9.5 text-sm leading-4.75 text-inherit">{subtitle}</p>
      {action && <TodayDeckButton action={action} variant={variant} />}
    </section>
  )
}

function TodayDeckButton({ action, variant }: { action: TodayCardAction; variant: 'brand' | CrayonHue }) {
  const Icon = action.icon
  const cls = cn(
    'mt-2.5 inline-flex h-11 items-center gap-2 self-start rounded-[22px] border-0 px-4 text-phone-subhead font-semibold no-underline active:opacity-90',
    variant === 'brand' ? 'bg-[rgb(var(--text-on-accent))] text-[rgb(var(--brand-ink))]' : cn('bg-[rgb(var(--background-secondary))]', CRAYON_INK[variant]),
    focusRing,
  )
  const content = (
    <>
      {Icon && <Icon aria-hidden="true" className="h-4.5 w-4.5" />}
      {action.label}
    </>
  )
  if (action.href !== undefined) {
    const onClick = action.onPress
      ? (e: MouseEvent<HTMLAnchorElement>) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey) return
          e.preventDefault()
          action.onPress?.()
        }
      : undefined
    return (
      <a href={action.href} onClick={onClick} className={cls}>
        {content}
      </a>
    )
  }
  return (
    <button type="button" onClick={action.onPress} className={cls}>
      {content}
    </button>
  )
}

export interface PageDotsProps {
  count: number
  /** The card in view, from 0. */
  active: number
  className?: string
}

/** Page dots under the Today row: 7px, the active one 18px wide in the tint, gap 6; width and colour change over 250 ms. */
export function PageDots({ count, active, className }: PageDotsProps) {
  if (count < 2) return null
  return (
    <div aria-hidden="true" className={cn('flex justify-center gap-1.5 pb-1 pt-2.5', className)}>
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          data-active={i === active ? 'true' : 'false'}
          className={cn(
            'h-1.75 rounded-full transition-[width,background-color] duration-[250ms] ease-out motion-reduce:transition-none',
            i === active ? 'w-4.5 bg-[rgb(var(--tint))]' : 'w-1.75 bg-[rgb(var(--separator))]',
          )}
        />
      ))}
    </div>
  )
}

export interface TodayCardRowProps {
  /** Today cards with a `variant`, the brand card first. */
  children: ReactNode
  /** Accessible name of the row, e.g. "Today". */
  label: string
  className?: string
}

/** The Today card row: scrolls sideways and snaps each card to the start, with the next card peeking, and the page dots below. */
export function TodayCardRow({ children, label, className }: TodayCardRowProps) {
  const scroller = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)
  const count = Children.toArray(children).length

  // The dot follows the card most in view. An observer, not a scroll listener: the shell keeps one (FS-5).
  useEffect(() => {
    const el = scroller.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const cards = Array.from(el.children).slice(0, count)
    const seen = new Map<Element, number>()
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set(e.target, e.intersectionRatio)
        let best = 0
        cards.forEach((card, i) => {
          if ((seen.get(card) ?? 0) > (seen.get(cards[best]) ?? 0) + 0.01) best = i
        })
        setActive(best)
      },
      { root: el, threshold: [0, 0.25, 0.5, 0.75, 1] },
    )
    for (const card of cards) observer.observe(card)
    return () => observer.disconnect()
  }, [count])

  return (
    <div className={className}>
      <div
        ref={scroller}
        role="group"
        aria-label={label}
        className="flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 pt-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {children}
        <span aria-hidden="true" className="w-1 flex-none" />
      </div>
      <PageDots count={count} active={active} />
    </div>
  )
}
