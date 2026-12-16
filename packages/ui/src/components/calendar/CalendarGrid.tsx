import { useMemo, useRef } from 'react'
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
  /** Page Up / Page Down move by month: when given, they call this instead of stepping 28 days. */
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
    if (selection !== 'none' && value != null) {
      if (typeof value === 'string' && has(value)) return value
      if (typeof value === 'object' && value.start && has(value.start)) return value.start
    }
    if (today && has(today)) return today
    const firstInMonth = days.find((d) => d.inMonth && !disabled?.(d))
    return (firstInMonth ?? days.find((d) => !disabled?.(d)) ?? days[0])?.ad
  }, [days, selection, value, today, disabled])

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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, day: CalendarCell) => {
    const idx = days.findIndex((d) => d.ad === day.ad)
    if (idx < 0) return
    let target = -1
    const rowStart = idx - (idx % 7)
    const rowEnd = Math.min(rowStart + 6, days.length - 1)
    const wholeRow = density === 'week' || density === 'strip'
    switch (e.key) {
      case 'ArrowLeft':
        target = idx - 1
        break
      case 'ArrowRight':
        target = idx + 1
        break
      case 'ArrowUp':
        target = idx - 7
        break
      case 'ArrowDown':
        target = idx + 7
        break
      case 'Home':
        target = wholeRow ? 0 : rowStart
        break
      case 'End':
        target = wholeRow ? days.length - 1 : rowEnd
        break
      case 'PageUp':
        if (onPage) {
          e.preventDefault()
          onPage(-1)
          return
        }
        target = Math.max(0, idx - 28)
        break
      case 'PageDown':
        if (onPage) {
          e.preventDefault()
          onPage(1)
          return
        }
        target = Math.min(days.length - 1, idx + 28)
        break
      default:
        return
    }
    if (target < 0 || target >= days.length) return
    // Step past days that cannot be picked, in the direction of travel.
    const step = target >= idx ? 1 : -1
    const stride = e.key === 'ArrowUp' || e.key === 'ArrowDown' ? 7 : 1
    while (target >= 0 && target < days.length && disabled?.(days[target])) {
      if (e.key === 'Home' || e.key === 'End' || e.key.startsWith('Page')) break
      target += step * stride
    }
    if (target < 0 || target >= days.length || disabled?.(days[target])) return
    e.preventDefault()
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
                    className={cn(
                      focusRingInset,
                      'flex min-h-11 w-full items-center justify-center rounded-md text-phone-footnote',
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
