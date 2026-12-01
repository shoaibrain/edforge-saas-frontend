/**
 * WeekView — the week in agenda style (#717 CK-03b, CA-03; plan §0.8, the
 * all-day lane of N2). The days across the top, one all-day lane under them
 * (closures, exam bands, staff days packed by `layoutAllDay`), then each
 * day's status and timed items as a list. The clock time grid is M4.
 *
 * `compact` (768–1023 and phones, N12): no lane; each day's row lists its
 * all-day items, then the timed ones. Data comes in props only.
 */
import { useMemo } from 'react'
import { bsOf, layoutAllDay } from '@edforge/date-utils'
import { cn, focusRingInset } from '../../utils'
import { EventChip } from './EventChip'
import { AgendaRow, closedTitle, itemsOn } from './agenda'
import { useCalendarKitText, type CalendarEvent } from './kit'
import { weekdayOf } from './shared'

export interface WeekViewProps {
  /** The week's seven AD days, YYYY-MM-DD (`weekDays`). */
  days: readonly string[]
  today?: string
  selected?: string | null
  /** Weekdays that are the weekly day off. @default [6] */
  daysOff?: readonly number[]
  events: readonly CalendarEvent[]
  /** Each day's status line by AD day, from the ledger: "School day", "Closed: Bibah Panchami". */
  statuses?: Readonly<Record<string, string>>
  /** The agenda without the lane (768–1023 and phones). */
  compact?: boolean
  onSelectDay?: (day: string) => void
  onSelectEvent?: (event: CalendarEvent) => void
  label?: string
  className?: string
}

export function WeekView({ days, today, selected, daysOff = [6], events, statuses, compact, onSelectDay, onSelectEvent, label, className }: WeekViewProps) {
  const text = useCalendarKitText()
  const allDay = useMemo(() => events.filter((e) => !e.time), [events])
  const lane = useMemo(() => layoutAllDay(allDay, [days.map((ad) => ({ ad }))], 8)[0], [allDay, days])

  return (
    <section aria-label={label} className={cn('flex flex-col', className)}>
      {!compact && (
        <div className="border-b border-[rgb(var(--cal-separator))]">
          <div className="grid grid-cols-7">
            {days.map((day) => {
              const bs = bsOf(day)
              const weekday = weekdayOf(day)
              const off = daysOff.includes(weekday)
              const isToday = day === today
              return (
                <button
                  key={day}
                  type="button"
                  data-day={day}
                  onClick={() => onSelectDay?.(day)}
                  aria-current={isToday ? 'date' : undefined}
                  className={cn('flex min-w-0 flex-col items-start px-3 py-2 text-start', day === selected && 'bg-[rgb(var(--cal-selected-fill))]', focusRingInset)}
                >
                  <span className="truncate text-sm font-medium text-[rgb(var(--text-secondary))]">
                    {text.weekday(weekday)}
                    {off && <span className="text-[rgb(var(--text-tertiary))]"> · {text.t('month.dayOff', 'Day off')}</span>}
                  </span>
                  <span className="flex items-baseline gap-1.5">
                    <span
                      className={cn(
                        'flex h-9 min-w-9 items-center justify-center rounded-full px-1 text-2xl font-semibold tabular-nums',
                        isToday
                          ? 'bg-[rgb(var(--cal-today))] text-[rgb(var(--cal-on-today))]'
                          : off
                            ? 'text-[rgb(var(--cal-day-off-text))]'
                            : 'text-[rgb(var(--text-primary))]',
                      )}
                    >
                      {bs ? text.n(bs.day) : ''}
                    </span>
                    <span className="truncate text-sm text-[rgb(var(--text-secondary))]">{text.adDay(day)}</span>
                  </span>
                </button>
              )
            })}
          </div>
          <div role="group" aria-label={text.t('week.allDay', 'All day')} className="px-1 pb-2">
            <p className="m-0 px-2 pb-1 text-sm text-[rgb(var(--text-secondary))]">{text.t('week.allDay', 'All day')}</p>
            {lane && lane.segments.length > 0 ? (
              <div className="grid grid-cols-7 gap-y-1">
                {lane.segments.map((s) => (
                  <div
                    key={s.item.id}
                    className="min-w-0 px-0.5"
                    // allow-presentation-style: the band's columns and lane come from layoutAllDay
                    style={{ gridColumn: `${s.column + 1} / span ${s.span}`, gridRow: s.lane + 1 }}
                  >
                    <EventChip
                      event={closedTitle(s.item, text)}
                      variant="band"
                      continuesBefore={s.continuesBefore}
                      continuesAfter={s.continuesAfter}
                      onSelect={onSelectEvent}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <p className="m-0 px-2 text-sm text-[rgb(var(--text-tertiary))]">{text.t('week.noAllDay', 'Nothing all day this week')}</p>
            )}
          </div>
        </div>
      )}
      <ol className={cn('m-0 list-none p-0', compact && 'overflow-hidden rounded-2xl bg-[rgb(var(--background-secondary))]')}>
        {days.map((day) => {
          const items = itemsOn(events, day)
          return (
            <AgendaRow
              key={day}
              day={day}
              text={text}
              today={today}
              selected={selected}
              off={daysOff.includes(weekdayOf(day))}
              allDay={compact ? items.allDay : undefined}
              timed={items.timed}
              status={statuses?.[day]}
              onSelectDay={onSelectDay}
              onSelectEvent={onSelectEvent}
            />
          )
        })}
      </ol>
    </section>
  )
}
