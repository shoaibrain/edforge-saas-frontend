/** The set tag and the day bar both layouts of Periods and bells draw. */
import { cn } from '@/lib/utils'
import type { PeriodSet } from './sets'
import { usePeriodText } from './view'

/** A set's name as a tag: Upper solid (more grades use it), every other set outlined; always text, never colour alone. */
export function SetTag({ set, className }: { set: Pick<PeriodSet, 'label' | 'source'>; className?: string }) {
  const { setName, t } = usePeriodText()
  const solid = set.source === 'periods' && set.label?.trim().toLowerCase() === 'upper'
  return (
    <span className={cn('inline-flex items-center gap-1.5', className)}>
      <span
        className={cn(
          'inline-flex min-h-6 items-center rounded-md px-2 text-sm font-semibold',
          solid
            ? 'bg-[rgb(var(--cal-term-band))] text-[rgb(var(--background-primary))]'
            : 'border border-[rgb(var(--cal-term-band))] text-[rgb(var(--text-primary))]',
        )}
      >
        {setName(set)}
      </span>
      {set.source === 'bell' && <span className="text-sm text-[rgb(var(--text-secondary))]">{t('periods.bellSchedule')}</span>}
    </span>
  )
}

const HATCH = 'bg-[repeating-linear-gradient(135deg,rgb(var(--cal-track))_0_6px,transparent_6px_12px)]'

/** The set's day as a bar on the school's hours: classes solid, breaks hatched. */
export function DayBar({ set, hours, size, label }: { set: PeriodSet; hours: { start: number; end: number }; size: 'mini' | 'full'; label?: string }) {
  const { rowName, n } = usePeriodText()
  const span = Math.max(hours.end - hours.start, 1)
  const full = size === 'full'
  return (
    <div
      role={full ? 'img' : undefined}
      aria-label={full ? label : undefined}
      aria-hidden={full ? undefined : true}
      className={cn('relative w-full overflow-hidden rounded-lg bg-[rgb(var(--cal-track)/0.5)]', full ? 'h-14' : 'h-2.5')}
    >
      {set.rows.map((row) => (
        <span
          key={row.id}
          data-kind={row.kind}
          className={cn(
            'absolute inset-y-0 flex items-center justify-center overflow-hidden',
            full ? 'rounded-md border-x border-[rgb(var(--cal-surface))] text-sm font-semibold' : 'rounded-sm border-x border-[rgb(var(--cal-surface))]',
            row.kind === 'break' ? cn(HATCH, 'text-[rgb(var(--text-secondary))]') : 'bg-[rgb(var(--cal-term-band))] text-[rgb(var(--background-primary))]',
          )}
          style={{ insetInlineStart: `${((row.start - hours.start) / span) * 100}%`, width: `${(row.minutes / span) * 100}%` }}
        >
          {full && <span className="truncate px-1">{row.kind === 'class' ? n(row.number) : rowName(set, row)}</span>}
        </span>
      ))}
    </div>
  )
}
