/**
 * DataTableCardList — the phone (<640px) presentation of DataTable.
 *
 * Each row renders as a stacked card built from the row's own visible cells
 * (`flexRender(columnDef.cell)`), so every column keeps its existing cell
 * renderer and each cell renders exactly once. Column roles come from
 * `resolveCardRoles` (explicit `meta.card` or defaults):
 *
 *   [select]  Title                          [actions]
 *             Subtitle
 *             value · badge · badge
 *   ─────────────────────────────────────────────────────
 *   LABEL          LABEL                (field grid)
 *   value          value
 *   [expand]  …sub-component…
 *
 * A header strip carries the "Select all rows" checkbox (the select
 * column's own header) and a Sort menu over the sortable columns — the
 * card layout has no column headers to click.
 */

import { Fragment, type KeyboardEvent, type ReactNode } from 'react'
import { flexRender, type Cell, type Row, type Table } from '@tanstack/react-table'
import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react'
import { ArrowDown, ArrowUp, ArrowUpDown, Check } from 'lucide-react'
import { cn, focusRing, focusRingInset } from '../../utils'
import { getColumnLabel, resolveCardRoles, type ResolvedCardRole } from './card-roles'
import type { DataTableLabels } from './types'

interface DataTableCardListProps<TData> {
  table: Table<TData>
  onRowClick?: (row: TData) => void
  enableExpanding: boolean
  renderSubComponent?: (props: { row: Row<TData> }) => ReactNode
  isFetching?: boolean
  labels: DataTableLabels
}

export function DataTableCardList<TData>({
  table,
  onRowClick,
  enableExpanding,
  renderSubComponent,
  isFetching,
  labels,
}: DataTableCardListProps<TData>) {
  const visibleColumns = table.getVisibleLeafColumns()
  const roles = resolveCardRoles(visibleColumns)
  const selectColumn = visibleColumns.find((c) => roles.get(c.id) === 'select')
  const selectHeader = selectColumn
    ? table.getHeaderGroups().flatMap((g) => g.headers).find((h) => h.column.id === selectColumn.id)
    : undefined
  const sortable = visibleColumns.filter((c) => c.getCanSort())

  return (
    <div data-card-layout="">
      {(selectHeader || sortable.length > 0) && (
        <div className="flex items-center justify-between gap-3 px-4 py-2 border-b border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-tertiary)/0.5)]">
          {selectHeader ? (
            <label className="flex items-center gap-2 text-xs font-medium text-[rgb(var(--text-secondary))]">
              {flexRender(selectHeader.column.columnDef.header, selectHeader.getContext())}
              <span aria-hidden="true">{labels.selectAll}</span>
            </label>
          ) : (
            <span />
          )}
          {sortable.length > 0 && <CardSortMenu table={table} columns={sortable} labels={labels} />}
        </div>
      )}

      <ul
        role="list"
        aria-label={labels.cardList}
        data-card-list=""
        className={cn('flex flex-col gap-2 p-3', isFetching && 'opacity-60 transition-opacity')}
      >
        {table.getRowModel().rows.map((row) => (
          <DataTableCard
            key={row.id}
            row={row}
            roles={roles}
            onRowClick={onRowClick}
            enableExpanding={enableExpanding}
            renderSubComponent={renderSubComponent}
          />
        ))}
      </ul>
    </div>
  )
}

// ============================================================================
// CARD
// ============================================================================

function DataTableCard<TData>({
  row,
  roles,
  onRowClick,
  enableExpanding,
  renderSubComponent,
}: {
  row: Row<TData>
  roles: Map<string, ResolvedCardRole>
  onRowClick?: (row: TData) => void
  enableExpanding: boolean
  renderSubComponent?: (props: { row: Row<TData> }) => ReactNode
}) {
  const isSelected = row.getIsSelected()
  const isExpanded = enableExpanding && row.getIsExpanded()
  const isInteractive = typeof onRowClick === 'function'

  const byRole = (role: ResolvedCardRole) =>
    row.getVisibleCells().filter((cell) => roles.get(cell.column.id) === role)
  const render = (cell: Cell<TData, unknown>) =>
    flexRender(cell.column.columnDef.cell, cell.getContext())

  const [select] = byRole('select')
  const [actions] = byRole('actions')
  const [expand] = byRole('expand')
  const titles = byRole('title')
  const subtitles = byRole('subtitle')
  const badges = byRole('badge')
  const values = byRole('value')
  const fields = row
    .getVisibleCells()
    .filter((cell) => {
      const role = roles.get(cell.column.id)
      return role === 'field' || role === 'full'
    })

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!isInteractive || event.target !== event.currentTarget) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onRowClick(row.original)
    }
  }

  return (
    <li>
      <div
        role={isInteractive ? 'button' : undefined}
        tabIndex={isInteractive ? 0 : undefined}
        onClick={isInteractive ? () => onRowClick(row.original) : undefined}
        onKeyDown={handleKeyDown}
        data-state={isSelected ? 'selected' : undefined}
        data-card=""
        className={cn(
          'flex flex-col gap-3 rounded-xl border p-3 text-sm',
          'bg-[rgb(var(--background-primary))]',
          'transition-colors duration-[var(--motion-duration-fast)] motion-reduce:transition-none',
          isSelected
            ? 'border-[var(--mint-border)] bg-[var(--mint-soft)]'
            : 'border-[rgb(var(--border-secondary)/0.8)]',
          isInteractive && ['cursor-pointer', focusRingInset],
          isInteractive && !isSelected && 'active:bg-[rgb(var(--action-primary-bg)/0.06)]',
        )}
      >
        {/* Header: select · title/subtitle (+ value · badges) · actions.
            Value and badges sit on their own line under the title so the
            title only shares the top row with the actions. */}
        <div className="flex items-start gap-3">
          {select && <div className="flex-shrink-0 pt-0.5">{render(select)}</div>}
          <div className="min-w-0 flex-1">
            {titles.map((cell) => (
              <div key={cell.id} className="min-w-0 font-semibold text-[rgb(var(--text-primary))]">
                {render(cell)}
              </div>
            ))}
            {subtitles.map((cell) => (
              <div key={cell.id} className="mt-0.5 min-w-0 text-xs text-[rgb(var(--text-secondary))]">
                {render(cell)}
              </div>
            ))}
            {(values.length > 0 || badges.length > 0) && (
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                {values.map((cell) => (
                  <div key={cell.id} className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">
                    {render(cell)}
                  </div>
                ))}
                {badges.map((cell) => (
                  <div key={cell.id}>{render(cell)}</div>
                ))}
              </div>
            )}
          </div>
          {actions && <div className="flex-shrink-0 -me-1">{render(actions)}</div>}
        </div>

        {/* Fields */}
        {fields.length > 0 && (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5">
            {fields.map((cell) => (
              <div
                key={cell.id}
                className={cn('min-w-0', roles.get(cell.column.id) === 'full' && 'col-span-2')}
              >
                <dt className="text-2xs font-medium uppercase tracking-wider text-[rgb(var(--text-tertiary))]">
                  {getColumnLabel(cell.column)}
                </dt>
                <dd className="mt-0.5 min-w-0 break-words text-[rgb(var(--text-primary))]">
                  {render(cell)}
                </dd>
              </div>
            ))}
          </dl>
        )}

        {/* Expansion */}
        {expand && (
          <div className="border-t border-[rgb(var(--border-secondary)/0.7)] pt-2">
            {render(expand)}
            {isExpanded && renderSubComponent && (
              <div className="mt-2">{renderSubComponent({ row })}</div>
            )}
          </div>
        )}
        {!expand && isExpanded && renderSubComponent && (
          <div className="border-t border-[rgb(var(--border-secondary)/0.7)] pt-2">
            {renderSubComponent({ row })}
          </div>
        )}
      </div>
    </li>
  )
}

// ============================================================================
// SORT MENU
// ============================================================================

function CardSortMenu<TData>({
  table,
  columns,
  labels,
}: {
  table: Table<TData>
  columns: ReturnType<Table<TData>['getVisibleLeafColumns']>
  labels: DataTableLabels
}) {
  const active = table.getState().sorting[0]
  const activeColumn = active ? columns.find((c) => c.id === active.id) : undefined
  const DirectionIcon = !activeColumn ? ArrowUpDown : active?.desc ? ArrowDown : ArrowUp

  return (
    <Menu as="div" className="relative">
      <MenuButton
        className={cn(
          'inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[rgb(var(--border-primary)/0.6)] bg-[rgb(var(--background-primary))] px-2.5 text-xs font-medium text-[rgb(var(--text-secondary))]',
          focusRing,
        )}
      >
        <DirectionIcon className="h-3.5 w-3.5" aria-hidden="true" />
        {labels.sortBy}
        {activeColumn && (
          <span className="max-w-32 truncate text-[rgb(var(--text-primary))]">
            · {getColumnLabel(activeColumn)}
          </span>
        )}
      </MenuButton>
      <MenuItems
        anchor="bottom end"
        className="z-50 mt-1 w-56 rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] py-1.5 shadow-xl focus:outline-none"
      >
        {columns.map((column) => (
          <Fragment key={column.id}>
            {(['asc', 'desc'] as const).map((dir) => {
              const isActive = active?.id === column.id && (dir === 'desc') === !!active?.desc
              return (
                <MenuItem key={dir}>
                  <button
                    type="button"
                    aria-label={`${getColumnLabel(column)} ${dir === 'asc' ? labels.sortAscending : labels.sortDescending}`}
                    onClick={() => table.setSorting([{ id: column.id, desc: dir === 'desc' }])}
                    className="flex w-full items-center gap-2 px-3 py-2 text-start text-sm text-[rgb(var(--text-primary))] data-[focus]:bg-[rgb(var(--background-tertiary))]"
                  >
                    {dir === 'asc' ? (
                      <ArrowUp className="h-3.5 w-3.5 text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
                    ) : (
                      <ArrowDown className="h-3.5 w-3.5 text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
                    )}
                    <span className="flex-1 truncate">{getColumnLabel(column)}</span>
                    {isActive && <Check className="h-3.5 w-3.5 text-[rgb(var(--action-primary-bg))]" aria-hidden="true" />}
                  </button>
                </MenuItem>
              )
            })}
          </Fragment>
        ))}
      </MenuItems>
    </Menu>
  )
}
