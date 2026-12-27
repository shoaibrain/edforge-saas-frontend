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
  /** With it, a period opens: each row is a button with a chevron. */
  onOpen?: (index: number) => void
}) {
  return (
    <ul className="m-0 list-none overflow-hidden rounded-xl bg-background-secondary p-0">
      {plan.periods.map((p, i) => {
        const { title, line, warn } = row(i)
        const body = (
          <>
            <span className="w-16 flex-none text-phone-subhead font-bold tabular-nums">{p.start && clock(p.start).replace(/ [AP]M$/, '')}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-phone-subhead font-semibold leading-5">{title}</span>
              {line && <span className={cn('block text-phone-footnote', warn ? 'text-state-warning-fg' : 'text-text-secondary')}>{line}</span>}
            </span>
          </>
        )
        return (
          <Fragment key={p.id}>
            <li className={cn(i > 0 && 'border-t-[0.5px] border-separator')}>
              {onOpen ? (
                <button type="button" onClick={() => onOpen(i)} className={cn(ROW, 'w-full cursor-pointer border-0 bg-transparent text-left', focusRingInset)}>
                  {body}
                  <ChevronRight aria-hidden="true" className="h-4.5 w-4.5 flex-none text-text-tertiary" />
                </button>
              ) : (
                <div className={ROW}>{body}</div>
              )}
            </li>
            {plan.lunch?.after === i && (
              <li className="flex min-h-10 items-center border-t-[0.5px] border-separator px-4 text-phone-footnote text-text-tertiary">
                Lunch, {clock(plan.lunch.start)} to {clock(plan.lunch.end)}
              </li>
            )}
          </Fragment>
        )
      })}
    </ul>
  )
}
