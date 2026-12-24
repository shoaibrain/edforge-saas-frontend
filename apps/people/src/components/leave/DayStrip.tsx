/**
 * The month as a strip: a column per day of the school's month, a square per
 * person away, coloured by leave type. Waiting requests are hatched and not
 * counted; days the school is closed are shaded; today is underlined. Each
 * open day is a button that filters the list to it (`?day=`).
 */
import type { ReactNode } from 'react'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { cn } from '@edforge/ui'
import type { LeaveSeries, StripDay } from '../../lib/people'
import { SERIES_FILL } from '../people-ui/tones'

/** A leave type's colour as CSS, for hatching a waiting request; the fills are in `tones.ts`. */
const SERIES_COLOR: Record<LeaveSeries, string> = {
  sick: 'rgb(var(--chart-cat-1))',
  casual: 'rgb(var(--chart-cat-2))',
  annual: 'rgb(var(--chart-cat-4))',
  long: 'rgb(var(--chart-cat-3))',
  training: 'rgb(var(--chart-cat-6))',
  other: 'rgb(var(--text-tertiary))',
}

export function DayStrip({ days, selected, onPick, weekdayName, total, legend }: {
  days: readonly StripDay[]
  selected?: string
  onPick: (day: string | undefined) => void
  weekdayName: (weekday: number) => string
  /** Working days off in the month, beside the strip. */
  total?: ReactNode
  /** The key under the strip. */
  legend?: ReactNode
}) {
  const { t, i18n } = useTranslation('people')
  const most = Math.max(4, ...days.map((d) => d.marks.length))
  return (
    <div className="flex flex-col gap-2 px-5 pb-3 pt-3">
      <div className="flex items-stretch gap-3 overflow-x-auto">
      <div className="grid min-w-176 flex-1 gap-1" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }} role="group" aria-label={t('leaveBoard.strip.label')}>
        {days.map((d) => {
          const on = selected === d.day
          const label = d.off
            ? t('leaveBoard.strip.off', { day: d.num, weekday: weekdayName(d.weekday) })
            : t('leaveBoard.strip.day', { day: d.num, weekday: weekdayName(d.weekday), count: d.away, waiting: d.waiting })
          const body = (
            <>
              <span className="h-4 text-xs font-semibold tabular-nums text-[rgb(var(--text-primary))]">{d.away > 0 ? localDigits(d.away, i18n.language) : ''}</span>
              <span className="flex w-full flex-col-reverse items-center gap-0.5" style={{ minHeight: `${most * 12}px` }} aria-hidden="true">
                {d.marks.map((m) => (
                  <i
                    key={m.leaveId}
                    className={cn('block w-full max-w-4 rounded-sm', m.half ? 'h-1.5' : 'h-2.5', !m.waiting && SERIES_FILL[m.series])}
                    style={m.waiting ? { background: `repeating-linear-gradient(135deg, ${SERIES_COLOR[m.series]} 0 2px, transparent 2px 4px)`, boxShadow: `inset 0 0 0 1px ${SERIES_COLOR[m.series]}` } : undefined}
                  />
                ))}
              </span>
              <span className={cn('text-xs tabular-nums', d.today ? 'font-bold text-[rgb(var(--area-people-ink))]' : 'text-[rgb(var(--text-secondary))]')}>
                {localDigits(d.num, i18n.language)}
              </span>
              <span className={cn('text-[0.625rem] font-semibold uppercase', d.today ? 'text-[rgb(var(--area-people-ink))] underline decoration-2 underline-offset-4' : 'text-[rgb(var(--text-tertiary))]')} aria-hidden="true">
                {weekdayName(d.weekday).slice(0, 2)}
              </span>
            </>
          )
          return d.off ? (
            <span key={d.day} role="img" aria-label={label} className="flex flex-col items-center gap-1 rounded-lg px-0.5 py-1 opacity-70">
              {body}
            </span>
          ) : (
            <button
              key={d.day}
              type="button"
              aria-pressed={on}
              aria-label={label}
              onClick={() => onPick(on ? undefined : d.day)}
              className={cn(
                'flex flex-col items-center gap-1 rounded-lg px-0.5 py-1 hover:bg-[rgb(var(--background-tertiary)/0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]',
                on && 'bg-[rgb(var(--area-people-soft))] hover:bg-[rgb(var(--area-people-soft))]',
              )}
            >
              {body}
            </button>
          )
        })}
      </div>
      {total && <div className="flex min-w-16 flex-col items-center justify-end border-l border-[rgb(var(--border-primary)/0.3)] pb-1 pl-3 text-center">{total}</div>}
      </div>
      {legend}
    </div>
  )
}
