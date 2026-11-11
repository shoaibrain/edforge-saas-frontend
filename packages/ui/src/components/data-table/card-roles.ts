import type { Column } from '@tanstack/react-table'
import type { DataTableCardRole, DataTableColumnMeta } from './types'

/** Column ids the helpers in column-helpers.tsx produce; they become card chrome. */
export const CHROME_COLUMN_IDS = ['select', 'expand', 'actions'] as const
export type ChromeColumnId = (typeof CHROME_COLUMN_IDS)[number]

export type ResolvedCardRole = DataTableCardRole | ChromeColumnId

function metaOf<TData>(column: Column<TData, unknown>): DataTableColumnMeta | undefined {
  return column.columnDef.meta as DataTableColumnMeta | undefined
}

/**
 * Human label for a column: `meta.cardLabel`, else a string `header`, else
 * the column id. Shared by the card fields, the phone sort menu, the View
 * menu and CSV export.
 */
export function getColumnLabel<TData>(column: Column<TData, unknown>): string {
  const meta = metaOf(column)
  if (meta?.cardLabel) return meta.cardLabel
  const header = column.columnDef.header
  return typeof header === 'string' && header.trim() ? header : column.id
}

/**
 * Assigns each column its role in the phone card layout. Explicit
 * `meta.card` always wins; otherwise:
 * - `select` / `expand` / `actions` ids → card chrome
 * - first remaining data column → `title` (unless a title is explicit)
 * - a column with id `status` → `badge` (unless a badge is explicit)
 * - first right-aligned column → `value` (unless a value is explicit)
 * - everything else → `field`
 * Pure: depends only on the (visible) columns passed in, in order.
 */
export function resolveCardRoles<TData>(
  columns: Column<TData, unknown>[],
): Map<string, ResolvedCardRole> {
  const roles = new Map<string, ResolvedCardRole>()
  const explicit = (role: DataTableCardRole) =>
    columns.some((c) => metaOf(c)?.card === role)
  const hasTitle = explicit('title')
  const hasBadge = explicit('badge')
  const hasValue = explicit('value')

  let titleAssigned = hasTitle
  let badgeAssigned = hasBadge
  let valueAssigned = hasValue

  for (const column of columns) {
    const meta = metaOf(column)
    if (meta?.card) {
      roles.set(column.id, meta.card)
      continue
    }
    if ((CHROME_COLUMN_IDS as readonly string[]).includes(column.id)) {
      roles.set(column.id, column.id as ChromeColumnId)
      continue
    }
    if (!titleAssigned) {
      roles.set(column.id, 'title')
      titleAssigned = true
      continue
    }
    if (!badgeAssigned && column.id === 'status') {
      roles.set(column.id, 'badge')
      badgeAssigned = true
      continue
    }
    if (!valueAssigned && meta?.align === 'right') {
      roles.set(column.id, 'value')
      valueAssigned = true
      continue
    }
    roles.set(column.id, 'field')
  }
  return roles
}
