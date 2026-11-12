/**
 * What is owed, split three ways: overdue, not yet due, previous balance.
 * A bar plus a legend that names every figure, so colour is never the only
 * signal.
 */

import { useTranslation } from '@edforge/i18n'
import { cn } from '@edforge/ui'
import type { OwedBreakdown } from './account-figures'

const SEGMENTS = [
  { key: 'overdue', bar: 'bg-[rgb(var(--state-danger-fg))]', labelKey: 'studentAccount.row.overdue' },
  { key: 'notYetDue', bar: 'bg-[rgb(var(--state-warning-fg))]', labelKey: 'studentAccount.row.notYetDue' },
  { key: 'previous', bar: 'bg-[rgb(var(--text-tertiary))]', labelKey: 'studentAccount.row.previousBalance' },
] as const

export function OwedBar({
  breakdown,
  format,
  className,
}: {
  breakdown: OwedBreakdown
  format: (amount: number) => string
  className?: string
}) {
  const { t } = useTranslation('payments')
  if (breakdown.total <= 0) return null
  const parts = SEGMENTS.filter((s) => breakdown[s.key] > 0)

  return (
    <div className={className}>
      <div
        role="img"
        aria-label={t('studentAccount.row.barLabel', {
          total: format(breakdown.total),
          overdue: format(breakdown.overdue),
          due: format(breakdown.notYetDue),
          previous: format(breakdown.previous),
        })}
        className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]"
      >
        {parts.map((s) => (
          <span
            key={s.key}
            className={cn('h-full', s.bar)}
            // allow-presentation-style: segment width is the share of what is owed
            style={{ width: `${(breakdown[s.key] / breakdown.total) * 100}%` }}
          />
        ))}
      </div>
      <ul className="mt-2.5 flex flex-wrap gap-x-3.5 gap-y-1 text-xs text-[rgb(var(--text-secondary))]">
        {parts.map((s) => (
          <li key={s.key} className="inline-flex items-center gap-1.5">
            <span className={cn('h-2 w-2 rounded-sm', s.bar)} aria-hidden="true" />
            {t(s.labelKey)}
            <span className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">
              {format(breakdown[s.key])}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
