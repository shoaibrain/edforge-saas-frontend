/**
 * The task card at the head of an overview (shell kit todayCard, `.ef-card.tc`):
 * an eyebrow, the heading, one line, an optional part under them (`extra`) and
 * at most one button. On a phone it stacks and the button spans the card.
 */
import { useId, type ReactNode } from 'react'
import { cn } from '../../../utils'

export interface OverviewTaskProps {
  eyebrow: ReactNode
  title: ReactNode
  /** The heading drawn as a figure (`h2.fig`), for a count that is the news. */
  figure?: boolean
  line?: ReactNode
  /** What sits under the line, such as a stage's steps. */
  extra?: ReactNode
  /** The one button (an `ef-btn`); the page owns what it opens. */
  action?: ReactNode
  className?: string
}

export function OverviewTask({ eyebrow, title, figure, line, extra, action, className }: OverviewTaskProps) {
  const id = useId()
  return (
    <section
      aria-labelledby={id}
      className={cn(
        'mb-4.5 flex items-center gap-5 rounded-2xl bg-background-secondary px-5.5 py-5 shadow-raised dark:border-[0.5px] dark:border-separator dark:shadow-none',
        'phone:flex-col phone:items-stretch phone:gap-4 phone:p-4.5 phone:[&>*:last-child:not(div)]:w-full',
        className,
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-phone-footnote font-semibold leading-4.5 text-text-secondary">{eyebrow}</div>
        <h2
          id={id}
          className={
            figure
              ? /* allow-arbitrary-spacing: the card's figure heading, kit.css .tc h2.fig (32/38, 26/32 on a phone) */ 'ef-display mb-0 mt-2 text-[32px] leading-9.5 tracking-[-0.01em] tabular-nums [text-wrap:balance] phone:text-[26px] phone:leading-8'
              : /* allow-arbitrary-spacing: the card heading, kit.css .tc h2 (22/28) */ 'ef-display mb-0 mt-2.5 text-[22px] leading-7 tracking-normal'
          }
        >
          {title}
        </h2>
        {line && <p className="mb-0 mt-1 text-sm leading-5 text-text-secondary">{line}</p>}
        {extra}
      </div>
      {action}
    </section>
  )
}
