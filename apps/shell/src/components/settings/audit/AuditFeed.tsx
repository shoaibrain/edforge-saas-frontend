/**
 * One Activity trail in a card: entries under school-day headings, newest
 * first, with "Show older" in the foot; its loading, refused, failed and
 * empty states, and a restart when the server no longer accepts the paging
 * cursor.
 */

import { readApiError } from '@edforge/api-client/errors'
import { Button, InlineAlert, type ActivityTone } from '@edforge/ui'
import { SettingsCard } from '@/components/settings/SettingsShared'
import { AUDIT_EMPTY_PAGES_FOLLOWED, useFollowEmptyPages } from '@/hooks/useAudit'
import { dayHeading, groupByDay } from '@/lib/audit-trail'
import { isFilterRefusal, type Translate } from '@/lib/users-access'
import { cn } from '@/lib/utils'
import type { AuditEntry } from './audit-items'

export interface AuditQuery {
  data?: { pages: ReadonlyArray<{ items: readonly unknown[] }> }
  error: unknown
  isPending: boolean
  isError: boolean
  hasNextPage: boolean
  isFetchingNextPage: boolean
  isFetchNextPageError: boolean
  fetchNextPage: () => Promise<unknown>
  refetch: () => Promise<unknown>
}

export interface AuditFeedProps {
  label: string
  query?: AuditQuery
  queries?: AuditQuery[]
  items: AuditEntry[]
  /** The copy for a refusal this trail documents, or null for any other error. */
  refusalOf: (err: unknown) => string | null
  empty: string
  /** Drops the loaded pages and reads from the newest again. */
  onRestart: () => void
  /** Offered when the server refuses the filters. */
  onClearFilters: () => void
  t: Translate
  language: string
  /** The school's today (YYYY-MM-DD), for "Today" and "Yesterday". */
  today: string
  timeZone?: string | null
}

const DOT: Record<ActivityTone, string> = {
  teal: 'bg-[rgb(var(--tint))]',
  blue: 'bg-[rgb(var(--tint))]',
  violet: 'bg-[rgb(var(--border-primary))]',
  gold: 'bg-[rgb(var(--state-warning-border))]',
  orange: 'bg-[rgb(var(--border-primary))]',
  red: 'bg-[rgb(var(--state-danger-border))]',
  muted: 'bg-[rgb(var(--text-tertiary))]',
}

export function AuditFeed({ label, query, queries, items, refusalOf, empty, onRestart, onClearFilters, t, language, today, timeZone }: AuditFeedProps) {
  const activeQueries = queries ?? (query ? [query] : [])
  const primary = activeQueries[0]
  const emptyQuery: AuditQuery = {
    error: null,
    isPending: false,
    isError: false,
    hasNextPage: false,
    isFetchingNextPage: false,
    isFetchNextPageError: false,
    fetchNextPage: async () => undefined,
    refetch: async () => undefined,
  }
  const trailingEmpty = useFollowEmptyPages(primary ?? emptyQuery)

  const allPending = activeQueries.length > 0 && activeQueries.every((q) => q.isPending)
  const anyData = activeQueries.some((q) => !!q.data)
  if (allPending && !anyData) {
    return <div className="h-64 animate-pulse rounded-2xl bg-[rgb(var(--background-tertiary))]" aria-busy="true" />
  }

  const firstError = activeQueries.find((q) => q.isError && !q.data)?.error
  const allFailed = activeQueries.length > 0 && activeQueries.every((q) => q.isError && !q.data)
  if (allFailed && firstError) {
    const refusal = refusalOf(firstError)
    if (refusal) return <InlineAlert variant="warning">{refusal}</InlineAlert>
    if (isFilterRefusal(firstError)) {
      return (
        <InlineAlert variant="warning">
          <span className="flex flex-wrap items-center justify-between gap-3">
            {t('listFilters.invalid')}
            <Button variant="outline" size="sm" onClick={onClearFilters}>{t('audit.toolbar.clear')}</Button>
          </span>
        </InlineAlert>
      )
    }
    return (
      <InlineAlert variant="danger">
        <span className="flex flex-wrap items-center justify-between gap-3">
          {t('audit.activity.loadFailed')}
          <Button variant="outline" size="sm" onClick={() => activeQueries.forEach((q) => void q.refetch())}>
            {t('usersAccess.error.retry')}
          </Button>
        </span>
      </InlineAlert>
    )
  }

  const staleCursor = activeQueries.some((q) => q.isFetchNextPageError && readApiError(q.error).code === 'INVALID_CURSOR')
  const hasMore = activeQueries.some((q) => q.hasNextPage && !(q.isFetchNextPageError && readApiError(q.error).code === 'INVALID_CURSOR'))
  const isFetchingNextPage = activeQueries.some((q) => q.isFetchingNextPage)
  const isFetchNextPageError = activeQueries.some((q) => q.isFetchNextPageError)
  const stillLooking = items.length === 0 && hasMore && trailingEmpty >= AUDIT_EMPTY_PAGES_FOLLOWED
  const days = groupByDay(items, timeZone)

  const loadOlder = () => {
    for (const q of activeQueries) {
      if (q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage()
    }
  }

  const footer =
    items.length > 0 || hasMore ? (
      <>
        {items.length > 0 && <span>{t('audit.activity.shown', { count: items.length })}</span>}
        {hasMore && (
          <Button variant="link" size="sm" className="ml-auto h-auto px-0" onClick={loadOlder} isLoading={isFetchingNextPage}>
            {t('audit.showOlder')}
          </Button>
        )}
      </>
    ) : undefined

  return (
    <SettingsCard label={label} footer={footer} bodyClassName="gap-0 pt-2">
      {days.map(({ day, entries }) => {
        const heading = dayHeading(day, { today, language, t })
        return (
          <div key={day || 'unknown'} className="flex flex-col">
            <h2 className="m-0 pb-1.5 pt-3.5 text-xs font-semibold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">{heading}</h2>
            <ol aria-label={heading} className="m-0 flex list-none flex-col p-0">
              {entries.map((entry) => (
                <li
                  key={entry.id}
                  data-kind={entry.kind}
                  className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3.5 border-t border-[rgb(var(--border-secondary))] py-2.5 first:border-t-0"
                >
                  <span aria-hidden="true" className={cn('mt-1.5 h-2 w-2 rounded-full', DOT[entry.tone])} />
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-sm font-semibold text-[rgb(var(--text-primary))]">{entry.title}</span>
                    {entry.detail && <div className="text-sm text-[rgb(var(--text-secondary))]">{entry.detail}</div>}
                  </div>
                  <span className="text-sm tabular-nums text-[rgb(var(--text-tertiary))]">{entry.when}</span>
                </li>
              ))}
            </ol>
          </div>
        )
      })}
      {items.length === 0 && !hasMore && <p className="m-0 py-3 text-sm text-[rgb(var(--text-tertiary))]">{empty}</p>}
      {stillLooking && <p className="m-0 py-3 text-sm text-[rgb(var(--text-secondary))]">{t('audit.noneYet')}</p>}
      {isFetchNextPageError &&
        (staleCursor ? (
          <p className="m-0 pt-3 text-xs text-[rgb(var(--text-secondary))]">
            {t('audit.staleCursor')}{' '}
            <Button variant="link" size="sm" className="h-auto px-0" onClick={onRestart}>{t('audit.startAgain')}</Button>
          </p>
        ) : (
          <p className="m-0 pt-3 text-xs text-[rgb(var(--state-danger-fg))]">{t('audit.olderFailed')}</p>
        ))}
    </SettingsCard>
  )
}
