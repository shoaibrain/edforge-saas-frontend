/**
 * MonthView — the calendar app's month (#717 CK-03a, board N1). BS weeks with
 * the AD day small; closures filled and named; multi-day items as bands packed
 * by `layoutAllDay`; timed items as chips; "+N more" when a day overflows; the
 * weekly day off quieter, never hidden. Data comes in props only.
 *
 * Every month has its real length (29 to 32 days, §10.2) in fixed weeks of
 * seven: days of the months either side are dimmed, and the next month's
 * first day carries its name ("1 Magh", N10). A provisional closure (§10.3)
 * is outlined and hatched, with the word.
 *
 * Keyboard: roving focus on the day numbers; arrows move a day or a week,
 * Home/End go to the week's ends, PageUp/PageDown change month.
 */
import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import {
  addIsoDays,
  layoutAllDay,
  type BSDate,
  type CalendarCell,
  type SchoolMonths,
} from '@edforge/date-utils'
import { cn, focusRingInset } from '../../utils'
import { EventChip } from './EventChip'
import { PROVISIONAL_CLASSES, useCalendarKitText, useSchoolMonths, type CalendarEvent } from './kit'

export interface MonthViewProps {
  /** BS year and month (1–12). */
  year: number
  month: number
  weekStartsOn?: number
  /** Weekdays that are the weekly day off. @default [6] */
  daysOff?: readonly number[]
  /** AD days, YYYY-MM-DD. */
  today?: string
  selected?: string | null
  /** Everything on the month; `closure` items fill their days instead of drawing a band. */
  events: readonly CalendarEvent[]
  /** All-day lanes per week before "+N more". @default 2 */
  maxLanes?: number
  /** Rows a day holds in all, lanes plus timed chips. @default 3 */
  maxRows?: number
  onSelectDay?: (day: string, cell: CalendarCell) => void
  onSelectEvent?: (event: CalendarEvent) => void
  /** "+N more" pressed; falls back to `onSelectDay`. */
  onMore?: (day: string) => void
  onMonthChange?: (next: { year: number; month: number }) => void
  label?: string
  className?: string
}

const LANE_REM = 1.75
const sameBs = (a: BSDate, b: BSDate) => a.year === b.year && a.month === b.month && a.day === b.day
const endOf = (e: CalendarEvent) => (e.end && e.end > e.start ? e.end : e.start)

function addMonths(cal: SchoolMonths, bs: BSDate, by: number): BSDate {
  const index = bs.year * 12 + bs.month - 1 + by
  const year = Math.floor(index / 12)
  const month = (index % 12) + 1
  return { year, month, day: Math.min(bs.day, cal.days(year, month)) }
}

export function MonthView({
  year,
  month,
  weekStartsOn = 0,
  daysOff = [6],
  today,
  selected,
  events,
  maxLanes = 2,
  maxRows = 3,
  onSelectDay,
  onSelectEvent,
  onMore,
  onMonthChange,
  label,
  className,
}: MonthViewProps) {
  const text = useCalendarKitText()
  const cal = useSchoolMonths()
  const weeks = useMemo(() => cal.matrix(year, month, weekStartsOn), [cal, year, month, weekStartsOn])
  const cells = useMemo(() => weeks.flat(), [weeks])

  const { closures, bands, timed } = useMemo(() => {
    const closures = new Map<string, CalendarEvent>()
    const bands: CalendarEvent[] = []
    const timed = new Map<string, CalendarEvent[]>()
    for (const e of events) {
      if (e.role === 'closure') {
        for (let d = e.start; d <= endOf(e); d = addIsoDays(d, 1)) if (!closures.has(d)) closures.set(d, e)
      } else if (e.time) {
        timed.set(e.start, [...(timed.get(e.start) ?? []), e])
      } else {
        bands.push(e)
      }
    }
    for (const list of timed.values()) list.sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''))
    return { closures, bands, timed }
  }, [events])

  const layout = useMemo(() => layoutAllDay(bands, weeks, maxLanes), [bands, weeks, maxLanes])

  const inMonth = cells.filter((c) => c.inMonth)
  const pick = (iso?: string | null) => (iso ? inMonth.find((c) => c.ad === iso)?.bs : undefined)
  const [focus, setFocus] = useState<BSDate | null>(null)
  const moved = useRef(false)
  const gridRef = useRef<HTMLDivElement>(null)
  const active = (focus && inMonth.find((c) => sameBs(c.bs, focus))?.bs) ?? pick(selected) ?? pick(today) ?? inMonth[0]?.bs

  useLayoutEffect(() => {
    // A move into another month waits for the parent to show that month, then focuses the day there. In the same
    // commit: the old day is gone by then, and a key pressed while focus rests on the page would be lost.
    if (!moved.current || !focus || !inMonth.some((c) => sameBs(c.bs, focus))) return
    moved.current = false
    gridRef.current?.querySelector<HTMLElement>(`[data-bs="${focus.year}-${focus.month}-${focus.day}"]`)?.focus()
  })

  const go = (target: BSDate) => {
    moved.current = true
    setFocus(target)
    if (target.year !== year || target.month !== month) onMonthChange?.({ year: target.year, month: target.month })
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!active || !(e.target as HTMLElement).dataset.bs) return
    // A month change is on its way: a key repeated before it lands must not move from a stale day.
    if (moved.current && focus && !inMonth.some((c) => sameBs(c.bs, focus))) return e.preventDefault()
    const index = cells.findIndex((c) => sameBs(c.bs, active))
    const column = index % 7
    const step = (by: number) => {
      const next = cells[index + by]
      if (next?.inMonth || (next && onMonthChange)) return go(next.bs)
      if (!onMonthChange) return
      const day = active.day + by
      const prev = addMonths(cal, { year, month, day: 1 }, -1)
      if (day < 1) return go({ ...prev, day: cal.days(prev.year, prev.month) + day })
      go({ ...addMonths(cal, { year, month, day: 1 }, 1), day: day - cal.days(year, month) })
    }
    const keys: Record<string, () => void> = {
      ArrowLeft: () => step(-1),
      ArrowRight: () => step(1),
      ArrowUp: () => step(-7),
      ArrowDown: () => step(7),
      Home: () => go((cells.slice(index - column, index + 1).find((c) => c.inMonth) ?? cells[index]).bs),
      End: () => go((cells.slice(index, index - column + 7).reverse().find((c) => c.inMonth) ?? cells[index]).bs),
      PageUp: () => onMonthChange && go(addMonths(cal, active, -1)),
      PageDown: () => onMonthChange && go(addMonths(cal, active, 1)),
    }
    const run = keys[e.key]
    if (run) {
      e.preventDefault()
      run()
    }
  }

  const small = text.ne ? 'text-[0.8125rem]' : 'text-xs'

  const dayLabel = (c: CalendarCell, closure: CalendarEvent | undefined, count: number) =>
    [
      text.t('month.dayLabel', '{{weekday}}, {{day}} {{month}} {{year}} · {{ad}}', {
        weekday: text.weekday(c.weekday, 'long'),
        day: text.n(c.bs.day),
        month: text.month(c.bs.month),
        year: text.n(c.bs.year),
        ad: text.adDay(c.ad, true),
      })
        // A Gregorian school has no second date to say.
        .replace(/ · $/, ''),
      closure && text.t('month.closedNamed', '{{name}} · closed', { name: closure.title }),
      closure?.provisional && text.provisional(),
      count > 0 && text.n(count),
    ]
      .filter(Boolean)
      .join(', ')

  return (
    <div
      ref={gridRef}
      role="grid"
      aria-label={label ?? text.monthYear(year, month)}
      onKeyDown={onKeyDown}
      className={cn('w-full overflow-hidden border-t border-[rgb(var(--cal-separator))]', className)}
    >
      <div role="row" className="grid grid-cols-7 border-b border-[rgb(var(--cal-separator))] bg-[rgb(var(--background-primary))]">
        {weeks[0]?.map((c) => {
          const off = daysOff.includes(c.weekday)
          return (
            <div
              key={c.weekday}
              role="columnheader"
              aria-label={text.weekday(c.weekday, 'long')}
              className={cn(
                'truncate px-3 py-2 text-start text-sm font-medium',
                off ? 'text-[rgb(var(--cal-day-off-text))]' : 'text-[rgb(var(--text-secondary))]',
              )}
            >
              {/* The day off reads in each of its cells ("Day off"), so the header keeps to the weekday's name. */}
              {text.weekday(c.weekday)}
            </div>
          )
        })}
      </div>
      {weeks.map((week, w) => {
        const row = layout[w]
        const lanes = row?.lanes ?? 0
        return (
          <div key={week[0].ad} className="relative">
            <div role="row" className="grid grid-cols-7">
              {week.map((c, i) => {
                const closure = closures.get(c.ad)
                const dayTimed = closure ? [] : (timed.get(c.ad) ?? [])
                const coveredLanes = row?.segments.filter((s) => i >= s.column && i < s.column + s.span).length ?? 0
                const room = Math.max(0, maxRows - lanes)
                const shown = dayTimed.slice(0, room)
                const more = (row?.hidden[i] ?? 0) + dayTimed.length - shown.length
                const isActive = !!active && c.inMonth && sameBs(c.bs, active)
                const isToday = c.ad === today
                const isSelected = c.inMonth && c.ad === selected
                const off = daysOff.includes(c.weekday)
                return (
                  <div
                    role="gridcell"
                    key={c.ad}
                    aria-selected={c.inMonth ? isSelected : undefined}
                    data-day={c.ad}
                    data-closed={closure ? '' : undefined}
                    data-provisional={closure?.provisional ? '' : undefined}
                    onClick={() => c.inMonth && onSelectDay?.(c.ad, c)}
                    className={cn(
                      '@container flex min-h-[7.5rem] min-w-0 flex-col gap-1 border-b border-[rgb(var(--cal-separator))] px-1.5 pb-1.5 pt-1',
                      i > 0 && 'border-s',
                      isSelected
                        ? 'outline outline-2 -outline-offset-2 outline-[rgb(var(--cal-selected-ring))] bg-[rgb(var(--cal-selected-fill))]'
                        : closure || !c.inMonth
                          ? 'bg-[rgb(var(--cal-closed-fill))]'
                          : 'bg-[rgb(var(--background-primary))]',
                      closure?.provisional && PROVISIONAL_CLASSES,
                    )}
                  >
                    <div className="flex flex-col items-start px-1">
                      <button
                        type="button"
                        data-bs={`${c.bs.year}-${c.bs.month}-${c.bs.day}`}
                        tabIndex={isActive ? 0 : -1}
                        aria-current={isToday ? 'date' : undefined}
                        aria-label={dayLabel(c, closure, coveredLanes + dayTimed.length)}
                        onClick={(e) => {
                          e.stopPropagation()
                          setFocus(c.bs)
                          onSelectDay?.(c.ad, c)
                        }}
                        className={cn(
                          'flex h-8 min-w-8 items-center justify-center rounded-full px-1 text-lg font-semibold tabular-nums',
                          isToday
                            ? 'bg-[rgb(var(--cal-today))] text-[rgb(var(--cal-on-today))]'
                            : !c.inMonth
                              ? 'text-[rgb(var(--cal-outside-text))]'
                              : closure
                                ? 'text-[rgb(var(--cal-closed-text))]'
                                : off
                                  ? 'text-[rgb(var(--cal-day-off-text))]'
                                  : 'text-[rgb(var(--text-primary))]',
                          focusRingInset,
                        )}
                      >
                        {text.n(c.bs.day)}
                      </button>
                      <span
                        aria-hidden="true"
                        className={cn(
                          'whitespace-nowrap px-1 leading-4 tabular-nums',
                          small,
                          c.inMonth ? 'text-[rgb(var(--text-secondary))]' : 'text-[rgb(var(--cal-outside-text))]',
                        )}
                      >
                        {!c.inMonth && c.bs.day === 1 ? (
                          text.month(c.bs.month)
                        ) : (
                          <>
                            {/* A narrow cell keeps the AD day on one line: its number alone, the month only on the 1st. */}
                            <span className="hidden @min-[6.5rem]:inline">{text.adDay(c.ad)}</span>
                            <span className="@min-[6.5rem]:hidden">{c.ad.endsWith('-01') ? text.adDay(c.ad) : text.n(Number(c.ad.slice(8, 10)))}</span>
                          </>
                        )}
                      </span>
                    </div>
                    {/* allow-presentation-style: room for this week's all-day lanes, drawn in the overlay below */}
                    {lanes > 0 && <div aria-hidden="true" className="shrink-0" style={{ height: `${lanes * LANE_REM}rem` }} />}
                    {closure && (
                      <p className="m-0 line-clamp-2 hyphens-auto px-1 text-sm font-medium text-[rgb(var(--cal-closed-text))] wrap-break-word" title={closure.title}>
                        {text.t('month.closedNamed', '{{name}} · closed', { name: closure.title })}
                      </p>
                    )}
                    {closure?.provisional && (
                      <span className="mx-1 self-start rounded border border-current px-1 text-sm font-medium leading-4 text-[rgb(var(--text-secondary))]">
                        {text.provisional()}
                      </span>
                    )}
                    {!closure && off && c.inMonth && dayTimed.length === 0 && coveredLanes === 0 && (
                      <p className="m-0 px-1 text-sm text-[rgb(var(--text-tertiary))]">{text.t('month.dayOff', 'Day off')}</p>
                    )}
                    {shown.map((e) => (
                      <EventChip key={e.id} event={e} variant="dot" onSelect={onSelectEvent} />
                    ))}
                    {more > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          if (onMore) onMore(c.ad)
                          else onSelectDay?.(c.ad, c)
                        }}
                        aria-label={text.t('month.moreLabel', '{{n}} more items on {{day}}', {
                          count: more,
                          n: text.n(more),
                          day: `${text.n(c.bs.day)} ${text.month(c.bs.month)}`,
                        })}
                        className={cn(
                          'self-start rounded-md px-1 text-sm font-medium text-[rgb(var(--text-secondary))] hover:text-[rgb(var(--text-primary))]',
                          focusRingInset,
                        )}
                      >
                        {text.t('month.more', '+{{n}} more', { n: text.n(more) })}
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
            {row && row.segments.length > 0 && (
              <div className="pointer-events-none absolute inset-x-0 top-14 grid grid-cols-7 gap-y-1 px-1.5">
                {row.segments.map((s) => (
                  <div
                    key={`${s.item.id}-${w}`}
                    className="pointer-events-auto min-w-0 px-0.5"
                    // allow-presentation-style: the band's columns and lane come from layoutAllDay
                    style={{ gridColumn: `${s.column + 1} / span ${s.span}`, gridRow: s.lane + 1 }}
                  >
                    <EventChip
                      event={s.item}
                      variant={s.item.role === 'fee' && s.span === 1 && !s.continuesBefore && !s.continuesAfter ? 'dot' : 'band'}
                      continuesBefore={s.continuesBefore}
                      continuesAfter={s.continuesAfter}
                      onSelect={onSelectEvent}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
