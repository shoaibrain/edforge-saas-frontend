/**
 * Schedule (#717 CA-05, board N6): the days that have something on them,
 * under month headers, from the loaded months; today always shows with its
 * status. Search filters what is loaded. A long list renders in steps as it
 * scrolls, so a busy term never mounts hundreds of rows at once.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { CALENDAR_ROLE_CLASSES, EventChip, SearchBar, type CalendarEvent } from '@edforge/ui'
import type { SchoolMonths } from '@edforge/date-utils'
import type { LayeredEvent } from '../../lib/calendar/source'
import type { MonthData } from '../../lib/calendar/useCalendarRanges'
import { cn } from '../../lib/utils'
import { usePageText, type PageText } from './text'

export interface SchedulePaneProps {
  months: readonly MonthData[]
  today: string
  query: string
  onQuery: (query: string) => void
  phone: boolean
  loading: boolean
  onSelectEvent: (event: CalendarEvent) => void
}

interface DayGroup {
  day: string
  items: LayeredEvent[]
}

interface MonthGroup {
  key: string
  year: number
  month: number
  days: DayGroup[]
}

export const SCHEDULE_STEP = 40

/** Loaded events by the day they start (or the first loaded day), filtered by the search, grouped by the school's months. */
export function scheduleGroups(months: readonly MonthData[], today: string, query: string, calendar: SchoolMonths): MonthGroup[] {
  if (months.length === 0) return []
  const first = months[0].range.start
  const last = months[months.length - 1].range.end
  const needle = query.trim().toLocaleLowerCase()
  const byDay = new Map<string, LayeredEvent[]>()
  const seen = new Set<string>()
  for (const m of months) {
    for (const e of m.events) {
      if (seen.has(e.id)) continue
      seen.add(e.id)
      if (needle && !e.title.toLocaleLowerCase().includes(needle)) continue
      const day = e.start < first ? first : e.start
      byDay.set(day, [...(byDay.get(day) ?? []), e])
    }
  }
  if (!needle && today >= first && today <= last && !byDay.has(today)) byDay.set(today, [])

  const groups: MonthGroup[] = []
  for (const day of [...byDay.keys()].sort()) {
    const bs = calendar.of(day)
    if (!bs) continue
    const key = `${bs.year}-${bs.month}`
    let group = groups[groups.length - 1]
    if (!group || group.key !== key) {
      group = { key, year: bs.year, month: bs.month, days: [] }
      groups.push(group)
    }
    group.days.push({ day, items: byDay.get(day)! })
  }
  return groups
}

function todayStatus(months: readonly MonthData[], today: string, text: PageText): string {
  const status = months.find((m) => m.days[today])?.days[today]
  if (!status) return text.t('day.nothing')
  if (status.instructional) return text.t('day.schoolDayNothing')
  return status.reason === 'weekend' ? text.t('month.dayOff') : text.t('month.closed')
}

function DayRow({ group, today, text, months, onSelectEvent }: { group: DayGroup; today: string; text: PageText; months: readonly MonthData[]; onSelectEvent: (e: CalendarEvent) => void }) {
  const isToday = group.day === today
  const bs = text.months.of(group.day)
  return (
    <li className="flex gap-3 border-t border-[rgb(var(--cal-separator))] px-4 py-3 first:border-t-0" data-day={group.day}>
      <div className="flex w-12 shrink-0 flex-col items-center">
        <span
          aria-current={isToday ? 'date' : undefined}
          className={cn(
            'flex h-11 min-w-11 items-center justify-center rounded-full text-2xl font-semibold tabular-nums',
            isToday ? 'bg-[rgb(var(--cal-today))] text-[rgb(var(--cal-on-today))]' : 'text-[rgb(var(--text-primary))]',
          )}
        >
          {bs ? text.n(bs.day) : ''}
        </span>
        <span className={cn('text-sm text-[rgb(var(--text-secondary))]', !text.ne && 'uppercase')}>{text.weekday(group.day)}</span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5">
        {group.items.length === 0 && <p className="m-0 text-base text-[rgb(var(--text-secondary))]">{todayStatus(months, today, text)}</p>}
        {group.items.map((e) => {
          const span = e.end && e.end !== e.start ? text.span(e.start, e.end) : null
          const band = !e.time && e.role !== 'event'
          return (
            <div key={e.id} className="min-w-0">
              <EventChip
                event={e.role === 'closure' ? { ...e, title: text.t('month.closedNamed', { name: e.title }) } : e}
                variant={band ? 'band' : 'dot'}
                onSelect={() => onSelectEvent(e)}
                className={cn('min-h-11 text-base', band && 'py-2')}
              />
              {span && (
                <p className={cn('m-0 ps-4 text-sm', band ? CALENDAR_ROLE_CLASSES[e.role].ink : 'text-[rgb(var(--text-secondary))]')}>{span}</p>
              )}
            </div>
          )
        })}
      </div>
    </li>
  )
}

export default function SchedulePane({ months, today, query, onQuery, phone, loading, onSelectEvent }: SchedulePaneProps) {
  const text = usePageText()
  const groups = useMemo(() => scheduleGroups(months, today, query, text.months), [months, today, query, text.months])
  const total = groups.reduce((n, g) => n + g.days.length, 0)
  const [limit, setLimit] = useState(SCHEDULE_STEP)
  const sentinel = useRef<HTMLDivElement>(null)

  useEffect(() => setLimit(SCHEDULE_STEP), [query])

  useEffect(() => {
    const el = sentinel.current
    if (!el || limit >= total) return
    if (typeof IntersectionObserver === 'undefined') {
      setLimit(total)
      return
    }
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setLimit((l) => l + SCHEDULE_STEP))
    observer.observe(el)
    return () => observer.disconnect()
  }, [limit, total])

  let budget = limit
  const shown = groups
    .map((g) => {
      const days = g.days.slice(0, Math.max(0, budget))
      budget -= days.length
      return { ...g, days }
    })
    .filter((g) => g.days.length > 0)

  return (
    <div className={cn('flex flex-col gap-4', !phone && 'px-5 pb-6')}>
      {phone && <SearchBar value={query} onChange={onQuery} minChars={1} placeholder={text.t('search.placeholder')} />}
      {loading && groups.length === 0 && (
        <p role="status" className="m-0 px-4 text-base text-[rgb(var(--text-secondary))]">
          {text.t('loading')}
        </p>
      )}
      {!loading && groups.length === 0 && (
        <p role="status" className="m-0 px-4 text-base text-[rgb(var(--text-secondary))]">
          {query.trim() ? text.t('schedule.noMatch', { query: query.trim() }) : text.t('schedule.empty')}
        </p>
      )}
      {shown.map((g) => (
        <section key={g.key} aria-label={text.monthYear(g.year, g.month)}>
          <h2 className="ef-hig-section-header m-0 px-4 pb-1.5 font-semibold">
            {text.monthYear(g.year, g.month)}
          </h2>
          <ul className="m-0 list-none overflow-hidden rounded-2xl bg-[rgb(var(--background-secondary))] p-0">
            {g.days.map((d) => (
              <DayRow key={d.day} group={d} today={today} text={text} months={months} onSelectEvent={onSelectEvent} />
            ))}
          </ul>
        </section>
      ))}
      {limit < total && <div ref={sentinel} aria-hidden="true" className="h-px" />}
      {phone && (
        // Upright, the dock's Back circle floats at the bottom left, over the rows' weekday column. The rows fade out
        // under it, so no weekday shows through beside the circle (HQ QA); the list's end still scrolls clear of it.
        // guardrail-allow style/decorative-gradient: the fade that keeps rows legible beside the dock's Back circle, there before this change
        <div aria-hidden="true" data-scroll-edge="" className="pointer-events-none fixed inset-x-0 bottom-0 z-30 hidden h-28 bg-linear-to-t from-[var(--shell-page-bg)] from-45% to-transparent phone:block" />
      )}
    </div>
  )
}
