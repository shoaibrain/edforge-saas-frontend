/**
 * SchedulePreview — dated, timed items laid out day by day. One component for
 * any schedule preview: an exam timetable, a class or teacher week, a list of
 * deadlines. Each day is a card; cards stack on a phone and flow into two or
 * three columns on a wide screen, so nothing ever scrolls sideways.
 *
 * Props (contract):
 * - `items`: `{ id, date: 'YYYY-MM-DD', start?, end? (HH:mm), title, detail?, tone?, warning?, onPress? }`.
 *   `tone` is a calendar role (exam by default); `warning` is plain words shown
 *   with an icon, never colour alone.
 * - `days`: the range to show, `{ date, label, note? }` in order. `note` marks a
 *   day that needs a word (a holiday). Left out, the days that hold items.
 * - `density`: 'comfortable' (default) or 'compact' (tighter cards, more columns).
 * - `showEmptyDays`: draw a "Nothing planned" card for a day without items.
 * - `onSelect(item)`: makes items buttons; an item's own `onPress` wins.
 * - `label`: accessible name of the whole preview.
 */
import type { ReactNode } from 'react'
import { AlertTriangle } from 'lucide-react'
import { cn, focusRingInset } from '../../utils'
import { ROLE_CLASSES, type CalendarRole } from './kit'

export interface ScheduleItem {
  id: string
  date: string
  start?: string
  end?: string
  title: ReactNode
  detail?: ReactNode
  tone?: CalendarRole
  warning?: string
  onPress?: () => void
}

export interface ScheduleDay {
  date: string
  label: string
  note?: string
}

export interface SchedulePreviewProps {
  items: readonly ScheduleItem[]
  days?: readonly ScheduleDay[]
  density?: 'comfortable' | 'compact'
  showEmptyDays?: boolean
  emptyLabel?: string
  onSelect?: (item: ScheduleItem) => void
  label: string
  className?: string
}

const byStart = (a: ScheduleItem, b: ScheduleItem) => (a.start ?? '99:99').localeCompare(b.start ?? '99:99')

export function SchedulePreview({
  items,
  days,
  density = 'comfortable',
  showEmptyDays = false,
  emptyLabel = 'Nothing planned',
  onSelect,
  label,
  className,
}: SchedulePreviewProps) {
  const compact = density === 'compact'
  const range: readonly ScheduleDay[] =
    days ?? [...new Set(items.map((i) => i.date))].sort().map((date) => ({ date, label: date }))
  const shown = range.filter((d) => showEmptyDays || d.note || items.some((i) => i.date === d.date))

  return (
    <ul
      aria-label={label}
      className={cn('m-0 grid list-none gap-3 p-0 sm:grid-cols-2', compact ? 'xl:grid-cols-4' : 'xl:grid-cols-3', className)}
    >
      {shown.map((day) => {
        const dayItems = items.filter((i) => i.date === day.date).sort(byStart)
        return (
          <li
            key={day.date}
            className={cn(
              'flex flex-col rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-primary))]',
              compact ? 'gap-1.5 p-3' : 'gap-2 p-4',
            )}
          >
            <div className="flex flex-col">
              <h4 className="m-0 text-base font-semibold text-[rgb(var(--text-primary))]">{day.label}</h4>
              {day.note && <p className="m-0 text-sm text-[rgb(var(--state-warning-fg))]">{day.note}</p>}
            </div>
            {dayItems.length === 0 ? (
              <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{emptyLabel}</p>
            ) : (
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                {dayItems.map((item) => {
                  const press = item.onPress ?? (onSelect ? () => onSelect(item) : undefined)
                  const role = ROLE_CLASSES[item.tone ?? 'exam']
                  const body = (
                    <>
                      <span aria-hidden className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', role.mark)} />
                      <span className="flex min-w-0 flex-1 flex-col text-left">
                        <span className="text-base font-medium text-[rgb(var(--text-primary))]">{item.title}</span>
                        {(item.start || item.detail) && (
                          <span className="text-sm text-[rgb(var(--text-secondary))]">
                            {item.start && (
                              <span className="tabular-nums">
                                {item.start}
                                {item.end ? `–${item.end}` : ''}
                              </span>
                            )}
                            {item.start && item.detail ? ' · ' : ''}
                            {item.detail}
                          </span>
                        )}
                        {item.warning && (
                          <span className="mt-0.5 flex items-start gap-1 text-sm text-[rgb(var(--state-warning-fg))]">
                            <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
                            {item.warning}
                          </span>
                        )}
                      </span>
                    </>
                  )
                  const row = cn('flex items-start gap-2 rounded-xl px-2 py-1.5', role.band.split(' ')[0])
                  return (
                    <li key={item.id}>
                      {press ? (
                        <button type="button" onClick={press} className={cn(row, 'min-h-11 w-full', focusRingInset)}>
                          {body}
                        </button>
                      ) : (
                        <div className={row}>{body}</div>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </li>
        )
      })}
    </ul>
  )
}
