/**
 * The first-run empty block (I-6, W-8): one Lucide symbol in a 72px
 * `background-tertiary` circle, a title-2 sentence, one line of help, then the
 * action itself. For a filter or a zero use EmptyLine (R-19) instead.
 */
import { forwardRef, type HTMLAttributes, type ReactNode } from 'react'
import { Inbox } from 'lucide-react'
import { cn } from '../../utils'

export interface EmptyStateProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  title: ReactNode
  description?: ReactNode
  /** The action itself (a filled button, a search field), not a link to it. */
  action?: ReactNode
  /** One Lucide symbol; drawn at 40px in `text-secondary`. */
  icon?: ReactNode
  /** Room around it: `inline` inside a list, `card` inside a card, `page` with 72px above. */
  size?: 'inline' | 'card' | 'page'
  /** Heading level of the title: 2 on a page, 3 elsewhere by default. */
  level?: 2 | 3
}

const sizeClasses = {
  inline: 'px-6 pb-6 pt-7',
  card: 'px-6 py-10',
  page: 'px-6 pb-12 pt-18',
} satisfies Record<NonNullable<EmptyStateProps['size']>, string>

export function StateCircle({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="grid size-18 flex-none place-items-center rounded-full bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))] [&_svg]:size-10 [&_svg]:[stroke-width:1.5]"
    >
      {children}
    </span>
  )
}

export const EmptyState = forwardRef<HTMLDivElement, EmptyStateProps>(
  ({ className, title, description, action, icon, size = 'card', level, ...props }, ref) => {
    const Title = (level ?? (size === 'page' ? 2 : 3)) === 2 ? 'h2' : 'h3'
    return (
      <div
        ref={ref}
        className={cn('flex flex-col items-center gap-2.5 text-center', sizeClasses[size], className)}
        {...props}
      >
        <StateCircle>{icon ?? <Inbox />}</StateCircle>
        <Title className="title-2 m-0 text-[rgb(var(--text-primary))]">{title}</Title>
        {description ? (
          <p className="m-0 max-w-90 text-phone-subhead leading-5.5 text-[rgb(var(--text-secondary))]">{description}</p>
        ) : null}
        {action ? <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2">{action}</div> : null}
      </div>
    )
  },
)

EmptyState.displayName = 'EmptyState'
