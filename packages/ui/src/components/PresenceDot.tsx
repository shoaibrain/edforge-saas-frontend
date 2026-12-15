import { cn } from '../utils'

export const ONLINE_WINDOW_MS = 3 * 60 * 1000
const FUTURE_SKEW_MS = 60 * 1000

export type PresenceBand = 'today' | 'week' | 'older' | 'never'

export interface PresenceSummaryItem {
  userId: string
  lastSeenAt?: string
  band?: PresenceBand
  coarse?: boolean
}

export function isPresenceOnline(lastSeenAt?: string | null, now = Date.now()): boolean {
  if (!lastSeenAt) return false
  const ms = Date.parse(lastSeenAt)
  if (Number.isNaN(ms)) return false
  const diff = now - ms
  return diff >= -FUTURE_SKEW_MS && diff < ONLINE_WINDOW_MS
}

export function presenceBandOf(item: Pick<PresenceSummaryItem, 'lastSeenAt' | 'band'> | undefined, now = Date.now()): PresenceBand {
  if (!item) return 'never'
  if (item.band) return item.band
  if (!item.lastSeenAt) return 'never'
  const ms = Date.parse(item.lastSeenAt)
  if (Number.isNaN(ms)) return 'never'
  const diff = now - ms
  if (diff < 24 * 60 * 60 * 1000) return 'today'
  if (diff < 7 * 24 * 60 * 60 * 1000) return 'week'
  return 'older'
}

export interface PresenceDotProps {
  /** Green dot ONLY when `online` is true; muted grey otherwise. */
  online?: boolean
  label?: string
  title?: string
  size?: 'sm' | 'md'
  className?: string
}

export function PresenceDot({ online = false, label, title, size = 'sm', className }: PresenceDotProps) {
  const dotSize = size === 'md' ? 'h-2.5 w-2.5' : 'h-2 w-2'
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1.5 text-xs text-[rgb(var(--text-secondary))]', className)} title={title}>
      <span
        aria-hidden="true"
        className={cn(
          'shrink-0 rounded-full',
          dotSize,
          online ? 'bg-[rgb(var(--state-success-border))]' : 'bg-[rgb(var(--text-tertiary))]',
        )}
      />
      {label && <span className="truncate">{label}</span>}
    </span>
  )
}
