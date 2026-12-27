import { useEffect, useMemo, useRef, useState } from 'react'
import { cn, focusRingInset } from '../../utils'
import type { CalendarCell } from '@edforge/date-utils'

export type GridMark = 'exam' | 'event' | 'due'
export type HeatState = 'present' | 'absent' | 'none' | 1 | 2 | 3 | 4

export interface CalendarGridProps {
  days: readonly CalendarCell[]
  density: 'week' | 'month' | 'full' | 'heat' | 'strip'
  marks?: (day: CalendarCell) => readonly GridMark[]
  heat?: (day: CalendarCell) => HeatState | undefined
  closed?: (day: CalendarCell) => boolean
  /** Days that cannot be picked: not focusable by arrows, dimmed, `disabled`. */
  disabled?: (day: CalendarCell) => boolean
  /**
   * Page Up / Page Down move by month: when given, they call this instead of stepping 28 days,
   * and an arrow onto a day outside the month calls it too, then focuses that day in the new month.
   */
  onPage?: (direction: -1 | 1) => void
  today?: string
  daysOff?: readonly number[]
  selection?: 'none' | 'single' | 'range'
  value?: string | { start: string; end: string } | null
  onChange?: (value: string | { start: string; end: string }) => void
  label: string
  dayLabel?: (day: CalendarCell) => string
  edgeLabel?: (day: CalendarCell) => string | undefined
  /** Which numeral the heat cells print: the BS day (default) or the AD day of month. */
  numeral?: 'bs' | 'ad'
  /** Month density: print the AD day of month in small type beneath the BS day (#1222). */
  adBeneath?: boolean
}

const DOT_COLOR: Record<GridMark, string> = {
  exam: 'bg-[rgb(var(--area-academics-mark))]',
  event: 'bg-[rgb(var(--crayon-gold))]',
  due: 'bg-[rgb(var(--area-finance-mark))]',
}

/** Indices from `from` toward `to`, both included. */
function range(from: number, to: number): number[] {
  const out: number[] = []
  for (let i = from; from <= to ? i <= to : i >= to; i += from <= to ? 1 : -1) out.push(i)
  return out
}

function heatFill(state: HeatState | undefined): string | undefined {
  if (state === 'present') return 'bg-[rgb(var(--state-success-mark)/0.25)]'
  if (state === 'absent') return 'bg-[rgb(var(--state-danger-mark)/0.25)]'
  if (state === 'none') return 'bg-[rgb(var(--background-tertiary))]'
  if (state === 1) return 'bg-[rgb(var(--area-finance-mark)/0.15)]'
  if (state === 2) return 'bg-[rgb(var(--area-finance-mark)/0.3)]'
  if (state === 3) return 'bg-[rgb(var(--area-finance-mark)/0.5)]'
  if (state === 4) return 'bg-[rgb(var(--area-finance-mark)/0.75)]'
  return undefined
}

export function CalendarGrid(props: CalendarGridProps) {
  const {
    days,
    density,
    marks,
    heat,
    closed,
    disabled,
    onPage,
    today,
    daysOff = [6],
    selection = 'none',
    value,
    onChange,
    label,
    dayLabel,
    edgeLabel,
    numeral = 'bs',
    adBeneath = false,
  } = props
  const containerRef = useRef<HTMLDivElement>(null)
  // Roving tabindex: the tab stop follows the day that last had focus.
  const [activeAd, setActiveAd] = useState<string | null>(null)
  // Where focus goes once a month change (onPage) brings in the new days.
  const pending = useRef<{ ad?: string; day?: number } | null>(null)

  const isSelected = (ad: string): boolean => {
    if (selection === 'none' || value == null) return false
    if (selection === 'single') return value === ad
    if (typeof value === 'object') {
      const { start, end } = value
      if (!start || !end) return ad === start
      const lo = start <= end ? start : end
      const hi = start <= end ? end : start
      return ad >= lo && ad <= hi
    }
    return false
  }

  const isInRange = (ad: string): boolean => {
    if (selection !== 'range' || typeof value !== 'object' || value == null) return false
    const { start, end } = value
    if (!start || !end) return false
    const lo = start <= end ? start : end
    const hi = start <= end ? end : start
    return ad >= lo && ad <= hi
  }

  const tabbableAd = useMemo(() => {
    const has = (ad: string) => days.some((d) => d.ad === ad && !disabled?.(d))
    if (activeAd && has(activeAd)) return activeAd
    if (selection !== 'none' && value != null) {
      if (typeof value === 'string' && has(value)) return value
      if (typeof value === 'object' && value.start && has(value.start)) return value.start
    }
    if (today && has(today)) return today
    const firstInMonth = days.find((d) => d.inMonth && !disabled?.(d))
    return (firstInMonth ?? days.find((d) => !disabled?.(d)) ?? days[0])?.ad
  }, [days, selection, value, today, disabled, activeAd])

  const spoken = (day: CalendarCell): string => {
    if (dayLabel) return dayLabel(day)
    const parts = [`${day.bs.day} ${day.ad}`]
    if (closed?.(day)) parts.push('closed')
    const m = marks?.(day) ?? []
    if (m.includes('exam')) parts.push('exam')
    if (m.includes('event')) parts.push('event')
    if (m.includes('due')) parts.push('due')
    const h = heat?.(day)
    if (h === 'absent') parts.push('absent')
    else if (h === 'present') parts.push('present')
    return parts.join(', ')
  }

  const handleClick = (day: CalendarCell) => {
    if (selection === 'none') return
    if (selection === 'single') {
      onChange?.(day.ad)
      return
    }
    if (selection === 'range') {
      if (typeof value !== 'object' || value == null || !value.start || value.start !== value.end) {
        onChange?.({ start: day.ad, end: day.ad })
      } else {
        const s = value.start
        const e = day.ad
        onChange?.(s <= e ? { start: s, end: e } : { start: e, end: s })
      }
    }
  }

  const focusAd = (ad: string) => {
    const el = containerRef.current?.querySelector<HTMLButtonElement>(`[data-ad="${ad}"]`)
    el?.focus()
  }

  useEffect(() => {
    const want = pending.current
    if (!want) return
    pending.current = null
    const open = days.filter((d) => d.inMonth && !disabled?.(d))
    const dayOf = (d: CalendarCell) => (numeral === 'ad' && density === 'heat' ? Number(d.ad.slice(-2)) : d.bs.day)
    const hit =
      (want.ad && open.find((d) => d.ad === want.ad)) ||
      (want.day != null && (open.find((d) => dayOf(d) === want.day) ?? open.filter((d) => dayOf(d) < want.day!).pop()))
    if (hit) {
      setActiveAd(hit.ad)
      focusAd(hit.ad)
    } else {
      containerRef.current?.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus()
    }
    // Only a new set of days completes a pending move.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days])

  const shiftAd = (ad: string, by: number): string => {
    const [y, m, d] = ad.split('-').map(Number)
    return new Date(Date.UTC(y, m - 1, d + by)).toISOString().slice(0, 10)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, day: CalendarCell) => {
    const idx = days.findIndex((d) => d.ad === day.ad)
    if (idx < 0) return
    pending.current = null
    const rowStart = idx - (idx % 7)
    const rowEnd = Math.min(rowStart + 6, days.length - 1)
    const wholeRow = density === 'week' || density === 'strip'
    const open = (i: number) => i >= 0 && i < days.length && !disabled?.(days[i])
    const page = (direction: -1 | 1, want: { ad?: string; day?: number }) => {
      e.preventDefault()
      pending.current = want
      onPage!(direction)
    }
    const arrow: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
    let target = -1
    if (e.key in arrow) {
      const by = arrow[e.key]
      const next = idx + by
      // Past the month's edge: with onPage, turn the month and land on that day.
      if (onPage && !wholeRow && (next < 0 || next >= days.length || !days[next].inMonth)) {
        page(by < 0 ? -1 : 1, { ad: shiftAd(day.ad, by) })
        return
      }
      target = next
      while (target >= 0 && target < days.length && disabled?.(days[target]) && days[target].inMonth) target += by
    } else if (e.key === 'Home' || e.key === 'End') {
      if (wholeRow) {
        target = e.key === 'Home' ? 0 : days.length - 1
      } else {
        // The row's first (last) day that can be picked, preferring this month's days.
        const row = e.key === 'Home' ? range(rowStart, idx) : range(rowEnd, idx)
        target = row.find((i) => open(i) && days[i].inMonth) ?? row.find(open) ?? idx
      }
    } else if (e.key === 'PageUp' || e.key === 'PageDown') {
      const direction = e.key === 'PageUp' ? -1 : 1
      if (onPage) {
        page(direction, { day: numeral === 'ad' && density === 'heat' ? Number(day.ad.slice(-2)) : day.bs.day })
        return
      }
      target = direction < 0 ? Math.max(0, idx - 28) : Math.min(days.length - 1, idx + 28)
    } else {
      return
    }
    e.preventDefault()
    if (!open(target)) return
    focusAd(days[target].ad)
  }

  if (density === 'strip') {
    const cells = days.filter((d) => !daysOff.includes(d.weekday))
    return (
      <div ref={containerRef} role="grid" aria-label={label} className="flex gap-1">
        <div role="row" className="flex gap-1">
          {cells.map((day) => {
            const h = heat?.(day)
            const fill = heatFill(h)
            const absent = h === 'absent'
            const saturday = daysOff.includes(day.weekday)
            return (
              <div role="gridcell" key={day.ad}>
                <button
                  type="button"
                  data-ad={day.ad}
                  aria-label={spoken(day)}
                  aria-pressed={selection !== 'none' ? isSelected(day.ad) : undefined}
                  aria-current={today && day.ad === today ? 'date' : undefined}
                  tabIndex={day.ad === tabbableAd ? 0 : -1}
                  onClick={() => handleClick(day)}
                  onKeyDown={(e) => handleKeyDown(e, day)}
                  onFocus={() => setActiveAd(day.ad)}
                  className={cn(
                    focusRingInset,
                    'h-6 w-6 rounded-sm',
                    fill,
                    closed?.(day) && 'bg-[rgb(var(--crayon-gold-soft))]',
                    absent && 'underline',
                    saturday && 'text-[rgb(var(--text-tertiary))]',
                    'active:bg-[rgb(var(--background-tertiary))]',
                  )}
                />
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  if (density === 'week') {
    return (
      <div ref={containerRef} role="grid" aria-label={label} className="flex gap-1">
        <div role="row" className="flex gap-1">
          {days.map((day) => {
            const m = (marks?.(day) ?? []).slice(0, 3)
            const isClosed = closed?.(day) ?? false
            const saturday = daysOff.includes(day.weekday)
            const selected = isSelected(day.ad)
            return (
              <div role="gridcell" key={day.ad}>
                <button
                  type="button"
                  data-ad={day.ad}
                  aria-label={spoken(day)}
                  aria-pressed={selection !== 'none' ? selected : undefined}
                  aria-current={today && day.ad === today ? 'date' : undefined}
                  tabIndex={day.ad === tabbableAd ? 0 : -1}
                  onClick={() => handleClick(day)}
                  onKeyDown={(e) => handleKeyDown(e, day)}
                  onFocus={() => setActiveAd(day.ad)}
                  className={cn(
                    focusRingInset,
                    'flex min-h-11 min-w-11 flex-col items-center justify-center rounded-md px-1 py-1',
                    saturday && 'text-[rgb(var(--text-tertiary))]',
                    isClosed && 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]',
                    selected && 'ring-2 ring-[rgb(var(--tint))]',
                    'active:bg-[rgb(var(--background-tertiary))]',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-6 w-6 items-center justify-center rounded-full text-phone-footnote leading-none',
                      today && day.ad === today
                        ? 'bg-[rgb(var(--tint))] text-[rgb(var(--text-on-accent))]'
                        : 'text-[rgb(var(--text-primary))]',
                    )}
                  >
                    {day.bs.day}
                  </span>
                  <span className="text-phone-footnote leading-none text-[rgb(var(--text-secondary))]">{Number(day.ad.slice(-2))}</span>
                  <span className="flex gap-0.5">
                    {m.map((kind) => (
                      <span key={kind} data-mark={kind} className={cn('mt-0.5 inline-block h-1 w-1 rounded-full', DOT_COLOR[kind])} />
                    ))}
                  </span>
                </button>
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  if (density === 'heat') {
    return (
      <div ref={containerRef} role="grid" aria-label={label} className="grid grid-cols-7 gap-1">
        {Array.from({ length: Math.ceil(days.length / 7) }).map((_, r) => (
          <div role="row" key={r} className="contents">
            {days.slice(r * 7, r * 7 + 7).map((day) => {
              const h = heat?.(day)
              const fill = heatFill(h)
              const absent = h === 'absent'
              const saturday = daysOff.includes(day.weekday)
              const isToday = today != null && day.ad === today
              const selected = isSelected(day.ad)
              const n = numeral === 'ad' ? Number(day.ad.slice(-2)) : day.bs.day
              return (
                <div role="gridcell" key={day.ad}>
                  <button
                    type="button"
                    data-ad={day.ad}
                    data-heat={h === undefined ? undefined : String(h)}
                    aria-label={spoken(day)}
                    aria-pressed={selection !== 'none' ? selected : undefined}
                    aria-current={isToday ? 'date' : undefined}
                    tabIndex={day.ad === tabbableAd ? 0 : -1}
                    onClick={() => handleClick(day)}
                    onKeyDown={(e) => handleKeyDown(e, day)}
                  onFocus={() => setActiveAd(day.ad)}
                    className={cn(
                      focusRingInset,
                      'flex min-h-11 w-full items-center justify-center rounded-md text-phone-footnote',
                      // seven columns leave a phone cell under 44px wide: the tap area takes half the gap each side
                      "touch:relative touch:after:absolute touch:after:inset-y-0 touch:after:-inset-x-0.5 touch:after:content-['']",
                      fill,
                      closed?.(day) && 'bg-[rgb(var(--crayon-gold-soft))]',
                      absent && 'underline',
                      selected && 'ring-2 ring-[rgb(var(--tint))]',
                      saturday ? 'text-[rgb(var(--text-tertiary))]' : 'text-[rgb(var(--text-primary))]',
                      'active:bg-[rgb(var(--background-tertiary))]',
                    )}
                  >
                    <span
                      className={cn(
                        'flex h-7.5 w-7.5 items-center justify-center rounded-full',
                        isToday && 'bg-[rgb(var(--tint))] text-[rgb(var(--text-on-accent))]',
                      )}
                    >
                      {n}
                    </span>
                  </button>
                </div>
              )
            })}
          </div>
        ))}
      </div>
    )
  }

  const isFull = density === 'full'
  return (
    <div ref={containerRef} role="grid" aria-label={label} className="grid grid-cols-7 gap-1">
      {Array.from({ length: Math.ceil(days.length / 7) }).map((_, r) => (
        <div role="row" key={r} className="contents">
          {days.slice(r * 7, r * 7 + 7).map((day) => {
            const m = (marks?.(day) ?? []).slice(0, 3)
            const isClosed = closed?.(day) ?? false
            const saturday = daysOff.includes(day.weekday)
            const selected = isSelected(day.ad)
            const inRange = isInRange(day.ad)
            const isToday = today != null && day.ad === today
            const isOut = !day.inMonth
            return (
              <div role="gridcell" key={day.ad}>
                <button
                  type="button"
                  data-ad={day.ad}
                  aria-label={spoken(day)}
                  aria-pressed={selection !== 'none' ? selected : undefined}
                  aria-current={isToday ? 'date' : undefined}
                  disabled={disabled?.(day)}
                  tabIndex={day.ad === tabbableAd ? 0 : -1}
                  onClick={() => handleClick(day)}
                  onKeyDown={(e) => handleKeyDown(e, day)}
                  onFocus={() => setActiveAd(day.ad)}
                  className={cn(
                    focusRingInset,
                    'flex min-h-11 w-full flex-col items-center justify-center rounded-md px-1',
                    isOut && 'opacity-40',
                    disabled?.(day) && 'cursor-not-allowed opacity-50',
                    saturday && 'text-[rgb(var(--text-tertiary))]',
                    isClosed && 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]',
                    inRange && !selected && 'bg-[rgb(var(--tint)/0.12)]',
                    'active:bg-[rgb(var(--background-tertiary))]',
                  )}
                >
                  {isFull ? (
                    <span className="relative flex h-8 w-8 items-center justify-center">
                      <span className="absolute right-0 top-0 text-phone-footnote leading-none text-[rgb(var(--text-secondary))]">
                        {Number(day.ad.slice(-2))}
                      </span>
                      <span className="text-phone-footnote font-medium leading-none text-[rgb(var(--text-primary))]">{day.bs.day}</span>
                    </span>
                  ) : (
                    <span
                      className={cn(
                        'flex h-7.5 w-7.5 items-center justify-center rounded-full text-phone-footnote',
                        isToday && 'bg-[rgb(var(--tint))] text-[rgb(var(--text-on-accent))]',
                        !isToday && selected && 'ring-2 ring-[rgb(var(--tint))]',
                        !isToday && !selected && 'text-[rgb(var(--text-primary))]',
                      )}
                    >
                      {day.bs.day}
                    </span>
                  )}
                  {adBeneath && !isFull && !edgeLabel?.(day) && (
                    <span aria-hidden="true" data-ad-day className="text-phone-footnote leading-none tabular-nums text-[rgb(var(--text-tertiary))]">
                      {Number(day.ad.slice(-2))}
                    </span>
                  )}
                  {edgeLabel?.(day) && (
                    <span className="text-phone-footnote leading-none text-[rgb(var(--text-secondary))]">{edgeLabel(day)}</span>
                  )}
                  <span className="flex gap-0.5">
                    {m.map((kind) => (
                      <span key={kind} data-mark={kind} className={cn('mt-0.5 inline-block h-1 w-1 rounded-full', DOT_COLOR[kind])} />
                    ))}
                  </span>
                </button>
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}
