/**
 * A ListSpec list's state is its URL (#790 S6-04): the search (`q`), one key
 * per filter group, the Quick look row (`sel`), the page, the page size and
 * the sort. The keys are the same on every width, so crossing 768 px keeps
 * the list as it was; a phone link with the older `filters=` blob still
 * parses, and the next write replaces it with the discrete keys.
 *
 * The URL never adds a read: `listQueryKey` leaves out `sel` (Quick look
 * shows a row already loaded) and, for a list paged on the device, the page
 * and its size.
 */
import { useCallback, useMemo } from 'react'
import type { FilterValue } from '../hig/ChoiceSheets'
import { decodeFilters } from '../hig/filters'
import { LIST_DEFAULT_PAGE_SIZE, LIST_PAGE_SIZES, type ListSort } from './list-spec'

/** Keys a filter group can never take. */
export const LIST_URL_KEYS = ['q', 'sel', 'page', 'size', 'sort', 'filters'] as const

export interface ListQuery {
  /** The committed search text. */
  q?: string
  filters: FilterValue
  /** The row open in Quick look. */
  sel?: string
  /** 1-based. */
  page: number
  size: number
  sort?: ListSort
}

export interface ListUrlOptions {
  /** The list's filter group ids, each its own URL key. */
  filterIds: readonly string[]
  /** Groups that take one value (a server parameter). */
  singleIds?: readonly string[]
  /** @default LIST_PAGE_SIZES */
  sizes?: readonly number[]
  /** The sort keys the list offers (FieldColumn.sortKey). */
  sortKeys?: readonly string[]
  /** The list's own order; left out of the URL. */
  defaultSort?: ListSort
}

export type ListSearch = Record<string, string | undefined>

const MAX_LENGTH = 200

function text(raw: unknown): string | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw)) return String(raw)
  if (typeof raw !== 'string') return undefined
  const v = raw.trim()
  return v.length > 0 && v.length <= MAX_LENGTH ? v : undefined
}

function positive(raw: unknown): number | undefined {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : NaN
  return Number.isInteger(n) && n >= 1 ? n : undefined
}

function values(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' || typeof raw === 'number' ? [String(raw)] : []
  const out: string[] = []
  for (const item of list) {
    if (typeof item !== 'string' && typeof item !== 'number') continue
    for (const part of String(item).split(',')) {
      if (!part) continue
      try {
        const v = decodeURIComponent(part)
        if (v && v.length <= MAX_LENGTH && !out.includes(v)) out.push(v)
      } catch {
        // A malformed escape: drop the value.
      }
    }
  }
  return out
}

/** Only what would break the comma list; the router encodes the rest. */
function escapeValue(v: string): string {
  return v.replace(/%/g, '%25').replace(/,/g, '%2C')
}

/** `sort=name` ascending, `sort=-name` descending. */
export function parseListSort(raw: unknown, sortKeys: readonly string[] = []): ListSort | undefined {
  const v = text(raw)
  if (!v) return undefined
  const dir = v.startsWith('-') ? 'desc' : 'asc'
  const key = dir === 'desc' ? v.slice(1) : v
  return sortKeys.includes(key) ? { key, dir } : undefined
}

export function listSortParam(sort: ListSort | undefined): string | undefined {
  return sort ? (sort.dir === 'desc' ? `-${sort.key}` : sort.key) : undefined
}

function sameSort(a: ListSort | undefined, b: ListSort | undefined): boolean {
  return a?.key === b?.key && a?.dir === b?.dir
}

/** The router's raw search as a list query. Anything that does not parse falls back to its default. */
export function parseListSearch(raw: Readonly<Record<string, unknown>>, opts: ListUrlOptions): ListQuery {
  const sizes = opts.sizes ?? LIST_PAGE_SIZES
  const reserved = new Set<string>(LIST_URL_KEYS)
  // The phone's older `filters=` blob first; a discrete key wins over it.
  const blob = decodeFilters(raw.filters)
  const filters: FilterValue = {}
  for (const id of opts.filterIds) {
    if (reserved.has(id)) continue
    const own = values(raw[id])
    const fromBlob = blob[id]
    const list = own.length > 0 ? own : fromBlob === undefined ? [] : Array.isArray(fromBlob) ? fromBlob : [fromBlob]
    if (list.length === 0) continue
    filters[id] = opts.singleIds?.includes(id) ? list[0]! : list
  }
  const size = positive(raw.size)
  return {
    q: text(raw.q),
    filters,
    sel: text(raw.sel),
    page: positive(raw.page) ?? 1,
    size: size !== undefined && sizes.includes(size) ? size : LIST_DEFAULT_PAGE_SIZE,
    sort: parseListSort(raw.sort, opts.sortKeys) ?? opts.defaultSort,
  }
}

/**
 * The query as discrete URL keys, defaults left out. Every filter id the list
 * offers gets a key (undefined when off), and `filters` is always undefined,
 * so a write clears both a removed filter and the phone's older blob.
 */
export function listSearch(q: ListQuery, opts: ListUrlOptions): ListSearch {
  const out: ListSearch = {
    q: q.q || undefined,
    sel: q.sel || undefined,
    page: q.page > 1 ? String(q.page) : undefined,
    size: q.size !== LIST_DEFAULT_PAGE_SIZE ? String(q.size) : undefined,
    sort: sameSort(q.sort, opts.defaultSort) ? undefined : listSortParam(q.sort),
    filters: undefined,
  }
  for (const id of opts.filterIds) {
    if ((LIST_URL_KEYS as readonly string[]).includes(id)) continue
    const v = q.filters[id]
    const list = (v === undefined ? [] : Array.isArray(v) ? v : [v]).filter(Boolean)
    out[id] = list.length > 0 ? list.map(escapeValue).join(',') : undefined
  }
  return out
}

/**
 * What the list's read depends on. `sel` never does; the page and its size
 * only when the server pages. Put this, not the raw search, in the query key.
 */
export function listQueryKey(q: ListQuery, opts: { serverPaged?: boolean } = {}): readonly unknown[] {
  const filters = Object.keys(q.filters)
    .sort()
    .map((id) => {
      const v = q.filters[id]
      return [id, (Array.isArray(v) ? [...v] : [v]).sort()] as const
    })
  const base = [q.q ?? '', filters, listSortParam(q.sort) ?? ''] as const
  return opts.serverPaged ? [...base, q.page, q.size] : base
}

export type ListPatch = Partial<Omit<ListQuery, 'filters'>> & { filters?: FilterValue }

export interface ListUrlState {
  query: ListQuery
  /** Change part of the state. A new search, filter, sort or page size goes back to page 1. */
  set: (patch: ListPatch) => void
  /** Open a row in Quick look, or close it (undefined). */
  select: (id: string | undefined) => void
  /** Clicking the open row again closes it. */
  toggle: (id: string) => void
  /** Search and filters off, back to page 1. */
  clear: () => void
}

/**
 * The URL state of one list, router-agnostic: pass the router's raw search
 * and a `navigate` that merges the keys into it (with `replace`, so typing
 * and paging do not fill the history).
 */
export function useListUrlState(raw: Readonly<Record<string, unknown>>, navigate: (next: ListSearch) => void, opts: ListUrlOptions): ListUrlState {
  const { filterIds, singleIds, sizes, sortKeys, defaultSort } = opts
  // Stable across renders while the URL and the list's options stay the same.
  const optsKey = JSON.stringify([filterIds, singleIds, sizes, sortKeys, defaultSort])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stableOpts = useMemo<ListUrlOptions>(() => ({ filterIds, singleIds, sizes, sortKeys, defaultSort }), [optsKey])
  const query = useMemo(() => parseListSearch(raw, stableOpts), [raw, stableOpts])

  const set = useCallback(
    (patch: ListPatch) => {
      const resets = (['q', 'filters', 'sort', 'size'] as const).some((k) => k in patch)
      const next: ListQuery = { ...query, ...patch, filters: patch.filters ?? query.filters }
      if (resets && !('page' in patch)) next.page = 1
      navigate(listSearch(next, stableOpts))
    },
    [query, navigate, stableOpts],
  )
  const select = useCallback((id: string | undefined) => set({ sel: id }), [set])
  const toggle = useCallback((id: string) => set({ sel: query.sel === id ? undefined : id }), [set, query.sel])
  const clear = useCallback(() => set({ q: undefined, filters: {} }), [set])
  return { query, set, select, toggle, clear }
}
