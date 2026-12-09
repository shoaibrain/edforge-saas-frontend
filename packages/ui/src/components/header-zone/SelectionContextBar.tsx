/**
 * SelectionContextBar — the state-aware selection layer for table toolbars.
 *
 * Renders in the toolbar's footprint when rows are selected (the host swaps it
 * in place — same height, zero layout shift). The intelligence lives in the
 * action list the page computes from the selected rows + the user's role:
 *
 * - `applicableIds` smaller than the selection → a count chip ("Send reminder
 *   · 3"); the confirm handler receives exactly those ids, never the raw
 *   selection.
 * - `applicableIds` empty → visible but disabled, with a plain-language
 *   `disabledReason` in the tooltip.
 * - `locked` (role lacks permission) → visible with a lock glyph + reason
 *   (discoverability, not hidden).
 *
 * Single-select renders the `peek` strip (avatar + name + key stat) in place
 * of the count. Esc (while mounted) and ✕ clear the selection. The actions row
 * scrolls horizontally rather than wrapping. Heavy surfaces (drawer/modal) are
 * the page's concern — this bar only invokes `onAction(applicableIds)`.
 *
 * `variant="float"` (#790 S6-08, P-2 "Rows selected") is the dark bar that
 * floats at the foot of a list once a row is ticked: the count, the bulk
 * actions, "Select all N" and Clear. The phone has no bulk selection, so the
 * floating bar renders nothing there. The words default to
 * `common.selection` (en / ne).
 */

import { useEffect, useMemo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Lock, X } from 'lucide-react'
import { cn, focusRing } from '../../utils'
import { localDigits } from '@edforge/date-utils'
import { useIsPhone, useIsPhonePortrait } from '../../hooks/useBreakpoint'

export interface SelectionAction {
  id: string
  label: string
  icon?: ReactNode
  /** Ids of the selected rows this action can apply to. */
  applicableIds: string[]
  /**
   * Applies to the whole selection, rows on other pages included ("Select
   * all N" on a list the server pages): never disabled for want of ids and no
   * subset count; the handler reads the list's `ListSelection.scope`.
   */
  wholeSelection?: boolean
  /** The signed-in role lacks permission — render with a lock, don't hide. */
  locked?: boolean
  /** Tooltip when locked (e.g. "Requires Admin"). */
  lockedReason?: string
  /** Plain-language tooltip when nothing in the selection qualifies. */
  disabledReason?: string
  danger?: boolean
  onAction?: (applicableIds: string[]) => void
}

export interface SelectionContextBarLabels {
  selected: (count: number) => string
  selectAll: (total: number) => string
  clear: string
}

/** `toolbar`: swaps into the toolbar's footprint. `float`: the dark bar at the list's foot. */
export type SelectionContextBarVariant = 'toolbar' | 'float'

export interface SelectionContextBarProps {
  selectedCount: number
  /** Total selectable rows — enables the "Select all N" affordance. */
  totalCount?: number
  onClear: () => void
  onSelectAll?: () => void
  actions: SelectionAction[]
  /** Single-select peek strip (avatar + name + one key stat line). */
  peek?: ReactNode
  labels?: Partial<SelectionContextBarLabels>
  variant?: SelectionContextBarVariant
  className?: string
  'aria-label'?: string
}

export function SelectionContextBar({
  selectedCount,
  totalCount,
  onClear,
  onSelectAll,
  actions,
  peek,
  labels: labelOverrides,
  variant = 'toolbar',
  className,
  'aria-label': ariaLabel,
}: SelectionContextBarProps) {
  const { t, i18n } = useTranslation('common')
  // Nepali digits on a phone held upright, as the HIG labels show them.
  const digits = useIsPhonePortrait() ? i18n.language : 'en'
  const isPhone = useIsPhone()
  const float = variant === 'float'
  const labels = useMemo<SelectionContextBarLabels>(
    () => ({
      selected: (count) => t('selection.selected', { n: localDigits(count, digits), defaultValue: `${count} selected` }),
      selectAll: (total) => t('selection.selectAll', { n: localDigits(total, digits), defaultValue: `Select all ${total}` }),
      clear: float
        ? t('selection.clear', { defaultValue: 'Clear' })
        : t('selection.clearSelection', { defaultValue: 'Clear selection' }),
      ...labelOverrides,
    }),
    [t, digits, float, labelOverrides],
  )

  // Esc clears the selection while the bar is mounted (the bar only exists
  // when a selection does).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClear()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClear])

  if (float) {
    if (isPhone || selectedCount === 0) return null
    return (
      <FloatBar
        selectedCount={selectedCount}
        totalCount={totalCount}
        onClear={onClear}
        onSelectAll={onSelectAll}
        actions={actions}
        labels={labels}
        ariaLabel={ariaLabel ?? t('selection.aria', { defaultValue: 'Selection actions' })}
        className={className}
      />
    )
  }

  return (
    <div
      role="toolbar"
      aria-label={ariaLabel ?? t('selection.aria', { defaultValue: 'Selection actions' })}
      className={cn(
        'flex min-h-9 items-center gap-3 rounded-lg border-l-2 border-l-[rgb(var(--border-focus))] bg-gradient-to-r from-[rgb(var(--state-success-bg)/0.35)] to-transparent px-3 py-1.5',
        className,
      )}
    >
      {/* Left: clear + count / peek */}
      <div className="flex min-w-0 shrink-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onClear}
          aria-label={labels.clear}
          className={cn(
            'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-tertiary))] transition-colors hover:text-[rgb(var(--text-primary))]',
            focusRing,
          )}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        {selectedCount === 1 && peek ? (
          <div className="flex min-w-0 items-center gap-2">{peek}</div>
        ) : (
          <span className="whitespace-nowrap text-sm font-semibold tabular-nums text-[rgb(var(--text-primary))]">
            {labels.selected(selectedCount)}
          </span>
        )}
        {/* Polite announcement so screen readers track the selection size. */}
        <span className="sr-only" aria-live="polite">
          {labels.selected(selectedCount)}
        </span>
      </div>

      {/* Middle: actions — horizontal scroll, never wraps */}
      <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
        {actions.map((action) => {
          const applicable = action.wholeSelection ? selectedCount : action.applicableIds.length
          const off = action.locked || applicable === 0
          const showCount = !off && applicable < selectedCount
          const title = action.locked
            ? action.lockedReason
            : applicable === 0
              ? action.disabledReason
              : showCount
                ? `${action.label} · ${applicable}/${selectedCount}`
                : undefined
          return (
            <button
              key={action.id}
              type="button"
              aria-disabled={off || undefined}
              title={title}
              onClick={() => {
                if (off) return
                action.onAction?.(action.applicableIds)
              }}
              className={cn(
                'group/file inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-xs font-medium transition-colors',
                focusRing,
                action.danger
                  ? 'border-[rgb(var(--state-danger-fg)/0.35)] bg-[rgb(var(--background-secondary))] text-[rgb(var(--state-danger-fg))]'
                  : 'border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-secondary))]',
                off ? 'cursor-not-allowed opacity-45' : 'hover:bg-[rgb(var(--background-tertiary))]',
              )}
            >
              {action.icon}
              {action.label}
              {showCount ? (
                <span className="inline-flex min-w-4 items-center justify-center rounded-full bg-[rgb(var(--state-success-bg)/0.5)] px-1.5 text-2xs font-bold tabular-nums text-[rgb(var(--state-success-fg))]">
                  {applicable}
                </span>
              ) : null}
              {action.locked ? (
                <Lock className="h-3 w-3 text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
              ) : null}
            </button>
          )
        })}
      </div>

      {/* Right: select-all */}
      {onSelectAll && totalCount != null && selectedCount < totalCount ? (
        <button
          type="button"
          onClick={onSelectAll}
          className={cn(
            'hidden shrink-0 whitespace-nowrap text-xs font-medium text-[rgb(var(--state-success-fg))] hover:underline sm:inline',
            focusRing,
          )}
        >
          {labels.selectAll(totalCount)}
        </button>
      ) : null}
    </div>
  )
}

interface FloatBarProps {
  selectedCount: number
  totalCount?: number
  onClear: () => void
  onSelectAll?: () => void
  actions: SelectionAction[]
  labels: SelectionContextBarLabels
  ariaLabel: string
  className?: string
}

/** The dark bar at the foot of a list (P-2 "Rows selected"). */
function FloatBar({
  selectedCount,
  totalCount,
  onClear,
  onSelectAll,
  actions,
  labels,
  ariaLabel,
  className,
}: FloatBarProps) {
  const button = cn(
    'inline-flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-sm font-semibold transition-colors',
    focusRing,
  )
  return (
    <div
      role="toolbar"
      aria-label={ariaLabel}
      data-variant="float"
      className={cn(
        'sticky bottom-4 z-20 mx-auto flex w-fit max-w-full items-center gap-2 rounded-2xl bg-[rgb(var(--background-inverse))] p-2 text-[rgb(var(--text-inverted))] shadow-lg',
        className,
      )}
    >
      <span className="whitespace-nowrap px-2 text-sm font-semibold tabular-nums" aria-live="polite">
        {labels.selected(selectedCount)}
      </span>
      <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto">
        {actions.map((action) => {
          const applicable = action.wholeSelection ? selectedCount : action.applicableIds.length
          const off = action.locked || applicable === 0
          return (
            <button
              key={action.id}
              type="button"
              aria-disabled={off || undefined}
              title={action.locked ? action.lockedReason : applicable === 0 ? action.disabledReason : undefined}
              onClick={() => {
                if (!off) action.onAction?.(action.applicableIds)
              }}
              className={cn(
                button,
                'bg-[rgb(var(--text-inverted)/0.12)]',
                off ? 'cursor-not-allowed opacity-50' : 'hover:bg-[rgb(var(--text-inverted)/0.2)]',
              )}
            >
              {action.icon}
              {action.label}
              {!off && applicable < selectedCount ? (
                <span className="tabular-nums opacity-75">{applicable}</span>
              ) : null}
              {action.locked ? <Lock className="h-3 w-3" aria-hidden="true" /> : null}
            </button>
          )
        })}
      </div>
      {onSelectAll && totalCount != null && selectedCount < totalCount ? (
        <button type="button" onClick={onSelectAll} className={cn(button, 'underline-offset-2 hover:underline')}>
          {labels.selectAll(totalCount)}
        </button>
      ) : null}
      <button type="button" onClick={onClear} className={cn(button, 'hover:bg-[rgb(var(--text-inverted)/0.12)]')}>
        {labels.clear}
      </button>
    </div>
  )
}
