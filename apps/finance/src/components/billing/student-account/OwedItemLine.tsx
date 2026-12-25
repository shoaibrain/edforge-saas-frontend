/**
 * One thing a student owes: an open invoice (linked) or the previous balance,
 * with how late it is and what is still due.
 */

import { Link } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { cn } from '@edforge/ui'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { formatDateMedium } from '../../../utils/format-date'
import type { OwedItem } from './account-figures'

const CHIP: Record<OwedItem['state'] | 'previous', string> = {
  late: 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]',
  part: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  due: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
  previous: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
}

export function OwedItemLine({
  item,
  format,
  settings,
  note,
  showTotal = false,
  repeat = false,
}: {
  item: OwedItem
  format: (amount: number) => string
  settings: ResolvedSettings
  /** The previous balance's note, when the operator left one. */
  note?: string
  showTotal?: boolean
  /** An extra copy of a fee billed more than once. */
  repeat?: boolean
}) {
  const { t } = useTranslation('payments')
  const date = item.dueDate ? formatDateMedium(item.dueDate, settings).primary : null

  const chip =
    item.kind === 'previous'
      ? t('studentAccount.owed.beforeEdforge')
      : item.state === 'late'
        ? t('studentAccount.owed.late', { count: item.daysLate })
        : !date
          ? t('studentAccount.owed.noDueDate')
          : item.state === 'part'
            ? t('studentAccount.owed.partPaid', { date })
            : t('studentAccount.owed.due', { date })

  const detail =
    item.kind === 'previous'
      ? [date ? t('studentAccount.owed.previousAsOf', { date }) : null, note ? `“${note}”` : null]
          .filter(Boolean)
          .join(' · ')
      : item.label

  return (
    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
      {item.kind === 'invoice' && item.invoiceId ? (
        <Link
          to="/invoices/$invoiceId"
          params={{ invoiceId: item.invoiceId }}
          className="w-40 shrink-0 text-sm font-semibold text-[rgb(var(--state-success-fg))] hover:underline"
        >
          {item.invoiceNumber}
        </Link>
      ) : (
        <span className="w-40 shrink-0 text-sm font-semibold text-[rgb(var(--text-primary))]">
          {t('studentAccount.owed.previousBalance')}
        </span>
      )}
      <span className="min-w-0 flex-1 basis-40 truncate text-sm text-[rgb(var(--text-secondary))]" title={detail}>
        {detail}
      </span>
      <span
        className={cn(
          'inline-flex h-5.5 items-center whitespace-nowrap rounded-full px-2 text-xs font-medium',
          CHIP[item.kind === 'previous' ? 'previous' : item.state],
        )}
      >
        {chip}
      </span>
      {repeat && (
        <span className="inline-flex h-5.5 items-center whitespace-nowrap rounded-full bg-[rgb(var(--state-warning-bg))] px-2 text-xs font-semibold text-[rgb(var(--state-warning-fg))]">
          {t('accountPage.repeat')}
        </span>
      )}
      <span className="w-28 shrink-0 text-right">
        <span className="block text-sm font-semibold tabular-nums text-[rgb(var(--text-primary))]">
          {format(item.amountDue)}
        </span>
        {showTotal && item.total > item.amountDue && (
          <span className="block text-xs tabular-nums text-[rgb(var(--text-tertiary))]">
            {t('studentAccount.owed.of', { amount: format(item.total) })}
          </span>
        )}
      </span>
    </div>
  )
}
