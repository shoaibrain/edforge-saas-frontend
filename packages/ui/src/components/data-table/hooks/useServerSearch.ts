import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { readPersistedTableState, writePersistedTableState } from './useTablePersistence'

export const SERVER_SEARCH_DEBOUNCE_MS = 300
export const SERVER_SEARCH_MIN_CHARS = 2
export const SERVER_SEARCH_PARAM = 'q'

/** The term a server list is asked for: trimmed, or undefined below the minimum length. */
export function normalizeServerSearch(raw: string): string | undefined {
  const term = raw.trim()
  return term.length >= SERVER_SEARCH_MIN_CHARS ? term : undefined
}

/**
 * `partial` on the last page of an infinite list query: the server's read
 * budget ran out before it filled that page (Sprint 11 Phase 2 list contract).
 */
export function lastPagePartial(data: { pages: readonly unknown[] } | undefined): boolean {
  const last = data?.pages.at(-1) as { partial?: unknown } | undefined
  return last?.partial === true
}

function readUrlTerm(): string {
  if (typeof window === 'undefined') return ''
  return new URLSearchParams(window.location.search).get(SERVER_SEARCH_PARAM) ?? ''
}

// Native replaceState keeps the routers' history entry (its state object is
// passed through) and does not trigger a navigation.
function writeUrlTerm(term: string): void {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  if (term) url.searchParams.set(SERVER_SEARCH_PARAM, term)
  else url.searchParams.delete(SERVER_SEARCH_PARAM)
  if (url.href === window.location.href) return
  window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
}

export interface ServerSearch {
  /** The search box text, updated on every keystroke. */
  value: string
  setValue: (next: string) => void
  clear: () => void
  /** Debounced, normalized term: put it in the query key and send it as `search`. */
  search: string | undefined
  /** Spread onto DataTable: `searchValue` + `onSearchChange`. */
  tableProps: { searchValue: string; onSearchChange: (next: string) => void }
}

/**
 * Search for a server-paginated table. The text lives in the URL (`?q=`),
 * not in localStorage, and reaches the server after a 300 ms pause once it is
 * at least 2 characters long.
 */
export function useServerSearch(tableId: string): ServerSearch {
  const [value, setValueState] = useState(readUrlTerm)
  const [search, setSearch] = useState(() => normalizeServerSearch(value))
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // A search saved by the table before it moved to server search would
  // otherwise come back as a hidden client filter.
  useEffect(() => {
    const persisted = readPersistedTableState(tableId)
    if (persisted?.globalFilter === undefined) return
    const rest = { ...persisted }
    delete rest.globalFilter
    writePersistedTableState(tableId, rest)
  }, [tableId])

  const commit = useCallback((next: string) => {
    setSearch(normalizeServerSearch(next))
    writeUrlTerm(next.trim())
  }, [])

  const setValue = useCallback(
    (next: string) => {
      setValueState(next)
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => {
        timer.current = null
        commit(next)
      }, SERVER_SEARCH_DEBOUNCE_MS)
    },
    [commit],
  )

  const clear = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    setValueState('')
    commit('')
  }, [commit])

  // Back/forward restores the term of that history entry.
  useEffect(() => {
    const onPopState = () => {
      const term = readUrlTerm()
      if (timer.current) clearTimeout(timer.current)
      timer.current = null
      setValueState(term)
      setSearch(normalizeServerSearch(term))
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  const tableProps = useMemo(() => ({ searchValue: value, onSearchChange: setValue }), [value, setValue])
  return { value, setValue, clear, search, tableProps }
}
