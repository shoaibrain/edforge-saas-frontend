/**
 * ListState: the one rendering of each list state (#790 S6-09, P-2 board 5
 * "No match"). Never blank:
 *
 * - `loading`: skeleton rows at the list's row height, announced once.
 * - `empty`: the ListSpec's `empty` line and its action.
 * - `filtered`: names the cause (the search and the pressed filter) and offers
 *   Clear search and Show all; the phone says "with these filters" and offers
 *   Clear filters.
 * - `error`: the kit's centred error card (ErrorState) with Try again.
 * - `denied`: says the list is not open to this role and who can grant it.
 *
 * Pick the state with `listStateOf` (states-model.ts).
 */
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn, focusRing } from '../../utils'
import { Skeleton } from '../Skeleton'
import { ErrorState } from '../states/ErrorState'
import type { ListLayout, ListSpec } from './list-spec'
import type { ListStateKind } from './states-model'

export interface ListStateProps {
  state: ListStateKind
  /** What the list holds, plural and already translated ("students"). */
  list?: string
  layout?: ListLayout
  /** `loading`: skeleton rows; 8 by default (9 with `page`). */
  rows?: number
  /** `loading`: the whole list is still coming, so its toolbar is drawn too and the rows sit in their card (the locked student list). */
  page?: boolean
  /** `empty`: the ListSpec's empty line and action. */
  empty?: ListSpec<unknown>['empty']
  /** `filtered`: the search typed. */
  search?: string
  /** `filtered`: the pressed filter in words, already translated ("those below 90%"). */
  cause?: string
  onClearSearch?: () => void
  /** `filtered`: clears the search and every filter. */
  onShowAll?: () => void
  /** `error`. */
  onRetry?: () => void
  /** `denied`: who can grant access, already translated ("A school administrator"). */
  grantedBy?: string
  className?: string
}

const PANEL =
  'flex flex-col items-center gap-1 rounded-2xl border-[0.5px] border-[rgb(var(--border-primary)/0.15)] bg-[rgb(var(--background-secondary))] px-6 py-8 text-center'
const TITLE = 'text-phone-subhead font-semibold leading-snug text-[rgb(var(--text-primary))]'
const BODY = 'text-phone-footnote text-[rgb(var(--text-secondary))]'
const BUTTON = cn(
  'inline-flex min-h-9 items-center rounded-xl px-3.5 text-sm font-semibold transition-colors',
  focusRing,
)
const PLAIN = 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary)/0.7)]'
const TINT = 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))] hover:bg-[rgb(var(--tint-soft)/0.8)]'

/** Line widths (%) of the skeleton rows, as the locked list draws them, so the column never reads as one block. */
const LOADING_LINES = [
  [50, 30],
  [63, 37],
  [76, 44],
  [54, 51],
  [67, 33],
  [80, 40],
  [58, 47],
  [71, 54],
  [84, 36],
] as const

function Actions({ children }: { children: ReactNode }) {
  return <div className="mt-3 flex flex-wrap items-center justify-center gap-2">{children}</div>
}

export function ListState({
  state,
  list,
  layout = 'desktop',
  rows: rowsAsked,
  empty,
  search,
  cause,
  onClearSearch,
  onShowAll,
  onRetry,
  grantedBy,
  page = false,
  className,
}: ListStateProps) {
  const { t } = useTranslation('common')
  const things = list ?? t('listState.rows', { defaultValue: 'rows' })
  const phone = layout === 'phone'
  const q = search?.trim() || undefined
  const rows = rowsAsked ?? (page ? 9 : 8)

  if (state === 'loading' && page) {
    return (
      <div role="status" aria-live="polite" aria-busy="true" data-list-state="loading" className={className}>
        <span className="sr-only">{t('hig.loading', { defaultValue: 'Loading' })}</span>
        <div aria-hidden="true" className="mb-3 flex flex-wrap items-center gap-2 py-2.5 phone:py-2">
          <Skeleton className="h-10 w-60 rounded-xl phone:w-full" />
          <Skeleton className="h-9 w-27.5 rounded-full phone:hidden" />
          <Skeleton className="h-8 w-90 max-w-full rounded-full phone:h-9 phone:w-[70%]" />
        </div>
        <div aria-hidden="true" className="overflow-hidden rounded-xl bg-[rgb(var(--background-secondary))]">
          {LOADING_LINES.slice(0, rows).map(([a, b], i) => (
            <div key={i} className="flex min-h-14 items-center gap-3 px-4 py-2 [&+&]:border-t [&+&]:border-solid [&+&]:border-[rgb(var(--separator))]">
              <Skeleton className="h-10 w-10 flex-none rounded-full" />
              <span className="flex min-w-0 flex-1 flex-col gap-2">
                <Skeleton style={{ width: `${a}%` }} />
                <Skeleton className="h-3" style={{ width: `${b}%` }} />
              </span>
              <Skeleton className="w-16 flex-none phone:hidden" />
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (state === 'loading') {
    return (
      <div role="status" aria-live="polite" aria-busy="true" data-list-state="loading" className={className}>
        <span className="sr-only">{t('hig.loading', { defaultValue: 'Loading' })}</span>
        {Array.from({ length: rows }, (_, i) => (
          <div
            key={i}
            aria-hidden="true"
            className="flex min-h-13 items-center gap-3 border-b-[0.5px] border-[rgb(var(--border-primary)/0.15)] px-4"
          >
            <Skeleton className="h-8 w-8 flex-none rounded-full" />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <Skeleton className="h-3.5 w-2/5" />
              <Skeleton className="h-3 w-1/4" />
            </div>
            {!phone && <Skeleton className="h-3.5 w-16" />}
          </div>
        ))}
      </div>
    )
  }

  if (state === 'error') {
    return (
      <ErrorState
        data-list-state="error"
        className={className}
        title={t('listState.errorTitle', { defaultValue: 'This list did not load' })}
        description={t('listState.errorBody', { defaultValue: 'Check your connection and try again.' })}
        onRetry={onRetry}
      />
    )
  }

  if (state === 'denied') {
    return (
      <div data-list-state="denied" className={cn(PANEL, className)}>
        <p className={TITLE}>{t('listState.deniedTitle', { defaultValue: 'You do not have access to this list' })}</p>
        <p className={BODY}>
          {grantedBy
            ? t('listState.deniedWho', { who: grantedBy, defaultValue: `${grantedBy} can give you access.` })
            : t('listState.deniedAdmin', { defaultValue: 'An organization admin can give you access.' })}
        </p>
      </div>
    )
  }

  if (state === 'empty') {
    return (
      <div role="status" data-list-state="empty" className={cn(PANEL, className)}>
        <p className={TITLE}>{empty?.title ?? t('listState.emptyTitle', { list: things, defaultValue: `No ${things} yet` })}</p>
        {empty?.action && (
          <Actions>
            <a href={empty.action.href} className={cn(BUTTON, TINT)}>
              {empty.action.label}
            </a>
          </Actions>
        )}
      </div>
    )
  }

  // filtered: name the cause, then offer the way out.
  const title = q
    ? phone && cause
      ? t('listState.matchFilters', { list: things, q, defaultValue: `No ${things} match “${q}” with these filters` })
      : cause
        ? t('listState.matchCause', { list: things, q, cause, defaultValue: `No ${things} match “${q}” among ${cause}` })
        : t('listState.match', { list: things, q, defaultValue: `No ${things} match “${q}”` })
    : cause && !phone
      ? t('listState.cause', { list: things, cause, defaultValue: `No ${things} among ${cause}` })
      : t('hig.noMatches', { list: things, defaultValue: `No ${things} match these filters` })
  const clearSearch = q && onClearSearch && (!phone || !cause)
  const showAll = onShowAll && (!phone || !!cause || !q)
  return (
    <div role="status" data-list-state="filtered" className={cn(PANEL, className)}>
      <p className={TITLE}>{title}</p>
      {q && <p className={BODY}>{t('listState.hintSearch', { list: things, defaultValue: `Check the spelling, or search all ${things}.` })}</p>}
      {(clearSearch || showAll) && (
        <Actions>
          {clearSearch && (
            <button type="button" onClick={onClearSearch} className={cn(BUTTON, PLAIN)}>
              {t('hig.clearSearch', { defaultValue: 'Clear search' })}
            </button>
          )}
          {showAll && (
            <button type="button" onClick={onShowAll} className={cn(BUTTON, TINT)}>
              {phone ? t('hig.clearFilters', { defaultValue: 'Clear filters' }) : t('listState.showAll', { defaultValue: 'Show all' })}
            </button>
          )}
        </Actions>
      )}
    </div>
  )
}
