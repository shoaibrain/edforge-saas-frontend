/**
 * The table's toolbar (DT-1, DT-2, D-17): one search field, the dropdown
 * filter pills, the status presets (plain until chosen), the List/Cards
 * switch and ⋯ More (export). A phone gets the thin line instead (PhoneLine):
 * search and one Show button that opens the Show sheet. Once rows are
 * ticked the bulk bar takes the toolbar's place, same footprint (DT-4).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { LayoutGrid, List, Search, X } from 'lucide-react'
import { cn, focusRing } from '../../utils'
import { MoreMenu, type MoreMenuItem } from '../page-kit/MoreMenu'
import { useTableLabels, type TableLabels } from './labels'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { useDockOwnsSearch } from '@edforge/config/dock-place'
import { PlainInput } from '../forms/Plain'
import { LineSearch, PhoneLine } from './PhoneLine'
import { FilterPill } from './parts'
import type { SheetBulkAction, SheetChoice, TableSheet } from './sheet'
import type { TableUrlState } from './url-state'

export type TableView = 'list' | 'cards'

const PRESET =
  'inline-flex h-8 touch:h-11 flex-none items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-sm font-medium leading-5.5 transition-colors duration-150'

/**
 * A preset. On iPad and desktop the header is quiet (DT-6): presets not chosen read as plain words with their count in the
 * same weight and colour, and one with nothing in it steps out. A phone keeps the counts in `text-primary`.
 */
function Preset({ choice, count, on, quiet, tight, onPress, fmt }: { choice: SheetChoice | { value: undefined; label: string }; count?: number; on: boolean; quiet: boolean; tight?: boolean; onPress: () => void; fmt: (n: number) => string }) {
  if (quiet && !on && count === 0) return null
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onPress}
      className={cn(PRESET, tight && 'px-1.75', focusRing, on ? 'bg-tint-soft text-tint-ink' : 'text-text-secondary hover:bg-background-tertiary')}
    >
      {'dot' in choice && choice.dot && <i aria-hidden="true" data-preset-dot="" className="h-1.75 w-1.75 flex-none rounded-full bg-state-warning-mark" />}
      {choice.label}
      {count !== undefined && (
        <b className={cn('tabular-nums', on ? 'font-semibold text-tint-ink' : quiet ? 'font-medium text-current' : count === 0 ? 'font-semibold text-text-tertiary' : 'font-semibold text-text-primary')}>{fmt(count)}</b>
      )}
    </button>
  )
}

export interface PresetRowProps {
  /** Names the group ("Show"). */
  label: string
  /** The presets in order; `count` is drawn after the words. */
  items: readonly { value: string; label: string; count?: number }[]
  /** The pressed preset. */
  value: string
  onChange: (value: string) => void
  className?: string
}

/**
 * The table toolbar's presets on their own, for a list that is not a table (Exams): the same sizes (32px, 44px on
 * touch), the quiet header on iPad and desktop (DT-6), and on a phone one row that scrolls sideways.
 */
export function PresetRow({ label, items, value, onChange, className }: PresetRowProps) {
  const labels = useTableLabels()
  const quiet = useBreakpoint() !== 'phone'
  // The frame's row: it wraps on iPad and desktop; on phone it runs to the screen edges and scrolls, with no fade.
  const layout = quiet ? 'flex-wrap' : '-mx-4 overflow-x-auto px-4 [scrollbar-width:none]'
  return (
    <div role="group" aria-label={label} className={cn('flex min-w-0 items-center gap-1', layout, className)}>
      {items.map((c) => (
        <Preset key={c.value} choice={c} count={c.count} on={value === c.value} onPress={() => onChange(c.value)} quiet={quiet} fmt={labels.formatNumber} />
      ))}
    </div>
  )
}

export interface ToolbarProps<Row> {
  sheet: TableSheet<Row>
  url: TableUrlState
  labels: TableLabels
  phone: boolean
  /** Counts per preset value; `''` is All. */
  counts?: Readonly<Record<string, number>>
  view?: TableView
  onView?: (view: TableView) => void
  more?: readonly MoreMenuItem[]
  debounceMs: number
  /** Rows matching the search and filters, when the server counts them. */
  matching?: number
  /** Rows on hand that match. */
  shown: number
}

export function TableToolbar<Row>({ sheet, url, labels, phone, counts, view, onView, more, debounceMs, matching, shown }: ToolbarProps<Row>) {
  const dockSearch = useDockOwnsSearch()
  const committed = url.query.q ?? ''
  const [text, setText] = useState(committed)
  const last = useRef(committed)
  useEffect(() => {
    if (committed === last.current) return
    last.current = committed
    setText(committed)
  }, [committed])
  useEffect(() => {
    const term = text.trim()
    if (term === last.current) return
    const timer = setTimeout(() => {
      last.current = term
      url.set({ q: term || undefined })
    }, debounceMs)
    return () => clearTimeout(timer)
  }, [text, debounceMs, url])

  const field =
    sheet.search === false ? null : (
      <>
        <PlainInput
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={sheet.search.placeholder}
          aria-label={sheet.search.label ?? labels.search(sheet.label)}
          maxLength={sheet.search.maxLength ?? 200}
          className={cn(
            'min-w-0 flex-1 border-0 bg-transparent text-text-primary outline-none placeholder:text-text-tertiary [&::-webkit-search-cancel-button]:hidden',
            phone ? 'text-phone-subhead' : 'text-phone-subhead touch:text-base',
          )}
        />
      </>
    )
  // One search (DK-13): while the dock's search circle is on screen it is the list's search, so the list draws none.
  const search =
    !field || dockSearch ? null : (
      <label
        className={cn(
          'flex h-10 touch:h-11 min-w-0 flex-none items-center gap-2 rounded-xl bg-background-tertiary px-3 text-text-secondary',
          'focus-within:ring-2 focus-within:ring-[rgb(var(--border-focus))]',
          sheet.presets?.tight && !phone ? 'w-52' : 'w-60',
        )}
      >
        <Search className="h-4.5 w-4.5 flex-none" aria-hidden="true" />
        {field}
      </label>
    )

  const pills = (sheet.filters ?? []).map((f) => <FilterPill key={f.key} filter={f} value={url.filter(f.key)} onChange={(v) => url.setFilter(f.key, v)} />)
  const p = sheet.presets
  const all = p && <Preset choice={{ value: undefined, label: p.all }} count={counts?.['']} on={!url.preset} onPress={() => url.setPreset(undefined)} quiet={!phone} tight={p.tight && !phone} fmt={labels.formatNumber} />
  const presets = p ? (
    <>
      {p.allAt !== 'last' && all}
      {p.choices.map((c) => (
        <Preset key={c.value} choice={c} count={counts?.[c.value]} on={url.preset === c.value} onPress={() => url.setPreset(c.value)} quiet={!phone} tight={p.tight && !phone} fmt={labels.formatNumber} />
      ))}
      {p.allAt === 'last' && all}
      {/* The divider goes with what follows it: a preset with nothing in it steps out on a wide screen. */}
      {[...(p.alert ? [p.alert] : []), ...(p.after ?? [])].some((c) => phone || url.preset === c.value || counts?.[c.value] !== 0) && <span aria-hidden="true" className="mx-1 h-5 w-px flex-none bg-separator" />}
      {p.alert && <Preset choice={p.alert} count={counts?.[p.alert.value]} on={url.preset === p.alert.value} onPress={() => url.setPreset(p.alert!.value)} quiet={!phone} tight={p.tight && !phone} fmt={labels.formatNumber} />}
      {p.after?.map((c) => (
        <Preset key={c.value} choice={c} count={counts?.[c.value]} on={url.preset === c.value} onPress={() => url.setPreset(c.value)} quiet={!phone} tight={p.tight && !phone} fmt={labels.formatNumber} />
      ))}
    </>
  ) : null
  const fade = '[mask-image:linear-gradient(to_right,rgb(var(--text-primary))_calc(100%-24px),transparent)] [scrollbar-width:none]'
  const viewSwitch =
    view && onView && !phone ? (
      <span role="radiogroup" aria-label={labels.view} className="ms-auto inline-flex flex-none gap-0.5 rounded-[10px] bg-background-tertiary p-0.5">
        {(['list', 'cards'] as const).map((v) => {
          const Icon = v === 'list' ? List : LayoutGrid
          return (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={view === v}
              aria-label={v === 'list' ? labels.list : labels.cards}
              onClick={() => onView(v)}
              className={cn("grid h-9 w-11 place-items-center rounded-lg text-text-secondary touch:relative touch:after:absolute touch:after:inset-x-0 touch:after:-inset-y-1 touch:after:content-['']", view === v && 'bg-background-elevated text-text-primary shadow-chosen', focusRing)}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
            </button>
          )
        })}
      </span>
    ) : null
  const menu = more && more.length > 0 ? <MoreMenu label={labels.more} items={more} className={cn(!viewSwitch && 'ms-auto', 'flex-none')} /> : null

  if (phone) {
    return (
      <PhoneLine
        sheet={sheet}
        url={url}
        labels={labels}
        counts={counts}
        matching={matching}
        shown={shown}
        search={field && !dockSearch ? <LineSearch>{field}</LineSearch> : null}
      />
    )
  }
  return (
    <>
      {search}
      {pills}
      {presets && (
        <div role="group" aria-label={labels.show} className={cn('flex min-w-0 flex-1 items-center gap-1', p?.wrap ? 'order-last basis-full flex-wrap' : cn('overflow-x-auto @max-5xl/tb:order-last @max-5xl/tb:basis-full', fade))}>
          {presets}
        </div>
      )}
      {!presets && <span className="flex-1" />}
      {viewSwitch}
      {menu}
    </>
  )
}

export interface BulkBarProps<Row> {
  actions: readonly SheetBulkAction<Row>[]
  /** The selected rows on hand. */
  rows: readonly Row[]
  count: number
  /** "All N selected, except K" (the server's scope). */
  allExcept?: { total: number; except: number }
  offerAll?: number
  onSelectAll: () => void
  onClear: () => void
  onRun: (action: SheetBulkAction<Row>) => void
  labels: TableLabels
  note?: ReactNode
}

/** The bulk bar: clear, "3 selected", Select all N, then the actions, plain words, one filled at most. */
export function BulkBar<Row>({ actions, rows, count, allExcept, offerAll, onSelectAll, onClear, onRun, labels, note }: BulkBarProps<Row>) {
  return (
    <>
      <button
        type="button"
        onClick={onClear}
        aria-label={labels.clear}
        className={cn('relative grid h-8 w-8 flex-none place-items-center rounded-full bg-background-tertiary text-text-secondary after:absolute after:-inset-1.5', focusRing)}
      >
        <X className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
      </button>
      <b className="whitespace-nowrap text-phone-subhead font-semibold tabular-nums text-text-primary">
        {allExcept ? labels.selectedAllExcept(allExcept.total, allExcept.except) : labels.selected(count)}
      </b>
      {offerAll !== undefined && (
        <button type="button" onClick={onSelectAll} className={cn('whitespace-nowrap rounded-md text-sm font-medium leading-5.5 text-tint-ink', focusRing)}>
          {labels.selectAll(offerAll)}
        </button>
      )}
      {note}
      <span className="flex-1" />
      {actions.map((a) => {
        const reason = a.disabledReason?.(rows)
        return (
          <button
            key={a.id}
            type="button"
            disabled={!!reason}
            title={reason}
            onClick={() => onRun(a)}
            className={cn(
              'inline-flex h-9 touch:h-11 flex-none items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-sm font-semibold leading-5.5 transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40',
              focusRing,
              a.primary ? 'bg-tint text-on-tint hover:bg-tint-pressed' : a.danger ? 'text-state-danger-fg hover:bg-state-danger-bg' : 'text-tint-ink hover:bg-tint-soft',
            )}
          >
            {a.icon}
            {a.label(count)}
          </button>
        )
      })}
    </>
  )
}
