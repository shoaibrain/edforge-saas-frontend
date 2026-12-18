/**
 * One address-backed state for every table (FE #1290): the search (`q`), the
 * chosen preset, each dropdown filter, the sort and the page size, through
 * the existing `useListUrlState`. A filtered list can be shared, bookmarked
 * and restored on back; the keys come from the sheet, so each module gets
 * this by writing its sheet.
 */
import { useCallback, useMemo } from 'react'
import { useListUrlState, type ListSearch, type ListUrlOptions, type ListUrlState } from '../data-table/list-url'
import type { ListSort } from '../data-table/list-spec'
import { sheetFilterKeys, sheetSortKeys, type TableSheet } from './sheet'

export interface TableUrlState extends ListUrlState {
  /** The chosen preset's value; undefined is "All". */
  preset: string | undefined
  setPreset: (value: string | undefined) => void
  filter: (key: string) => string | undefined
  setFilter: (key: string, value: string | undefined) => void
  /** A column head's click: ascending, then descending, then the list's own order. */
  cycleSort: (key: string) => void
  /** A search, a preset or a filter narrows the list. */
  narrowed: boolean
}

export function tableUrlOptions<Row>(sheet: Pick<TableSheet<Row>, 'presets' | 'filters' | 'lead' | 'columns'>, opts: { defaultSort?: ListSort; sizes?: readonly number[] } = {}): ListUrlOptions {
  const keys = sheetFilterKeys(sheet)
  return { filterIds: keys, singleIds: keys, sortKeys: sheetSortKeys(sheet), defaultSort: opts.defaultSort, sizes: opts.sizes }
}

function one(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v
}

export function useTableUrlState<Row>(
  raw: Readonly<Record<string, unknown>>,
  navigate: (next: ListSearch) => void,
  sheet: Pick<TableSheet<Row>, 'presets' | 'filters' | 'lead' | 'columns'>,
  opts: { defaultSort?: ListSort; sizes?: readonly number[] } = {},
): TableUrlState {
  const options = tableUrlOptions(sheet, opts)
  const list = useListUrlState(raw, navigate, options)
  const { query, set } = list
  const presetKey = sheet.presets?.key

  const filter = useCallback((key: string) => one(query.filters[key]), [query.filters])
  const setFilter = useCallback(
    (key: string, value: string | undefined) => {
      const filters = { ...query.filters }
      if (value) filters[key] = value
      else delete filters[key]
      set({ filters })
    },
    [query.filters, set],
  )
  const setPreset = useCallback(
    (value: string | undefined) => {
      if (presetKey) setFilter(presetKey, value)
    },
    [presetKey, setFilter],
  )
  const cycleSort = useCallback(
    (key: string) => {
      const cur = query.sort?.key === key ? query.sort.dir : undefined
      set({ sort: cur === undefined ? { key, dir: 'asc' } : cur === 'asc' ? { key, dir: 'desc' } : opts.defaultSort })
    },
    [query.sort, set, opts.defaultSort],
  )

  return useMemo(
    () => ({
      ...list,
      preset: presetKey ? filter(presetKey) : undefined,
      setPreset,
      filter,
      setFilter,
      cycleSort,
      narrowed: !!query.q || Object.keys(query.filters).length > 0,
    }),
    [list, presetKey, filter, setPreset, setFilter, cycleSort, query.q, query.filters],
  )
}
