/**
 * The first-run empty block (I-6, W-8), drawn as the kit's state card
 * (`.errcard`): one Lucide symbol in a 72px `background-tertiary` circle, a
 * sentence, one line of help, then the action itself. For a filter or a zero
 * use EmptyLine (R-19) instead.
 */
import { forwardRef, type HTMLAttributes, type ReactNode } from 'react'
import { Inbox } from 'lucide-react'
import { cn } from '../../utils'

export interface EmptyStateProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  title: ReactNode
  description?: ReactNode
  /** The action itself (a filled button, a search field), not a link to it. */
  action?: ReactNode
  /** One Lucide symbol; drawn at 36px in `text-secondary`. */
  icon?: ReactNode
  /** The person's own photo, drawn in place of the symbol where the page is about them. */
  face?: ReactNode
  /**
   * `card` and `page` draw the kit's state card. `inline` draws the same block
   * without its own card, for a list or card that already is one (no card inside a card).
   */
  size?: 'inline' | 'card' | 'page'
  /** Heading level of the title: 2 by default, as the kit draws it. */
  level?: 2 | 3
}

/** The kit's `.circle72`: the state card's one symbol. */
export function StateCircle({ children }: { children: ReactNode }) {
  return (
    <span aria-hidden="true" className="ef-state-circle">
      {children}
    </span>
  )
}

export const EmptyState = forwardRef<HTMLDivElement, EmptyStateProps>(
  ({ className, title, description, action, icon, face, size = 'card', level = 2, ...props }, ref) => {
    const Title = level === 2 ? 'h2' : 'h3'
    return (
      <div ref={ref} className={cn('ef-state', size === 'inline' && 'bg-transparent', className)} {...props}>
        {face ?? <StateCircle>{icon ?? <Inbox />}</StateCircle>}
        <Title>{title}</Title>
        {description ? <p>{description}</p> : null}
        {action ?? null}
      </div>
    )
  },
)

EmptyState.displayName = 'EmptyState'
