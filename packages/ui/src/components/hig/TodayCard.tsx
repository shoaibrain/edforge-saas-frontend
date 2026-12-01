/**
 * TodayCard — the one teal brand card at the top of every staff Home
 * (#717 spec §10.2): the thing that matters most right now, with at most one
 * primary action. Brand gradients appear here and nowhere else.
 */
import type { ElementType, MouseEvent, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn, focusRing } from '../../utils'
import { AvatarStack, type AvatarStackProps } from './AvatarStack'

export interface TodayCardAction {
  label: string
  href?: string
  onPress?: () => void
  icon?: LucideIcon
}

export interface TodayCardProps {
  /** Small line above the title, e.g. "Your school this morning". */
  eyebrow?: ReactNode
  /** A pill beside the eyebrow, e.g. "In 25 min · 10:00". */
  pill?: ReactNode
  /** The headline: "Class 5 A · Science", "612 of 655 students are in". */
  title: ReactNode
  subtitle?: ReactNode
  /** Heading level of the title. @default 2 */
  headingLevel?: 1 | 2
  /** Faces under the title, with a caption such as "41 students". */
  people?: Omit<AvatarStackProps, 'on'> & { caption?: ReactNode }
  /** Free content between the title and the action (a ring, three figures, a search field). */
  children?: ReactNode
  action?: TodayCardAction
  className?: string
}

export function TodayCard({
  eyebrow,
  pill,
  title,
  subtitle,
  headingLevel = 2,
  people,
  children,
  action,
  className,
}: TodayCardProps) {
  const Heading: ElementType = headingLevel === 1 ? 'h1' : 'h2'

  return (
    <section
      className={cn(
        'relative isolate flex flex-col gap-3 overflow-hidden rounded-[22px] p-4',
        'bg-[linear-gradient(150deg,rgb(var(--today-from))_0%,rgb(var(--today-to))_100%)] text-[rgb(var(--today-ink))]',
        'shadow-[0_10px_24px_rgb(var(--today-to)/0.25)]',
        className,
      )}
    >
      <span aria-hidden="true" className="absolute -right-10 -top-12 -z-10 h-42.5 w-42.5 rounded-full bg-[rgb(var(--today-ink)/0.07)]" />
      {(eyebrow || pill) && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {pill && (
            <span className="inline-flex h-6.5 items-center gap-1.5 rounded-full bg-[rgb(var(--today-ink)/0.16)] px-2.5 font-semibold">
              {pill}
            </span>
          )}
          {eyebrow && <span className="font-semibold text-[rgb(var(--today-muted))]">{eyebrow}</span>}
        </div>
      )}
      <div>
        <Heading className="m-0 text-2xl font-bold leading-tight tracking-tight text-[rgb(var(--today-ink))]">{title}</Heading>
        {subtitle && <p className="m-0 mt-0.5 text-base text-[rgb(var(--today-muted))]">{subtitle}</p>}
      </div>
      {people && <TodayPeople people={people} />}
      {children}
      {action && <TodayCardButton action={action} />}
    </section>
  )
}

function TodayPeople({ people }: { people: NonNullable<TodayCardProps['people']> }) {
  const { caption, ...stack } = people
  return (
    <div className="flex items-center gap-2.5">
      <AvatarStack {...stack} on="today" />
      {caption && <span className="text-sm text-[rgb(var(--today-muted))]">{caption}</span>}
    </div>
  )
}

function TodayCardButton({ action }: { action: TodayCardAction }) {
  const Icon = action.icon
  const cls = cn(
    'flex h-12 items-center justify-center gap-2 rounded-[14px] border-0 bg-[rgb(var(--today-ink))] px-4 text-base font-semibold text-[rgb(var(--today-to))] no-underline',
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
