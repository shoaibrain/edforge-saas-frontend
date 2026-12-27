/**
 * DayView — one day in agenda style (#717 CK-03b, CA-03; plan §4.2): the day
 * and its AD date, the status line the page reads from the ledger ("School day
 * 170 of 274", "Closed: Bibah Panchami"; never invented), the all-day items,
 * then the timed ones in clock order. Data comes in props only.
 */
import { cn } from '../../utils'
import { EventChip } from './EventChip'
import { closedTitle, itemsOn, longDay } from './agenda'
import { useCalendarKitText, type CalendarEvent } from './kit'

export interface DayViewProps {
  /** AD day, YYYY-MM-DD. */
  day: string
  today?: string
  events: readonly CalendarEvent[]
  /** The day's status line, from the ledger; left out when the ledger isn't read. */
  status?: string
  /** False while the page lists, or may still list, other things for the day. */
  emptyLine?: boolean
  onSelectEvent?: (event: CalendarEvent) => void
  className?: string
}

export function DayView({ day, today, events, status, emptyLine = true, onSelectEvent, className }: DayViewProps) {
  const text = useCalendarKitText()
  const { allDay, timed } = itemsOn(events, day)
  const heading = longDay(day, text)
  return (
    <section aria-label={heading} className={cn('flex flex-col gap-4', className)}>
      <div>
        <h2 className="m-0 text-xl font-semibold text-[rgb(var(--text-primary))]">
          {heading}
          {day === today && <span className="font-normal text-[rgb(var(--text-secondary))]"> · {text.t('today', 'Today')}</span>}
        </h2>
        {text.adDay(day) && <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{text.adDay(day, true)}</p>}
        {status && <p className="m-0 mt-1 text-base text-[rgb(var(--text-primary))]">{status}</p>}
      </div>
      {allDay.length > 0 && (
        <div role="group" aria-label={text.t('week.allDay', 'All day')} className="flex flex-col gap-1.5">
          <h3 className="m-0 text-sm font-semibold text-[rgb(var(--text-secondary))]">{text.t('week.allDay', 'All day')}</h3>
          {allDay.map((e) => (
            <EventChip key={e.id} event={closedTitle(e, text)} variant="band" onSelect={onSelectEvent} className="min-h-11 py-2 text-base" />
          ))}
        </div>
      )}
      {timed.length > 0 && (
        <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
          {timed.map((e) => (
            <li key={e.id}>
              <EventChip event={e} variant="dot" onSelect={onSelectEvent} className="min-h-11 text-base" />
            </li>
          ))}
        </ol>
      )}
      {emptyLine && allDay.length === 0 && timed.length === 0 && (
        <p className="m-0 text-base text-[rgb(var(--text-secondary))]">{text.t('day.nothing', 'Nothing on this day')}</p>
      )}
    </section>
  )
}
