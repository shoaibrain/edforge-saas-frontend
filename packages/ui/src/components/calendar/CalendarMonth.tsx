/**
 * CalendarMonth — one BS month as a grid (#717 CAL-0, calendar spec C1, C11).
 * The BS day is the large number, the AD day the small one; the week shows
 * every day, with the weekly day off quieter, never hidden.
 *
 * Props (contract for the calendar views):
 * - `year`, `month`: the BS month (month 1–12).
 * - `weekStartsOn`: 0 = Sunday (default) … 6.
 * - `daysOff`: weekdays that are the weekly day off (default `[6]`, Saturday).
 * - `today`, `selected`: AD days (YYYY-MM-DD). Today is an inverted circle;
 *   selected is a tint ring on a tint-soft fill.
 * - `marks`: by AD day — `exam` (a violet band under the day), `staff` (a plum
 *   dot), `event` (a dot), `closed` (holiday fill and the word "Closed"); or
 *   the shared key (SET-A5): `mark` from `markOf`, `dot`, and `label`, the
 *   mark's words for the day's accessible name.
 * - `onSelect(day, cell)`: a day in the month was pressed or chosen with Enter.
 * - `disabledDay(day)`: why an AD day can't be chosen ("no school"), said in its name; undefined when it can.
 * - `onMonthChange({ year, month })`: PageUp/PageDown, or arrows past the
 *   month's edge. Without it the keyboard stays inside the month.
 * - `size`: 'full' (BS and AD per day, legend) or 'compact' (BS only).
 * - `termBand`: a band above the grid: `label`, `detail`, `progress` 0–1 and
 *   equal `segments`.
 * - `legend`: show the legend (defaults to `size === 'full'`).
 * - `label`: accessible name of the grid (defaults to "Mangsir 2083").
 *
 * Keyboard: roving tabindex; arrows move a day or a week, Home/End go to the
 * week's ends, PageUp/PageDown change month.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { type BSDate, type CalendarCell, type SchoolMonths } from '@edforge/date-utils'
import { Bell } from 'lucide-react'
import { cn, focusRingInset } from '../../utils'
import { useSchoolMonths } from './kit'
import { useCalendarText } from './shared'
import { BELL_PIN_CLASSES, EVENT_DOT_CLASSES, MARK_CLASSES, TODAY_CLASSES, type CalendarMark } from './marks'

export interface CalendarDayMarks {
  exam?: boolean
  staff?: boolean
  event?: boolean
  closed?: boolean
  mark?: CalendarMark | null
  dot?: boolean
  /** A bell set on the date itself (SET-B7); say it in `label`. */
  pinned?: boolean
  label?: string
}

export interface CalendarTermBand {
  label: ReactNode
  detail?: ReactNode
  /** Share of the term gone, 0 to 1. */
  progress: number
  /** Equal parts of the band, e.g. one per month. @default 1 */
  segments?: number
}

export interface CalendarMonthProps {
  year: number
  month: number
  weekStartsOn?: number
  daysOff?: readonly number[]
  today?: string
  selected?: string | null
  marks?: Readonly<Record<string, CalendarDayMarks>>
  onSelect?: (day: string, cell: CalendarCell) => void
  disabledDay?: (day: string) => string | undefined
  onMonthChange?: (next: { year: number; month: number }) => void
  size?: 'compact' | 'full'
  termBand?: CalendarTermBand
  legend?: boolean
  label?: string
  className?: string
}

const sameBs = (a: BSDate, b: BSDate) => a.year === b.year && a.month === b.month && a.day === b.day

function addMonths(cal: SchoolMonths, bs: BSDate, by: number): BSDate {
  const index = bs.year * 12 + bs.month - 1 + by
  const year = Math.floor(index / 12)
  const month = (index % 12) + 1
  return { year, month, day: Math.min(bs.day, cal.days(year, month)) }
}

function TermBand({ band }: { band: CalendarTermBand }) {
  const parts = Math.max(1, band.segments ?? 1)
  const filled = Math.min(Math.max(band.progress, 0), 1) * parts
  return (
    <div className="mb-3 px-1">
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
        <span className="font-semibold text-[rgb(var(--text-primary))]">{band.label}</span>
        {band.detail && <span className="text-[rgb(var(--text-secondary))]">{band.detail}</span>}
      </div>
      <div className="flex gap-1" aria-hidden="true">
        {Array.from({ length: parts }, (_, i) => (
          <span key={i} className="h-1.5 flex-1 overflow-hidden rounded-full bg-[rgb(var(--cal-track))]">
            <span
              data-term-fill=""
              className="block h-full rounded-full bg-[rgb(var(--cal-term-band))]"
              // allow-presentation-style: the fill width is the measured share of the term
              style={{ width: `${Math.min(Math.max(filled - i, 0), 1) * 100}%` }}
            />
          </span>
        ))}
      </div>
    </div>
  )
}

export function CalendarMonth({
  year,
  month,
  weekStartsOn = 0,
  daysOff = [6],
  today,
  selected,
  marks,
  onSelect,
  disabledDay,
  onMonthChange,
  size = 'full',
  termBand,
  legend,
  label,
  className,
}: CalendarMonthProps) {
  const text = useCalendarText()
  const cal = useSchoolMonths()
  const weeks = useMemo(() => cal.matrix(year, month, weekStartsOn), [cal, year, month, weekStartsOn])
  const cells = useMemo(() => weeks.flat(), [weeks])
  const inMonth = cells.filter((c) => c.inMonth)
  const pick = (iso?: string | null) => (iso ? inMonth.find((c) => c.ad === iso)?.bs : undefined)
  const [focus, setFocus] = useState<BSDate | null>(null)
  const moved = useRef(false)
  const gridRef = useRef<HTMLDivElement>(null)
  const active = (focus && inMonth.find((c) => sameBs(c.bs, focus))?.bs) ?? pick(selected) ?? pick(today) ?? inMonth[0]?.bs
  const full = size === 'full'

  useEffect(() => {
    if (!moved.current || !active) return
    moved.current = false
    gridRef.current?.querySelector<HTMLElement>(`[data-bs="${active.year}-${active.month}-${active.day}"]`)?.focus()
  })

  const go = (target: BSDate) => {
    moved.current = true
    setFocus(target)
    if (target.year !== year || target.month !== month) onMonthChange?.({ year: target.year, month: target.month })
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!active) return
    const index = cells.findIndex((c) => sameBs(c.bs, active))
    const column = index % 7
    const step = (by: number) => {
      const next = cells[index + by]
      if (next?.inMonth) return go(next.bs)
      if (!onMonthChange) return
      if (next) return go(next.bs)
      const day = active.day + by
      if (day < 1) {
        const prev = addMonths(cal, { year, month, day: 1 }, -1)
        return go({ ...prev, day: cal.days(prev.year, prev.month) + day })
      }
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

  const dayLabel = (c: CalendarCell, m: CalendarDayMarks | undefined) =>
    [
      text.t('dayLabel', '{{weekday}}, {{day}} {{month}} {{year}} · {{ad}}', {
        weekday: text.weekday(c.weekday, 'long'),
        day: text.n(c.bs.day),
        month: text.month(c.bs.month),
        year: text.n(c.bs.year),
        ad: text.ad(c.ad),
      })
        // A Gregorian school has no second date to say.
        .replace(/ · $/, ''),
      m?.closed && text.t('closed', 'Closed'),
      m?.exam && text.t('exam', 'Exam'),
      m?.staff && text.t('staffDay', 'Staff day'),
      m?.event && text.t('event', 'Event'),
      m?.label,
    ]
      .filter(Boolean)
      .join(', ')

  return (
    <div className={className}>
      {termBand && <TermBand band={termBand} />}
      <div
        ref={gridRef}
        role="grid"
        aria-label={label ?? `${text.month(month)} ${text.n(year)}`}
        onKeyDown={onKeyDown}
        className="w-full"
      >
        <div role="row" className="grid grid-cols-7">
          {weeks[0]?.map((c) => (
            <div
              key={c.weekday}
              role="columnheader"
              aria-label={text.weekday(c.weekday, 'long')}
              className={cn(
                'text-center font-medium text-[rgb(var(--text-secondary))]',
                full ? 'py-1 text-xs' : 'pb-0.5 text-[0.5625rem] leading-3',
              )}
            >
              {full ? text.weekday(c.weekday) : text.weekday(c.weekday, 'narrow')}
            </div>
          ))}
        </div>
        {weeks.map((week, w) => (
          <div role="row" key={w} className="grid grid-cols-7">
            {week.map((c, i) => {
              const m = c.inMonth ? marks?.[c.ad] : undefined
              const isActive = !!active && sameBs(c.bs, active)
              const isToday = c.inMonth && c.ad === today
              const isSelected = c.inMonth && c.ad === selected
              const off = daysOff.includes(c.weekday)
              const barred = c.inMonth ? disabledDay?.(c.ad) : undefined
              const examBefore = i > 0 && !!marks?.[week[i - 1].ad]?.exam && week[i - 1].inMonth
              const examAfter = i < 6 && !!marks?.[week[i + 1].ad]?.exam && week[i + 1].inMonth
              return (
                <div role="gridcell" key={c.ad} aria-selected={c.inMonth ? isSelected : undefined} className="relative p-0.5">
                  <button
                    type="button"
                    data-bs={`${c.bs.year}-${c.bs.month}-${c.bs.day}`}
                    data-day={c.ad}
                    tabIndex={isActive && c.inMonth ? 0 : -1}
                    disabled={!c.inMonth || !!barred}
                    aria-current={isToday ? 'date' : undefined}
                    aria-label={barred ? `${dayLabel(c, m)}, ${barred}` : dayLabel(c, m)}
                    onClick={() => {
                      setFocus(c.bs)
                      onSelect?.(c.ad, c)
                    }}
                    className={cn(
                      'relative flex w-full flex-col items-center justify-center border-2 border-transparent disabled:cursor-default',
                      barred && 'opacity-40',
                      full ? 'min-h-[3.5rem] gap-0.5 rounded-[10px] pb-1.5 pt-1' : 'aspect-square min-h-0 rounded-[5px]',
                      isSelected
                        ? 'border-[rgb(var(--cal-selected-ring))] bg-[rgb(var(--cal-selected-fill))]'
                        : m?.closed && 'bg-[rgb(var(--cal-closed-fill))]',
                      focusRingInset,
                    )}
                  >
                    <span
                      data-bs-day=""
                      className={cn(
                        'relative flex items-center justify-center rounded-full font-semibold tabular-nums',
                        full ? 'h-8 min-w-8 px-1 text-lg' : 'h-[1.125rem] min-w-[1.125rem] px-0.5 text-[0.6875rem] leading-none',
                        isToday
                          ? TODAY_CLASSES
                          : !c.inMonth
                            ? 'text-[rgb(var(--cal-outside-text))]'
                            : m?.mark
                              ? MARK_CLASSES[m.mark]
                              : m?.closed
                              ? 'text-[rgb(var(--cal-closed-text))]'
                              : off
                                ? 'text-[rgb(var(--cal-day-off-text))]'
                                : 'text-[rgb(var(--text-primary))]',
                      )}
                    >
                      {text.n(c.bs.day)}
                      {m?.dot && <span aria-hidden="true" data-mark="dot" className={EVENT_DOT_CLASSES} />}
                    </span>
                    {full && (
                      <span
                        aria-hidden="true"
                        className={cn(
                          'text-xs leading-none tabular-nums',
                          c.inMonth ? 'text-[rgb(var(--text-secondary))]' : 'text-[rgb(var(--cal-outside-text))]',
                        )}
                      >
                        {!c.inMonth && c.bs.day === 1 ? text.month(c.bs.month) : text.ad(c.ad)}
                      </span>
                    )}
                    {m?.pinned && <Bell aria-hidden="true" data-mark="bell" strokeWidth={2.6} className={BELL_PIN_CLASSES} />}
                    {(m?.staff || m?.event) && (
                      <span aria-hidden="true" className="absolute end-1.5 top-1.5 flex gap-0.5">
                        {m.staff && <span data-mark="staff" className="h-1.5 w-1.5 rounded-full bg-[rgb(var(--cal-staff))]" />}
                        {m.event && <span data-mark="event" className="h-1.5 w-1.5 rounded-full bg-[rgb(var(--cal-event))]" />}
                      </span>
                    )}
                  </button>
                  {m?.exam && (
                    <span
                      aria-hidden="true"
                      data-mark="exam"
                      className={cn(
                        'pointer-events-none absolute bottom-0 h-0.75 bg-[rgb(var(--cal-exam))]',
                        examBefore ? 'start-0' : 'start-1.5 rounded-s-full',
                        examAfter ? 'end-0' : 'end-1.5 rounded-e-full',
                      )}
                    />
                  )}
                </div>
              )
            })}
          </div>
        ))}
      </div>
      {(legend ?? full) && (
        <ul className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-xs text-[rgb(var(--text-secondary))]">
          <li className="flex items-center gap-1.5">
            <span aria-hidden="true" className="h-0.75 w-5 rounded-full bg-[rgb(var(--cal-exam))]" />
            {text.t('exam', 'Exam')}
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[rgb(var(--cal-staff))]" />
            {text.t('staffDay', 'Staff day')}
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[rgb(var(--cal-event))]" />
            {text.t('event', 'Event')}
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden="true" className="h-3.5 w-3.5 rounded bg-[rgb(var(--cal-closed-fill))]" />
            {text.t('schoolClosed', 'School closed')}
          </li>
        </ul>
      )}
    </div>
  )
}
