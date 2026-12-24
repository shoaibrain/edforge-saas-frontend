/**
 * What's owed: open invoices oldest due first, then the previous balance — the
 * order Record Payment fills them. Five at a time.
 */

import { useState } from 'react'
import { Button, Skeleton } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import type { OwedItem } from './account-figures'
import { OwedItemLine } from './OwedItemLine'

const STEP = 5

export function AccountOwedCard({
  items,
  balance,
  loading,
  failed,
  onRetry,
  note,
  settings,
  format,
  repeatIds,
}: {
  items: OwedItem[]
  /** The account's balance, to say so if the open items add up differently. */
  balance: number | null
  loading: boolean
  failed: boolean
  onRetry: () => void
  note?: string
  settings: ResolvedSettings
  format: (amount: number) => string
  /** Invoices that are extra copies of a fee billed more than once. */
  repeatIds?: ReadonlySet<string>
}) {
  const { t } = useTranslation('payments')
  const [shown, setShown] = useState(STEP)
  const total = Math.round(items.reduce((sum, item) => sum + item.amountDue, 0) * 100) / 100
  const differs = balance !== null && balance >= 0 && Math.abs(total - balance) > 0.01

  return (
    <section
      id="account-owed"
      aria-labelledby="account-owed-title"
      className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-[rgb(var(--border-primary))] px-4 py-3">
        <h2 id="account-owed-title" className="text-sm font-semibold text-[rgb(var(--text-primary))]">
          {t('studentAccount.owed.title')}
        </h2>
        {!loading && !failed && items.length > 0 && (
          <span className="rounded-full bg-[rgb(var(--background-tertiary))] px-2 py-0.5 text-xs font-medium tabular-nums text-[rgb(var(--text-secondary))]">
            {items.length}
          </span>
        )}
        <span className="flex-1" />
        {items.length > 1 && (
          <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('studentAccount.owed.order')}</span>
        )}
      </div>

      {loading ? (
        <div className="flex flex-col gap-4 p-4" aria-busy="true">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-4/5" />
        </div>
      ) : failed ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 p-4 text-sm text-[rgb(var(--state-danger-fg))]">
          <span className="flex-1">{t('studentAccount.owed.loadFailed')}</span>
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            {t('actions.retry')}
          </Button>
        </div>
      ) : items.length === 0 ? (
        <p className="p-4 text-sm text-[rgb(var(--text-secondary))]">
          {balance !== null && balance > 0.01
            ? t('studentAccount.owed.unexplained', { balance: format(balance) })
            : t('studentAccount.owed.nothing')}
        </p>
      ) : (
        <>
          <ul>
            {items.slice(0, shown).map((item) => (
              <li key={item.key} className="border-t border-[rgb(var(--border-primary))] px-4 py-3 first:border-t-0">
                <OwedItemLine item={item} format={format} settings={settings} note={note} showTotal repeat={!!item.invoiceId && !!repeatIds?.has(item.invoiceId)} />
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-4 py-3">
            {items.length > STEP && (
              <button
                type="button"
                onClick={() => setShown(shown >= items.length ? STEP : shown + STEP)}
                className="text-sm font-semibold text-[rgb(var(--state-success-fg))] hover:underline"
              >
                {shown >= items.length
                  ? t('studentAccount.owed.showFewer')
                  : t('studentAccount.owed.showMore', { count: Math.min(STEP, items.length - shown) })}
              </button>
            )}
            <span className="flex-1" />
            <span className="text-sm text-[rgb(var(--text-secondary))]">{t('studentAccount.owed.total')}</span>
            <span className="text-base font-bold tabular-nums text-[rgb(var(--text-primary))]">{format(balance !== null && balance >= 0 ? balance : total)}</span>
          </div>
          {differs && balance !== null && (
            <p className="border-t border-[rgb(var(--border-primary))] px-4 py-2.5 text-xs text-[rgb(var(--text-tertiary))]">
              {t('studentAccount.owed.mismatch', { amount: format(total), balance: format(balance) })}
            </p>
          )}
        </>
      )}
    </section>
  )
}
