/**
 * One audit trail as a timeline with "Show older": its loading, refused,
 * failed and empty states, and a restart when the server no longer accepts
 * the paging cursor.
 */

import { readApiError } from '@edforge/api-client/errors'
import { ActivityTimeline, Button, InlineAlert, type ActivityItem } from '@edforge/ui'
import { AUDIT_EMPTY_PAGES_FOLLOWED, useFollowEmptyPages } from '@/hooks/useAudit'
import { isFilterRefusal, type Translate } from '@/lib/users-access'

interface AuditQuery {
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
  query: AuditQuery
  items: ActivityItem[]
  /** The copy for a refusal this trail documents, or null for any other error. */
  refusalOf: (err: unknown) => string | null
  empty: string
  /** Drops the loaded pages and reads from the newest again. */
  onRestart: () => void
  /** Offered when the server refuses the filters. */
  onClearFilters: () => void
  t: Translate
}

export function AuditFeed({ label, query, items, refusalOf, empty, onRestart, onClearFilters, t }: AuditFeedProps) {
  const trailingEmpty = useFollowEmptyPages(query)

  if (query.isPending) {
    return <div className="h-64 animate-pulse rounded-2xl bg-[rgb(var(--background-tertiary))]" aria-busy="true" />
  }

  const staleCursor = readApiError(query.error).code === 'INVALID_CURSOR'
  if (query.isError && !query.data) {
    const refusal = refusalOf(query.error)
    if (refusal) return <InlineAlert variant="warning">{refusal}</InlineAlert>
    if (isFilterRefusal(query.error)) {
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
          {t('audit.loadFailed')}
          <Button variant="outline" size="sm" onClick={() => void query.refetch()}>{t('usersAccess.error.retry')}</Button>
        </span>
      </InlineAlert>
    )
  }

  const stillLooking = items.length === 0 && query.hasNextPage && trailingEmpty >= AUDIT_EMPTY_PAGES_FOLLOWED
  return (
    <section aria-label={label} className="rounded-2xl border border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--background-primary))] px-5 py-4">
      <ActivityTimeline
        label={label}
        items={items}
        empty={empty}
        hasMore={query.hasNextPage && !(query.isFetchNextPageError && staleCursor)}
        onShowOlder={() => void query.fetchNextPage()}
        loadingOlder={query.isFetchingNextPage}
        showOlderLabel={t('audit.showOlder')}
        notice={
          <>
            {stillLooking && <p className="text-sm text-[rgb(var(--text-secondary))]">{t('audit.noneYet')}</p>}
            {query.isFetchNextPageError &&
              (staleCursor ? (
                <p className="text-xs text-[rgb(var(--text-secondary))]">
                  {t('audit.staleCursor')}{' '}
                  <Button variant="link" size="sm" className="h-auto px-0" onClick={onRestart}>{t('audit.startAgain')}</Button>
                </p>
              ) : (
                <p className="text-xs text-[rgb(var(--state-danger-fg))]">{t('audit.olderFailed')}</p>
              ))}
          </>
        }
      />
    </section>
  )
}
