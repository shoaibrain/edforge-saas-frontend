/**
 * Row selection for a list (#790 S6-08, P-2 "Rows selected").
 *
 * - A row's checkbox selects it without opening Quick look.
 * - The header checkbox selects the rows shown on this page only.
 * - Once the page is selected and there are more rows, the bar offers
 *   "Select all N": with `allIds` (the list holds every row) that selects
 *   those ids; without them (the server pages the list) it selects the whole
 *   scope, minus any row unticked afterwards, and the bulk action gets
 *   `{ all: true, except }` to send to the server.
 * - The phone selects only in selection mode (`phone`); otherwise nothing
 *   selects and the count stays 0.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useIsPhone } from '../../hooks/useBreakpoint'

/** What a bulk action applies to. */
export type ListSelectionScope =
  | { all: false; ids: string[] }
  | { all: true; except: string[] }

export interface UseListSelectionOptions {
  /** Ids of the rows on the page shown now, in order. */
  pageIds: string[]
  /** Rows in the whole scope (the server's total). Enables "Select all N". */
  total?: number
  /** Every row's id, when the list holds them all (paged on the device). */
  allIds?: string[]
  /** Off turns selection off; the phone is off unless `phone` is set. Default on. */
  enabled?: boolean
  /** A phone list in selection mode (Select, or a long press): the phone selects too (DT-4). */
  phone?: boolean
  /** Clears the selection when it changes (search, filters, sort). */
  resetKey?: unknown
}

export type PageSelectionState = 'none' | 'some' | 'all'

export interface ListSelection {
  enabled: boolean
  /** Rows selected across every page. */
  count: number
  /** The whole scope is selected ("Select all N" without `allIds`). */
  all: boolean
  /** How much of the page shown is selected; drives the header checkbox. */
  page: PageSelectionState
  /** The bar should offer "Select all N". */
  offerAll: boolean
  scope: ListSelectionScope
  isSelected: (id: string) => boolean
  toggle: (id: string, on?: boolean) => void
  /** The header checkbox: the rows on this page only. */
  togglePage: (on?: boolean) => void
  selectAll: () => void
  clear: () => void
}

interface State {
  /** In `all` mode, the ids unticked since; otherwise the ids ticked. */
  all: boolean
  ids: ReadonlySet<string>
}

const EMPTY: State = { all: false, ids: new Set() }

function setMany(state: State, changes: Array<[string, boolean]>): State {
  const ids = new Set(state.ids)
  for (const [id, on] of changes) {
    // In `all` mode the set holds the exceptions, so ticking removes one.
    if (on !== state.all) ids.add(id)
    else ids.delete(id)
  }
  return { all: state.all, ids }
}

export function useListSelection({
  pageIds,
  total,
  allIds,
  enabled: enabledOpt = true,
  phone = false,
  resetKey,
}: UseListSelectionOptions): ListSelection {
  const isPhone = useIsPhone()
  const enabled = enabledOpt && (!isPhone || phone)
  const [state, setState] = useState<State>(EMPTY)

  const clear = useCallback(() => setState(EMPTY), [])

  // Off (or a phone) holds no selection, and a new search starts afresh.
  const lastKey = useRef(resetKey)
  useEffect(() => {
    if (lastKey.current === resetKey && enabled) return
    lastKey.current = resetKey
    setState(EMPTY)
  }, [resetKey, enabled])

  const current = enabled ? state : EMPTY
  const isSelected = useCallback(
    (id: string) => (current.all ? !current.ids.has(id) : current.ids.has(id)),
    [current],
  )

  const count = current.all ? Math.max(0, (total ?? 0) - current.ids.size) : current.ids.size
  const all = current.all && count > 0
  const ticked = pageIds.filter(isSelected).length
  const page: PageSelectionState =
    ticked === 0 ? 'none' : ticked === pageIds.length ? 'all' : 'some'
  const scopeTotal = allIds?.length ?? total
  const offerAll = enabled && page === 'all' && scopeTotal != null && count < scopeTotal

  const toggle = useCallback(
    (id: string, on?: boolean) => {
      if (!enabled) return
      setState((s) => {
        const was = s.all ? !s.ids.has(id) : s.ids.has(id)
        return setMany(s, [[id, on ?? !was]])
      })
    },
    [enabled],
  )

  const togglePage = useCallback(
    (on?: boolean) => {
      if (!enabled) return
      const next = on ?? page !== 'all'
      setState((s) => setMany(s, pageIds.map((id) => [id, next])))
    },
    [enabled, page, pageIds],
  )

  const selectAll = useCallback(() => {
    if (!enabled) return
    if (allIds) setState({ all: false, ids: new Set(allIds) })
    else if (total != null) setState({ all: true, ids: new Set() })
  }, [enabled, allIds, total])

  const scope = useMemo<ListSelectionScope>(
    () =>
      all
        ? { all: true, except: [...current.ids] }
        : { all: false, ids: current.all ? [] : [...current.ids] },
    [all, current],
  )

  return {
    enabled,
    count,
    all,
    page,
    offerAll,
    scope,
    isSelected,
    toggle,
    togglePage,
    selectAll,
    clear,
  }
}
