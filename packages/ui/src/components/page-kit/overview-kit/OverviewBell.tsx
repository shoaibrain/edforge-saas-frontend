/**
 * The bell (shell kit `bell`, kit.css .bell): the school day as its periods,
 * each segment as long as the period, filling as the day goes, with a mark
 * at now. A break is thinner. With `mine`, someone else's periods are hollow
 * (a teacher's free periods). Under it: the current period and what follows,
 * and dismissal at the right. The whole strip reads as one sentence (`label`).
 */
import { cn } from '../../../utils'

export interface OverviewBellPeriod {
  /** Minutes after midnight. */
  start: number
  end: number
  /** A break or lunch: the thinner segment. */
  pause?: boolean
  /** With `mine` on the bell, false draws the period hollow. */
  own?: boolean
}

export interface OverviewBellProps {
  periods: readonly OverviewBellPeriod[]
  /** Minutes after midnight. */
  now: number
  /** Hollow the periods that aren't `own`. */
  mine?: boolean
  /** "Period 2" */
  current?: string
  /** "3 more classes after this one" */
  next?: string
  /** "Dismissal 4:00 PM" */
  end: string
  /** The sentence a screen reader hears for the strip. */
  label: string
  className?: string
}

export function OverviewBell({ periods, now, mine, current, next, end, label, className }: OverviewBellProps) {
  if (periods.length === 0) return null
  const t0 = periods[0].start
  const span = periods[periods.length - 1].end - t0
  const at = Math.min(100, Math.max(0, ((now - t0) / span) * 100))
  return (
    <div role="img" aria-label={label} className={cn('mt-4.5 max-w-150', className)}>
      <div className="relative flex h-2 items-center gap-0.75">
        {periods.map((p) => {
          const cur = now >= p.start && now < p.end
          const fill = cur ? Math.round(((now - p.start) / (p.end - p.start)) * 100) : now >= p.end ? 100 : 0
          const free = mine && !p.pause && !p.own
          return (
            <span
              key={p.start}
              style={{ flex: p.end - p.start }}
              className={cn('relative rounded-full', p.pause ? 'h-1' : 'h-2', free ? 'bg-transparent shadow-[inset_0_0_0_1.5px_rgb(var(--separator))]' : 'bg-separator')}
            >
              <i
                style={{ width: `${fill}%` }}
                className={cn(
                  'absolute inset-y-0 left-0',
                  cur ? 'rounded-l-full bg-tint' : 'rounded-full',
                  !cur && (free ? 'bg-text-tertiary/30' : 'bg-text-tertiary/70'),
                )}
              />
            </span>
          )
        })}
        <span aria-hidden="true" style={{ left: `${at}%` }} className="absolute -top-1.25 -ml-px h-4.5 w-0.5 rounded-[1px] bg-state-danger-fg" />
      </div>
      <div aria-hidden="true" className="relative mt-2 h-4.5 text-phone-footnote leading-4.5 text-text-secondary max-[19em]:h-auto">
        {current && (
          <span style={{ left: `${at}%` }} className="absolute top-0 -translate-x-2.5 whitespace-nowrap max-[19em]:static max-[19em]:block max-[19em]:translate-x-0 max-[19em]:whitespace-normal">
            <b className="font-semibold text-text-primary">{current}</b>{next && ` · ${next}`}
          </span>
        )}
        <span className="absolute right-0 top-0 whitespace-nowrap phone:hidden">{end}</span>
      </div>
    </div>
  )
}
