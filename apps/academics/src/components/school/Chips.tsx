/**
 * Small facts the classroom cards, list and quick look share: today's
 * attendance as a coloured chip and seats as a meter. Colour is never the
 * only signal; each chip says its state in words.
 */
import { cn } from '@edforge/ui'
import { useAcademicsI18n } from '../../lib/i18n'
import { todayLabel, type ClassroomToday } from '../../lib/school/attendance'
import { seatState, type SeatState } from '../../lib/school/seats'

/** One tone per status on every width (S13-01, audit §10.3): taken is success, not taken is warning. */
export const TODAY_TONE: Record<ClassroomToday['state'], 'success' | 'warning' | 'neutral'> = {
  taken: 'success',
  in_progress: 'warning',
  not_taken: 'warning',
  off: 'neutral',
}

const TODAY: Record<ClassroomToday['state'], string> = {
  taken: 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]',
  in_progress: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  not_taken: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  off: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
}

export function TodayChip({ today, present, className }: { today: ClassroomToday; present?: number; className?: string }) {
  const { t } = useAcademicsI18n()
  return (
    <span className={cn('inline-flex h-6 items-center whitespace-nowrap rounded-md px-2 text-xs font-semibold', TODAY[today.state], className)}>
      {todayLabel(today, t, present)}
    </span>
  )
}

const FILL: Record<SeatState, string> = {
  full: 'bg-[rgb(var(--state-warning-mark))]',
  low: 'bg-[rgb(var(--state-warning-mark))]',
  ok: 'bg-[rgb(var(--area-academics-mark))]',
  none: 'bg-[rgb(var(--area-academics-mark))]',
}

export function SeatMeter({ enrolled, max, className }: { enrolled: number; max: number | null | undefined; className?: string }) {
  const { t } = useAcademicsI18n()
  const state = seatState(enrolled, max)
  const pct = max && max > 0 ? Math.min(100, Math.round((enrolled / max) * 100)) : 0
  return (
    <span className={cn('flex items-center gap-2', className)}>
      <span className="h-1.5 min-w-12 flex-1 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]" aria-hidden="true">
        <span className={cn('block h-full rounded-full', FILL[state])} style={{ width: `${pct}%` }} />
      </span>
      <span className="whitespace-nowrap text-xs font-semibold tabular-nums text-[rgb(var(--text-secondary))]">
        <span className="sr-only">{max ? t('school.seats.aria', { n: enrolled, max }) : t('school.seats.noLimit', { n: enrolled })}</span>
        <span aria-hidden="true">{max ? `${enrolled} / ${max}` : enrolled}</span>
      </span>
    </span>
  )
}
