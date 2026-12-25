/**
 * Twelve months of a school year as an open chart on one baseline, one
 * column per month and an optional "All year" column. Picking a month scopes
 * the page; the strip is a radio group (arrow keys, Home, End).
 *
 * The page decides what the bars mean (falls due and collected, or cash, bank
 * and cheque) and how months are named (BS or Gregorian, from the school's
 * calendar); the strip only draws them.
 */
import { useRef, type KeyboardEvent, type ReactNode } from 'react'
import { cn } from '../../utils'
import type { PulseTone } from './Pulse'
import { monthBarHeight } from './month-bar'

export interface MonthStripSeries {
  /** `neutral` is a quiet grey tick, e.g. a draft. */
  tone: PulseTone | 'neutral'
  value: number
  /** In `ticks` mode, a short tick (drafts). */
  short?: boolean
}

export interface MonthStripMonth {
  key: string
  label: string
  series: readonly MonthStripSeries[]
  /** The month's figure under its name, already formatted; a dash when empty. */
  value: ReactNode
  /** A short line under the figure, such as "82%" or "30". */
  sub?: ReactNode
  /** This is the school's current month. */
  now?: boolean
  /** Still to come: drawn quieter. */
  later?: boolean
  ariaLabel: string
}

export interface MonthStripAll {
  label: string
  value: ReactNode
  sub?: ReactNode
  ariaLabel: string
}

export interface MonthStripProps {
  months: readonly MonthStripMonth[]
  /** The picked month's key, or null for the whole year. */
  value: string | null
  onChange: (key: string | null) => void
  /** Accessible name of the group, e.g. "Month". */
  label: string
  /** The word over the current month, e.g. "Now". */
  nowLabel: string
  all?: MonthStripAll
  /** The colour key under the strip. */
  legend?: ReactNode
  /** Hue of the picked month's underline and name: the page's area hue. */
  accent?: PulseTone
  /**
   * `bars` (default): heights in proportion. `ticks`: one fixed tick per
   * series entry, e.g. one per exam coloured by status, short for drafts.
   */
  marks?: 'bars' | 'ticks'
  className?: string
}

const BAR: Record<PulseTone | 'neutral', string> = {
  neutral: 'bg-[rgb(var(--text-tertiary)/0.45)]',
  blue: 'bg-[rgb(var(--crayon-blue))]',
  violet: 'bg-[rgb(var(--crayon-violet))]',
  orange: 'bg-[rgb(var(--crayon-orange))]',
  teal: 'bg-[rgb(var(--crayon-teal))]',
  gold: 'bg-[rgb(var(--crayon-gold))]',
  red: 'bg-[rgb(var(--crayon-red))]',
}

const INK: Record<PulseTone, string> = {
  blue: 'text-[rgb(var(--crayon-blue-ink))]',
  violet: 'text-[rgb(var(--crayon-violet-ink))]',
  orange: 'text-[rgb(var(--crayon-orange-ink))]',
  teal: 'text-[rgb(var(--crayon-teal-ink))]',
  gold: 'text-[rgb(var(--crayon-gold-ink))]',
  red: 'text-[rgb(var(--crayon-red-ink))]',
}

const UNDERLINE: Record<PulseTone, string> = {
  blue: 'after:bg-[rgb(var(--crayon-blue-ink))]',
  violet: 'after:bg-[rgb(var(--crayon-violet-ink))]',
  orange: 'after:bg-[rgb(var(--crayon-orange-ink))]',
  teal: 'after:bg-[rgb(var(--crayon-teal-ink))]',
  gold: 'after:bg-[rgb(var(--crayon-gold-ink))]',
  red: 'after:bg-[rgb(var(--crayon-red-ink))]',
}

export function MonthStrip({ months, value, onChange, label, nowLabel, all, legend, accent = 'gold', marks = 'bars', className }: MonthStripProps) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const keys: (string | null)[] = [...months.map((m) => m.key), ...(all ? [null] : [])]
  const max = Math.max(0, ...months.flatMap((m) => m.series.map((s) => s.value)))
  const activeIndex = Math.max(0, keys.indexOf(value))

  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % keys.length
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + keys.length) % keys.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = keys.length - 1
    else return
    event.preventDefault()
    onChange(keys[next] ?? null)
    refs.current[next]?.focus()
  }

  const cell = (picked: boolean) =>
    cn(
      'relative flex min-w-0 flex-col items-center gap-1 rounded-lg px-1 pb-2.5 pt-1 text-center',
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]',
      "after:absolute after:inset-x-1 after:bottom-0 after:h-1 after:rounded-full after:content-['']",
      picked ? UNDERLINE[accent] : 'after:bg-transparent hover:bg-[rgb(var(--background-secondary)/0.6)]',
    )

  return (
    <div className={cn('flex flex-col gap-2 px-5 pb-3 pt-4', className)}>
      <div
        role="radiogroup"
        aria-label={label}
        // Twelve months don't fit a phone: each keeps room for its name and the strip scrolls (#752 LAY-7).
        className="grid gap-1 overflow-x-auto"
        style={{ gridTemplateColumns: `repeat(${Math.max(1, months.length)}, minmax(2.75rem, 1fr))${all ? ' minmax(min-content, auto)' : ''}` }}
      >
        {months.map((m, i) => {
          const picked = value === m.key
          return (
            <button
              key={m.key}
              ref={(el) => {
                refs.current[i] = el
              }}
              type="button"
              role="radio"
              aria-checked={picked}
              aria-label={m.ariaLabel}
              tabIndex={i === activeIndex ? 0 : -1}
              onClick={() => onChange(m.key)}
              onKeyDown={(e) => move(e, i)}
              className={cell(picked)}
            >
              {/* guardrail-allow style/uppercase-microlabel: the "Now" word was here before the large-text fix, which does not restyle the strip */}
              <span aria-hidden="true" className={cn('h-4 text-xs font-bold uppercase tracking-wider', m.now ? INK[accent] : 'invisible')}>
                {nowLabel}
              </span>
              <span aria-hidden="true" className={cn('flex h-14 items-end gap-0.5', marks === 'ticks' && 'flex-wrap content-end justify-center')}>
                {m.series.map((s, j) =>
                  marks === 'ticks' ? (
                    <span key={j} className={cn('block w-2 rounded-sm', s.short ? 'h-1' : 'h-5', BAR[s.tone], m.later && 'opacity-60')} />
                  ) : (
                    <span
                      key={j}
                      className={cn('block w-2.5 rounded-t-sm', BAR[s.tone], m.later && 'opacity-50')}
                      style={{ height: monthBarHeight(s.value, max) }}
                    />
                  ),
                )}
              </span>
              <span className={cn('max-w-full truncate text-sm font-semibold', picked ? INK[accent] : m.later ? 'text-[rgb(var(--text-secondary))]' : 'text-[rgb(var(--text-primary))]')}>
                {m.label}
              </span>
              <span className="text-xs tabular-nums text-[rgb(var(--text-secondary))]">{m.value}</span>
              <span className="min-h-4 text-xs font-bold tabular-nums text-[rgb(var(--text-primary))]">{m.sub}</span>
            </button>
          )
        })}
        {all && (
          <button
            ref={(el) => {
              refs.current[months.length] = el
            }}
            type="button"
            role="radio"
            aria-checked={value === null}
            aria-label={all.ariaLabel}
            tabIndex={activeIndex === months.length ? 0 : -1}
            onClick={() => onChange(null)}
            onKeyDown={(e) => move(e, months.length)}
            // Pinned to the strip's end, so a strip that scrolls (a tablet at 820) never hides All year (#978 fold note).
            // 88px, or its own widest figure when that is wider (large text): a fixed track cut "$273.2K" to "$273.2".
            style={{ minWidth: 88 }}
            className={cn(cell(value === null), 'sticky right-0 z-10 justify-end border-l border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary))] pl-3')}
          >
            <span className={cn('text-sm font-semibold', value === null ? INK[accent] : 'text-[rgb(var(--text-primary))]')}>{all.label}</span>
            <span className="text-xs tabular-nums text-[rgb(var(--text-secondary))]">{all.value}</span>
            <span className="min-h-4 text-xs font-bold tabular-nums text-[rgb(var(--text-primary))]">{all.sub}</span>
          </button>
        )}
      </div>
      {legend && <div className="flex flex-wrap justify-end gap-x-4 gap-y-1 text-xs text-[rgb(var(--text-secondary))]">{legend}</div>}
    </div>
  )
}

/** One entry of a MonthStrip legend: a square in the series' hue and its name. */
export function MonthStripKey({ tone, children }: { tone: PulseTone | 'neutral'; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <i aria-hidden="true" className={cn('block h-2.5 w-2.5 rounded-sm', BAR[tone])} />
      {children}
    </span>
  )
}
