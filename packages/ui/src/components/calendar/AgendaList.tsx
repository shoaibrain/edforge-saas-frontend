/**
 * AgendaList — dated items grouped by week and month (#717 CAL-0, calendar
 * spec C2). Groups: "This week · 14 to 20 Mangsir", "Later in Mangsir", then
 * one group per later BS month ("Poush 2083"). Each row: the BS day (or
 * range) over its short weekday, title, detail and a tag by role.
 *
 * Props (contract):
 * - `items`: `{ id, start, end?, title, detail?, kind?, onPress? }`; `start`
 *   and `end` (inclusive) are AD days 'YYYY-MM-DD'. `kind` picks the tag:
 *   'exam' (violet), 'staff' (plum), 'event' (neutral), 'closed' (grey).
 * - `today`: AD day; decides this week and this month.
 * - `weekStartsOn`: 0 = Sunday (default).
 * - `label`: accessible name of the whole list.
 */
import type { ReactNode } from 'react'
import { addIsoDays, bsOf } from '@edforge/date-utils'
import { cn, focusRingInset } from '../../utils'
import { useCalendarText, weekdayOf, type CalendarText } from './shared'

export type AgendaKind = 'exam' | 'staff' | 'event' | 'closed'

export interface AgendaItem {
  id: string
  start: string
  end?: string
  title: ReactNode
  detail?: ReactNode
  kind?: AgendaKind
  onPress?: () => void
}

export interface AgendaListProps {
  items: readonly AgendaItem[]
  today: string
  weekStartsOn?: number
  label?: string
  className?: string
}

const TAGS: Record<AgendaKind, { key: string; fallback: string; tone: string }> = {
  exam: { key: 'exam', fallback: 'Exam', tone: 'bg-[rgb(var(--cal-exam-soft))] text-[rgb(var(--cal-exam-ink))]' },
  staff: { key: 'staffDay', fallback: 'Staff day', tone: 'bg-[rgb(var(--cal-staff-soft))] text-[rgb(var(--cal-staff-ink))]' },
  event: { key: 'event', fallback: 'Event', tone: 'bg-[rgb(var(--cal-track))] text-[rgb(var(--text-secondary))]' },
  closed: { key: 'closed', fallback: 'Closed', tone: 'bg-[rgb(var(--cal-closed-fill))] text-[rgb(var(--cal-closed-text))]' },
}

interface Group {
  key: string
  title: string
  items: AgendaItem[]
}

function rangeText(from: string, to: string, text: CalendarText): string {
  const a = bsOf(from)
  const b = bsOf(to)
  if (!a || !b) return ''
  return a.month === b.month
    ? text.t('rangeSameMonth', '{{from}} to {{to}} {{month}}', { from: text.n(a.day), to: text.n(b.day), month: text.month(a.month) })
    : text.t('rangeTwoMonths', '{{from}} {{fromMonth}} to {{to}} {{toMonth}}', {
        from: text.n(a.day),
        fromMonth: text.month(a.month),
        to: text.n(b.day),
        toMonth: text.month(b.month),
      })
}

function groupItems(items: readonly AgendaItem[], today: string, weekStartsOn: number, text: CalendarText): Group[] {
  const weekStart = addIsoDays(today, -((weekdayOf(today) - weekStartsOn + 7) % 7))
  const weekEnd = addIsoDays(weekStart, 6)
  const now = bsOf(today)
  const groups: Group[] = []
  for (const item of [...items].sort((x, y) => x.start.localeCompare(y.start))) {
    const bs = bsOf(item.start)
    const end = item.end ?? item.start
    let key: string
    let title: string
    if (item.start <= weekEnd && end >= weekStart) {
      key = 'week'
      title = text.t('thisWeek', 'This week · {{range}}', { range: rangeText(weekStart, weekEnd, text) })
    } else if (bs && now && bs.year === now.year && bs.month === now.month && item.start > weekEnd) {
      key = 'later'
      title = text.t('laterIn', 'Later in {{month}}', { month: text.month(now.month) })
    } else if (bs) {
      key = `${bs.year}-${bs.month}`
      title = text.t('monthYear', '{{month}} {{year}}', { month: text.month(bs.month), year: text.n(bs.year) })
    } else {
      key = 'other'
      title = ''
    }
    const group = groups.find((g) => g.key === key)
    if (group) group.items.push(item)
    else groups.push({ key, title, items: [item] })
  }
  return groups
}

export function AgendaList({ items, today, weekStartsOn = 0, label, className }: AgendaListProps) {
  const text = useCalendarText()
  const groups = groupItems(items, today, weekStartsOn, text)
  const caps = text.ne ? '' : 'uppercase'

  return (
    <div aria-label={label} role={label ? 'region' : undefined} className={cn('flex flex-col gap-4', className)}>
      {groups.map((group) => (
        <section key={group.key} aria-label={group.title || undefined}>
          {group.title && (
            <h3 className="ef-hig-section-header m-0 px-4 pb-1.5 text-xs font-semibold text-[rgb(var(--text-tertiary))]">{group.title}</h3>
          )}
          <ul className="overflow-hidden rounded-2xl bg-[rgb(var(--background-secondary))]">
            {group.items.map((item, i) => {
              const a = bsOf(item.start)
              const b = item.end && item.end !== item.start ? bsOf(item.end) : null
              const tag = item.kind ? TAGS[item.kind] : null
              const body = (
                <>
                  <span className="flex w-14 shrink-0 flex-col items-center text-center">
                    <span className="text-2xl font-semibold leading-tight tabular-nums text-[rgb(var(--text-primary))]">
                      {a ? text.n(a.day) : ''}
                      {b && `–${text.n(b.day)}`}
                    </span>
                    <span className={cn('text-xs text-[rgb(var(--text-secondary))]', caps)}>
                      {text.weekday(weekdayOf(item.start))}
                      {b && `–${text.weekday(weekdayOf(item.end!))}`}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold text-[rgb(var(--text-primary))]">{item.title}</span>
                    {item.detail && <span className="block text-sm text-[rgb(var(--text-secondary))]">{item.detail}</span>}
                  </span>
                  {tag && (
                    <span data-tag={item.kind} className={cn('shrink-0 rounded-lg px-2.5 py-1 text-sm font-semibold', tag.tone)}>
                      {text.t(tag.key, tag.fallback)}
                    </span>
                  )}
                </>
              )
              const rowClass = 'flex w-full min-h-14 items-center gap-3 px-4 py-2.5 text-start'
              return (
                <li key={item.id} className={i > 0 ? 'border-t border-[rgb(var(--cal-separator))]' : undefined}>
                  {item.onPress ? (
                    <button type="button" onClick={item.onPress} className={cn(rowClass, focusRingInset)}>
                      {body}
                    </button>
                  ) : (
                    <div className={rowClass}>{body}</div>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
