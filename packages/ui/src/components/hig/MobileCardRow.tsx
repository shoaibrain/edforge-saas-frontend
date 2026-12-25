/**
 * MobileCardRow + MobileCardList — the phone replacement for every wide table
 * (#717 spec §3.3). Three fields at most, enforced by the type: there is no
 * `fields[]` to grow. Columns that do not make the cut live on the detail
 * screen; they are never squeezed into the meta line. On a phone a row is
 * min 56 high with a meta line or an avatar (52 without), padding 8 / 14,
 * with its title at 15 (#756 §3.2, §3.3); upright, no chevron: the boards' list
 * rows have none (L2, L4, F10), so the width goes to the meta line.
 */
import { Fragment, type ReactElement, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '../../utils'
import { Button } from '../Button'
import { Checkbox } from '../forms/Checkbox'
import { EmptyState } from '../states/EmptyState'
import { ErrorState } from '../states/ErrorState'
import { GroupedList, Pressable } from './GroupedList'
import { useHigLabels } from './labels'

export interface MobileCardRowProps {
  /** Field 1 — who or what (student name, receipt number). 16px semibold, up to two lines. */
  title: ReactNode
  /** Field 2 — the one fact that tells rows apart ("Grade 5 · Roll 12"). 14px secondary, one line. */
  meta?: ReactNode
  /** Field 3 — the value or status that drives the next action (amount, StatusBadge). Right-aligned. */
  trailing?: ReactNode
  /** Avatar (school photo or initials) or a status dot. Decoration, not a field. */
  leading?: ReactNode
  /** Push a detail screen … */
  href?: string
  /** … or open a sheet. */
  onPress?: () => void
  /** Bulk mode: a 44px checkbox sits before the row. */
  selectable?: boolean
  selected?: boolean
  onSelectedChange?: (selected: boolean) => void
  /** Accessible name of the checkbox, e.g. "Select Student Name". */
  selectLabel?: string
  /** A control that owns the row's taps (attendance StatusChoice). Replaces the chevron. */
  control?: ReactNode
  /**
   * One button beside a row that still opens (Staff's Invite or Remind pill,
   * #756 §6.4). It sits outside the pressable, never nested in the link, and
   * brings its own 44px hit area.
   */
  action?: ReactNode
  className?: string
}

export function MobileCardRow({
  title,
  meta,
  trailing,
  leading,
  href,
  onPress,
  selectable = false,
  selected = false,
  onSelectedChange,
  selectLabel,
  control,
  action,
  className,
}: MobileCardRowProps) {
  const pressable = !control && (href !== undefined || onPress !== undefined)
  return (
    <li className={cn('flex items-center', className)}>
      {selectable && (
        <label className="grid h-11 w-11 flex-none cursor-pointer place-items-center ps-2">
          <Checkbox checked={selected} onChange={(e) => onSelectedChange?.(e.target.checked)} aria-label={selectLabel} />
        </label>
      )}
      <Pressable
        href={control ? undefined : href}
        onPress={control ? undefined : onPress}
        className={cn(
          'flex min-h-15 w-full min-w-0 flex-1 items-center gap-3 py-2.5 text-[rgb(var(--text-primary))] phone:py-2',
          meta || leading ? 'phone:min-h-14' : 'phone:min-h-13',
          selectable ? 'ps-2 pe-4 phone:pe-3.5' : 'px-4 phone:px-3.5',
          control && 'pe-2',
          action && !control && 'pe-2 phone:pe-2',
        )}
      >
        {leading && <span className="flex-none">{leading}</span>}
        {/* The figure drops under the name when the two don't fit side by side (large text). */}
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-0.5">
          <span className="@container min-w-0 flex-[1_1_8em]">
            <span className="line-clamp-2 block @max-[10rem]:[&_.truncate]:whitespace-normal text-base font-semibold leading-snug phone:text-phone-subhead phone:font-normal">{title}</span>
            {meta && <span className="block truncate @max-[10rem]:whitespace-normal text-sm text-[rgb(var(--text-secondary))] phone:text-phone-footnote phone:text-[rgb(var(--text-tertiary))]">{meta}</span>}
          </span>
          {trailing !== undefined && trailing !== null && (
            <span className="ms-auto max-w-full text-end text-base font-semibold tabular-nums phone:text-phone-subhead">{trailing}</span>
          )}
        </span>
        {pressable && <ChevronRight aria-hidden="true" data-row-chevron="" className="h-4.5 w-4.5 flex-none text-[rgb(var(--text-tertiary))] phone:hidden" />}
      </Pressable>
      {control && <span className="flex-none pe-3">{control}</span>}
      {action && !control && <span className="flex-none pe-2">{action}</span>}
    </li>
  )
}

export interface MobileCardListProps<T> {
  items: readonly T[]
  getKey: (item: T) => string
  renderRow: (item: T) => ReactElement<MobileCardRowProps>
  state: 'loading' | 'error' | 'empty' | 'ready'
  /** Plain words: what is missing and what to do. */
  empty: { title: string; body?: string; action?: { label: string; href?: string; onPress?: () => void } }
  /** Shown with the error state; a retry button appears when `onRetry` is set. */
  errorTitle?: string
  onRetry?: () => void
  /** Cursor paging: one "Show N more" row. No numeric pager on phones. */
  hasMore?: boolean
  loadingMore?: boolean
  onLoadMore?: () => void
  /** Page size, used in the "Show N more" label. @default 25 */
  pageSize?: number
  /** GroupedList header and footer, e.g. "42 students". */
  header?: ReactNode
  footer?: ReactNode
  /** Accessible name when there is no header. */
  'aria-label'?: string
  className?: string
}

const SKELETON_ROWS = 5

export function MobileCardList<T>({
  items,
  getKey,
  renderRow,
  state,
  empty,
  errorTitle,
  onRetry,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  pageSize = 25,
  header,
  footer,
  'aria-label': ariaLabel,
  className,
}: MobileCardListProps<T>) {
  const labels = useHigLabels()

  if (state === 'error') {
    return (
      <ErrorState
        size="card"
        title={errorTitle}
        className={className}
        action={onRetry ? <Button variant="secondary" onClick={onRetry}>{labels.tryAgain}</Button> : undefined}
      />
    )
  }

  if (state === 'empty') {
    const action = empty.action
    return (
      <EmptyState
        size="card"
        title={empty.title}
        description={empty.body}
        className={className}
        action={
          action ? (
            action.href ? (
              <a
                href={action.href}
                onClick={action.onPress ? (e) => { e.preventDefault(); action.onPress?.() } : undefined}
                className="inline-flex h-11 items-center rounded-xl px-4 text-base font-semibold text-[rgb(var(--tint))] no-underline"
              >
                {action.label}
              </a>
            ) : (
              <Button variant="secondary" onClick={action.onPress}>{action.label}</Button>
            )
          ) : undefined
        }
      />
    )
  }

  return (
    <GroupedList header={header} footer={footer} aria-label={ariaLabel} className={className}>
      {state === 'loading'
        ? Array.from({ length: SKELETON_ROWS }, (_, i) => (
            <li key={i} aria-hidden="true" className="flex min-h-15 items-center gap-3 px-4 py-2.5">
              <span className="h-10 w-10 flex-none rounded-full bg-[rgb(var(--background-tertiary))]" />
              <span className="flex flex-1 flex-col gap-2">
                <span className="h-3.5 w-2/3 rounded bg-[rgb(var(--background-tertiary))]" />
                <span className="h-3 w-1/3 rounded bg-[rgb(var(--background-tertiary))]" />
              </span>
            </li>
          ))
        : items.map((item) => <Fragment key={getKey(item)}>{renderRow(item)}</Fragment>)}
      {state === 'loading' && (
        // A list holds only list items: the live region sits inside the item (axe `list`, S14-02).
        <li className="sr-only">
          <span role="status">{labels.loading}</span>
        </li>
      )}
      {state === 'ready' && hasMore && (
        <li>
          <button
            type="button"
            onClick={onLoadMore}
            disabled={loadingMore}
            aria-busy={loadingMore || undefined}
            className="flex min-h-12 w-full items-center justify-center border-0 bg-transparent px-4 text-base font-semibold text-[rgb(var(--tint))] active:bg-[rgb(var(--background-tertiary))] disabled:opacity-60"
          >
            {loadingMore ? labels.loading : labels.showMore(pageSize)}
          </button>
        </li>
      )}
    </GroupedList>
  )
}
