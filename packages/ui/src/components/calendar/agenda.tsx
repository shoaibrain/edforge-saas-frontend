/**
 * The agenda pieces Week and Day share (#717 CK-03b, plan §0.8): which items
 * fall on a day, all-day before timed, and one day's row.
 */
import { cn } from '../../utils'
import { EventChip } from './EventChip'
import { type CalendarEvent, type CalendarKitText } from './kit'
import { weekdayOf } from './shared'

const endOf = (e: CalendarEvent) => (e.end && e.end > e.start ? e.end : e.start)

export const covers = (e: CalendarEvent, day: string) => e.start <= day && endOf(e) >= day

/** A day's items: all-day ones (closures first), then timed ones in clock order. */
export function itemsOn(events: readonly CalendarEvent[], day: string) {
  const on = events.filter((e) => covers(e, day))
  const allDay = on.filter((e) => !e.time).sort((a, b) => Number(b.role === 'closure') - Number(a.role === 'closure'))
  const timed = on.filter((e) => e.time).sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''))
  return { allDay, timed }
}

/** "Tuesday 16 Mangsir 2083". */
export function longDay(iso: string, text: CalendarKitText): string {
  const bs = text.of(iso)
  const weekday = text.weekday(weekdayOf(iso), 'long')
  return bs ? `${weekday} ${text.n(bs.day)} ${text.month(bs.month)} ${text.n(bs.year)}` : iso
}

export function closedTitle(e: CalendarEvent, text: CalendarKitText): CalendarEvent {
  return e.role === 'closure' ? { ...e, title: text.t('month.closedNamed', '{{name}} · closed', { name: e.title }) } : e
}

export interface AgendaRowProps {
  day: string
  text: CalendarKitText
  today?: string
  selected?: string | null
  off?: boolean
  /** All-day items in the row, for the compact Week (N12). */
  allDay?: readonly CalendarEvent[]
  timed: readonly CalendarEvent[]
  status?: string
  onSelectDay?: (day: string) => void
  onSelectEvent?: (event: CalendarEvent) => void
}

export function AgendaRow({ day, text, today, selected, off, allDay = [], timed, status, onSelectDay, onSelectEvent }: AgendaRowProps) {
  const bs = text.of(day)
  const isToday = day === today
  const weekday = weekdayOf(day)
  // A closure band already says the day is closed.
  const line = allDay.some((e) => e.role === 'closure') ? undefined : status
  return (
    <li
      data-day={day}
      aria-label={longDay(day, text)}
      className={cn(
        'flex gap-3 border-t border-[rgb(var(--cal-separator))] px-4 py-3 first:border-t-0',
        day === selected && 'bg-[rgb(var(--cal-selected-fill))]',
      )}
    >
      <button
        type="button"
        onClick={() => onSelectDay?.(day)}
        disabled={!onSelectDay}
        aria-current={isToday ? 'date' : undefined}
        className="flex min-h-11 w-12 shrink-0 flex-col items-center rounded-lg"
      >
        {/* Named by hidden text, not aria-label, so the short visible "20 SUN" never conflicts with the name. */}
        <span className="sr-only">{[longDay(day, text), text.adDay(day, true)].filter(Boolean).join(' · ')}</span>
        <span
          aria-hidden="true"
          className={cn(
            'flex h-11 min-w-11 items-center justify-center rounded-full text-2xl font-semibold tabular-nums',
            isToday
              ? 'bg-[rgb(var(--cal-today))] text-[rgb(var(--cal-on-today))]'
              : off
                ? 'text-[rgb(var(--cal-day-off-text))]'
                : 'text-[rgb(var(--text-primary))]',
          )}
        >
          {bs ? text.n(bs.day) : ''}
        </span>
        <span aria-hidden="true" className={cn('text-sm text-[rgb(var(--text-secondary))]', !text.ne && 'uppercase')}>{text.weekday(weekday)}</span>
        {text.adDay(day) && <span aria-hidden="true" className="whitespace-nowrap text-sm text-[rgb(var(--text-secondary))]">{text.adDay(day)}</span>}
      </button>
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5">
        {line && <p className="m-0 text-base text-[rgb(var(--text-primary))]">{line}</p>}
        {allDay.map((e) => (
          <EventChip key={e.id} event={closedTitle(e, text)} variant="band" onSelect={onSelectEvent} className="min-h-11 py-2 text-base" />
        ))}
        {timed.map((e) => (
          <EventChip key={e.id} event={e} variant="dot" onSelect={onSelectEvent} className="min-h-11 text-base" />
        ))}
        {!line && allDay.length === 0 && timed.length === 0 && (
          <p className="m-0 text-base text-[rgb(var(--text-secondary))]">
            {off ? text.t('month.dayOff', 'Day off') : text.t('day.nothing', 'Nothing on this day')}
          </p>
        )}
      </div>
    </li>
  )
}
