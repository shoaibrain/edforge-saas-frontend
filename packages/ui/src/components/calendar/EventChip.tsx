/**
 * EventChip — one event in a month cell or an all-day lane (#717 CK-03a, N1).
 * `band`: a soft fill in the role's colour, for all-day and multi-day items;
 * `dot`: a mark, the time and the title, for timed items and single-day dates.
 * A provisional item (§10.3) adds an outline, a light hatch and the word.
 */
import { periodClock } from '@edforge/date-utils'
import { cn, focusRingInset } from '../../utils'
import { PROVISIONAL_CLASSES, ROLE_CLASSES, useCalendarKitText, type CalendarEvent } from './kit'

export interface EventChipProps {
  event: CalendarEvent
  /** @default 'band' for all-day items, 'dot' for timed ones */
  variant?: 'band' | 'dot'
  /** The band began in an earlier week row: its start edge stays square. */
  continuesBefore?: boolean
  /** The band goes on into a later week row. */
  continuesAfter?: boolean
  onSelect?: (event: CalendarEvent) => void
  className?: string
}

export function EventChip({ event, variant, continuesBefore, continuesAfter, onSelect, className }: EventChipProps) {
  const text = useCalendarKitText()
  const kind = variant ?? (event.time ? 'dot' : 'band')
  const role = ROLE_CLASSES[event.role]
  const time = event.time ? text.n(periodClock(event.time)) : null
  const label = [text.role(event.role), time, event.title, event.provisional && text.provisional()].filter(Boolean).join(' · ')
  const Tag = onSelect ? 'button' : 'span'
  return (
    <Tag
      {...(onSelect ? { type: 'button' as const, onClick: () => onSelect(event) } : {})}
      data-role={event.role}
      data-variant={kind}
      data-provisional={event.provisional ? '' : undefined}
      aria-label={label}
      title={event.title}
      className={cn(
        'flex min-w-0 items-center gap-1.5 truncate text-start text-sm leading-5',
        kind === 'band'
          ? cn(
              'px-2 py-0.5 font-medium',
              role.band,
              continuesBefore ? 'rounded-s-none' : 'rounded-s-md',
              continuesAfter ? 'rounded-e-none' : 'rounded-e-md',
            )
          : cn('rounded-md px-1 py-0.5', role.ink),
        event.provisional && PROVISIONAL_CLASSES,
        onSelect && cn('w-full', focusRingInset),
        className,
      )}
    >
      {kind === 'dot' && (
        <span
          aria-hidden="true"
          className={cn('h-2 w-2 shrink-0', event.role === 'fee' ? 'rounded-sm' : 'rounded-full', role.mark)}
        />
      )}
      {time && <span className="shrink-0 tabular-nums">{time}</span>}
      <span className="truncate">{event.title}</span>
      {event.provisional && (
        <span aria-hidden="true" className="ms-auto shrink-0 rounded border border-current px-1 text-sm font-medium leading-4">
          {text.provisional()}
        </span>
      )}
    </Tag>
  )
}
