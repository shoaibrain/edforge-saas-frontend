/**
 * The month as a strip: a column per day of the school's month, a square per
 * person away, coloured by leave type. Waiting requests are hatched and not
 * counted; days the school is closed are shaded; today is underlined. Each
 * open day is a button that filters the list to it (`?day=`).
 */
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { cn } from '@edforge/ui'
import type { StripDay } from '../../lib/people'
import { FILL } from '../people-ui/tones'

const HATCH: Record<string, string> = {
  orange: 'rgb(var(--crayon-orange))',
  blue: 'rgb(var(--crayon-blue))',
  gold: 'rgb(var(--crayon-gold-ink))',
  violet: 'rgb(var(--crayon-violet))',
  teal: 'rgb(var(--crayon-teal))',
  muted: 'rgb(var(--text-tertiary))',
}

export function DayStrip({ days, selected, onPick, weekdayName }: {
  days: readonly StripDay[]
  selected?: string
  onPick: (day: string | undefined) => void
  weekdayName: (weekday: number) => string
}) {
  const { t, i18n } = useTranslation('people')
  const most = Math.max(4, ...days.map((d) => d.marks.length))
  return (
    <div className="overflow-x-auto px-5 py-3">
      <div className="grid min-w-176 gap-1" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }} role="group" aria-label={t('leaveBoard.strip.label')}>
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
                    className={cn('block w-full max-w-4 rounded-sm', m.half ? 'h-1.5' : 'h-2.5', !m.waiting && FILL[m.hue])}
                    style={m.waiting ? { background: `repeating-linear-gradient(135deg, ${HATCH[m.hue]} 0 2px, transparent 2px 4px)`, boxShadow: `inset 0 0 0 1px ${HATCH[m.hue]}` } : undefined}
                  />
                ))}
              </span>
              <span className={cn('text-xs tabular-nums', d.today ? 'font-bold text-[rgb(var(--area-people-ink))] underline decoration-2 underline-offset-4' : 'text-[rgb(var(--text-tertiary))]')}>
                {localDigits(d.num, i18n.language)}
              </span>
            </>
          )
          return d.off ? (
            <span key={d.day} role="img" aria-label={label} className="flex flex-col items-center gap-1 rounded-lg bg-[rgb(var(--background-tertiary)/0.7)] px-0.5 py-1">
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
    </div>
  )
}
