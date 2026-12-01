/**
 * TodayCard — the light moment card at the top of every staff Home
 * (#717 spec §10.2, §11.19 K-3): the area's soft surface, the headline in the
 * area's ink, an area tile beside the eyebrow, the ring or sparkline in the
 * area colour, and at most one action as a filled tint button. On a phone on
 * its side the card stays within half the screen's height (TD-12).
 */
import type { ElementType, MouseEvent, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn, focusRing } from '../../utils'
import { AvatarStack, type AvatarStackProps } from './AvatarStack'
import type { AreaTone } from './tones'

export interface TodayCardAction {
  label: string
  href?: string
  onPress?: () => void
  icon?: LucideIcon
}

export interface TodayCardProps {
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

export function TodayCard({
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
