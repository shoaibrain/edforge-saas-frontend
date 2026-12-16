/**
 * ListSpec and FieldSpec: one shape for every list (audit §7.2, W3-A). A
 * module declares a list once: its fields, its filter groups, the row's id
 * and its link. The phone reads the fields as `MobileCardRow` slots, tablet
 * and desktop read them as `DataTable` columns, so both layouts show the same
 * words from the same formatter.
 *
 * It is a shape, not a framework: the module still owns its reads (one query
 * key on every width) and its URL contract. Nothing here fetches.
 */
import type { ReactNode } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import type { FilterGroup } from '../hig/filters'
import type { DataTableColumnMeta } from './types'

/**
 * Which layouts show a field as a column. 1: always, also while Quick look
 * narrows the table. 2: dropped while Quick look is open. 3: dropped on
 * tablet too (the boards' `tb: false`). The phone shows card slots only.
 */
export type FieldPriority = 1 | 2 | 3

/**
 * Hides a table cell from 768 to 1279 px (S7-03): a hand-drawn table puts it
 * on the `<th>` and `<td>` of each column the board marks `tb: false`, the
 * columns a priority-3 field would be. CSS, so the one desktop table narrows
 * on a tablet without a second render. It runs through iPad landscape (1024
 * and 1180 px, beside the sidebar), where the third-rank column wrapped a role
 * pill to six lines (Shell deep review).
 */
export const TABLET_HIDDEN = 'md:max-xl:hidden'

/** The `MobileCardRow` slot a field fills on the phone; `none` keeps it to the wide table. */
export type CardSlot = 'title' | 'meta' | 'trailing' | 'none'

export interface FieldColumn<Row> {
  /** Column width in px (TanStack `size`). */
  width?: number
  /** @default 'start' */
  align?: 'start' | 'center' | 'end'
  /** The value of `sort=` in the URL; set it for a sortable column. */
  sortKey?: string
  /** What device-side sorting compares. Defaults to the field's `text`. */
  sortValue?: (row: Row) => string | number
  /** Extra classes for the column's `<th>` and `<td>`. */
  className?: string
}

export interface FieldSpec<Row> {
  id: string
  /** The column head and the card's accessible name: the same word on every layout. */
  label: string
  /** The shared formatter: money, BS date, status tone. */
  value: (row: Row) => ReactNode
  /** Plain text of the value, for sorting and export. */
  text?: (row: Row) => string
  card: CardSlot
  column?: FieldColumn<Row>
  priority: FieldPriority
}

/** The URL's page sizes. 25 rows is the default everywhere (issue 790). */
export const LIST_PAGE_SIZES = [25, 50, 100] as const
export const LIST_DEFAULT_PAGE_SIZE = 25

export type ListLayout = 'phone' | 'tablet' | 'desktop'

export interface ListSort {
  key: string
  dir: 'asc' | 'desc'
}

export interface ListSpec<Row> {
  /** 'finance.payments': the persistence key and the test id. */
  id: string
  fields: readonly FieldSpec<Row>[]
  /** The filter groups: the FilterSheet on the phone, pills on desktop. */
  filters?: readonly FilterGroup<Row>[]
  rowId: (row: Row) => string
  /** The record's own page: pushed on the phone, the Quick look footer link on desktop. */
  rowHref: (row: Row) => string
  /** Server search (`q`): sent after 300 ms once at least 2 characters long. */
  search?: { server: boolean; minChars?: number; debounceMs?: number }
  /** Quick look beside the table at 1280 and up: 384 px (Students) or 400 px (Payments). */
  quickLook?: { width: 384 | 400 }
  /** @default LIST_PAGE_SIZES */
  sizes?: readonly number[]
  /** The list's empty state: what is missing, and what to do. */
  empty: { title: string; action?: { label: string; href: string } }
}

// ---------------------------------------------------------------------------
// Fields per layout
// ---------------------------------------------------------------------------

/** The fields shown as columns on a layout; Quick look keeps the key ones. */
export function visibleFields<Row>(fields: readonly FieldSpec<Row>[], opts: { layout: ListLayout; quickLook?: boolean }): FieldSpec<Row>[] {
  if (opts.layout === 'phone') return fields.filter((f) => f.card !== 'none')
  const max: FieldPriority = opts.quickLook ? 1 : opts.layout === 'tablet' ? 2 : 3
  return fields.filter((f) => f.priority <= max)
}

const ALIGN: Record<NonNullable<FieldColumn<unknown>['align']>, DataTableColumnMeta['align']> = {
  start: 'left',
  center: 'center',
  end: 'right',
}

/**
 * `DataTable` columns for a layout. A field with a `sortKey` sorts; the head
 * shows the arrow. On `desktop` a priority-3 column also carries
 * `TABLET_HIDDEN`, so a page that renders the desktop columns at every width
 * from 768 px still drops it on a tablet.
 */
export function fieldColumns<Row>(fields: readonly FieldSpec<Row>[], opts: { layout: Exclude<ListLayout, 'phone'>; quickLook?: boolean }): ColumnDef<Row, unknown>[] {
  return visibleFields(fields, opts).map((field) => {
    const sortValue = field.column?.sortValue ?? field.text
    const sortable = !!field.column?.sortKey && !!sortValue
    const tabletHidden = opts.layout === 'desktop' && field.priority === 3
    const className = [field.column?.className, tabletHidden ? TABLET_HIDDEN : undefined].filter(Boolean).join(' ') || undefined
    const meta: DataTableColumnMeta = {
      align: ALIGN[field.column?.align ?? 'start'],
      className,
    }
    return {
      id: field.id,
      header: field.label,
      ...(sortable ? { accessorFn: (row: Row) => sortValue!(row) } : {}),
      cell: ({ row }) => field.value(row.original),
      enableSorting: sortable,
      ...(field.column?.width !== undefined ? { size: field.column.width } : {}),
      meta,
    } satisfies ColumnDef<Row, unknown>
  })
}

export interface CardSlots {
  title: ReactNode
  meta?: ReactNode
  trailing?: ReactNode
}

/** The phone card's three slots for one row. */
export function cardSlots<Row>(fields: readonly FieldSpec<Row>[], row: Row): CardSlots {
  const slot = (name: Exclude<CardSlot, 'none'>) => fields.find((f) => f.card === name)
  const title = slot('title')
  const meta = slot('meta')
  const trailing = slot('trailing')
  return {
    title: title ? title.value(row) : null,
    ...(meta ? { meta: meta.value(row) } : {}),
    ...(trailing ? { trailing: trailing.value(row) } : {}),
  }
}

/**
 * What is wrong with a spec, in plain words; empty when it is sound. A card
 * has three fields at most (#717 §3.3), so each slot takes one field.
 */
export function listSpecProblems<Row>(spec: Pick<ListSpec<Row>, 'id' | 'fields'>): string[] {
  const problems: string[] = []
  const ids = new Set<string>()
  const sortKeys = new Set<string>()
  for (const f of spec.fields) {
    if (ids.has(f.id)) problems.push(`${spec.id}: two fields are called "${f.id}"`)
    ids.add(f.id)
    const key = f.column?.sortKey
    if (key) {
      if (sortKeys.has(key)) problems.push(`${spec.id}: two fields sort by "${key}"`)
      sortKeys.add(key)
      if (!f.column?.sortValue && !f.text) problems.push(`${spec.id}: "${f.id}" sorts by "${key}" but has no text or sortValue`)
    }
  }
  for (const name of ['title', 'meta', 'trailing'] as const) {
    const n = spec.fields.filter((f) => f.card === name).length
    if (n > 1) problems.push(`${spec.id}: ${n} fields fill the card's ${name}; a card slot takes one`)
  }
  if (!spec.fields.some((f) => f.card === 'title')) problems.push(`${spec.id}: no field is the card's title`)
  if (!spec.fields.some((f) => f.priority === 1)) problems.push(`${spec.id}: no field stays beside Quick look (priority 1)`)
  return problems
}

/** A phone row from the spec: the three slots and the record's link. */
export function cardRow<Row>(spec: Pick<ListSpec<Row>, 'fields' | 'rowHref'>, row: Row): CardSlots & { href: string } {
  return { ...cardSlots(spec.fields, row), href: spec.rowHref(row) }
}
