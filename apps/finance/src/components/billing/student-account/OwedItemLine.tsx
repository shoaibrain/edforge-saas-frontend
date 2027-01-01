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

  const late = item.state === 'late'
  const name = item.kind === 'previous' ? t('studentAccount.owed.previousBalance') : item.label || item.invoiceNumber
  const under =
    item.kind === 'previous'
      ? [t('studentAccount.owed.beforeEdforge'), date ? t('studentAccount.owed.previousAsOf', { date }) : null, note ? `“${note}”` : null]
      : [date ? (item.state === 'part' ? t('studentAccount.owed.partPaid', { date }) : t('studentAccount.owed.due', { date })) : t('studentAccount.owed.noDueDate')]

  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="m-0 text-sm font-medium text-[rgb(var(--text-primary))]">{name}</p>
        <p className="m-0 text-xs text-[rgb(var(--text-secondary))]">
          {item.kind === 'invoice' && item.invoiceId && (
            <>
              <Link to="/invoices/$invoiceId" params={{ invoiceId: item.invoiceId }} className="font-semibold text-[rgb(var(--tint-ink))] hover:underline">
                {item.invoiceNumber}
              </Link>
              {' · '}
            </>
          )}
          {under.filter(Boolean).join(' · ')}
        </p>
        {repeat && (
          <span className="mt-1 inline-flex h-5.5 items-center whitespace-nowrap rounded-full bg-[rgb(var(--state-warning-bg))] px-2 text-xs font-semibold text-[rgb(var(--state-warning-fg))]">
            {t('accountPage.repeat')}
          </span>
        )}
      </div>
      <div className="shrink-0 text-right">
        <p data-clarity-mask="true" className="m-0 text-sm font-semibold tabular-nums text-[rgb(var(--text-primary))]">{format(item.amountDue)}</p>
        <p className={cn('m-0 text-xs', late ? 'font-semibold text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-secondary))]')}>
          {late ? t('studentAccount.owed.late', { count: item.daysLate }) : item.kind === 'invoice' ? t('studentAccount.owed.notDue') : null}
        </p>
        {showTotal && item.total > item.amountDue && (
          <p className="m-0 text-xs tabular-nums text-[rgb(var(--text-secondary))]">{t('studentAccount.owed.of', { amount: format(item.total) })}</p>
        )}
      </div>
    </div>
  )
}
