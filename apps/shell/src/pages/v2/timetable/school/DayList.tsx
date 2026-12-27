/** A phone's day: the periods with their counts, or one teacher's own periods. */
import { Fragment, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn, focusRingInset } from '@edforge/ui'
import { clock } from '../../today/model/words'
import type { DayPlan } from './model'

const ROW = 'flex min-h-15 items-center gap-3 px-4 py-2 text-text-primary'

export function DayList({
  plan,
  row,
  onOpen,
}: {
  plan: DayPlan
  row: (index: number) => {
    title: ReactNode
    line?: ReactNode
    warn?: boolean
  }
  /** With it, a period opens: each row has a chevron. */
  onOpen?: (index: number) => void
}) {
  return (
    // The design lists a day in one group, and a period that opens as a link.
    <div className="overflow-hidden rounded-xl bg-background-secondary">
      {plan.periods.map((p, i) => {
        const { title, line, warn } = row(i)
        const body = (
          <>
            <span className="w-16 flex-none text-phone-subhead font-bold leading-5.5 tabular-nums">{p.start && clock(p.start).replace(/ [AP]M$/, '')}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-phone-subhead font-semibold leading-5">{title}</span>
              {line && <span className={cn('block text-phone-footnote leading-4.5', warn ? 'text-state-warning-fg' : 'text-text-secondary')}>{line}</span>}
            </span>
          </>
        )
        const look = cn(ROW, i > 0 && 'border-t-[0.5px] border-separator')
        return (
          <Fragment key={p.id}>
            {onOpen ? (
              <a
                href={`#period-${p.number}`}
                onClick={(e) => {
                  e.preventDefault()
                  onOpen(i)
                }}
                className={cn(look, 'no-underline', focusRingInset)}
              >
                {body}
                <ChevronRight aria-hidden="true" className="h-4.5 w-4.5 flex-none text-text-tertiary" />
              </a>
            ) : (
              <div className={look}>{body}</div>
            )}
            {plan.lunch?.after === i && (
              <div className="flex min-h-10 items-center border-t-[0.5px] border-separator px-4 text-phone-footnote leading-4.5 text-text-tertiary">
                Lunch, {clock(plan.lunch.start)} to {clock(plan.lunch.end)}
              </div>
            )}
          </Fragment>
        )
      })}
    </div>
  )
}
