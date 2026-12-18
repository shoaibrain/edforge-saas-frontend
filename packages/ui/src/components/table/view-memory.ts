/**
 * List or Cards, remembered per list on this device (FS-14). The address
 * wins when it names a view (a shared link); otherwise the list opens the
 * way this person last left it here.
 */
import { useCallback, useSyncExternalStore } from 'react'
import type { TableView } from './Toolbar'

const PREFIX = 'ef.table.view.'
const listeners = new Set<() => void>()

function read(list: string): TableView | undefined {
  try {
    const v = window.localStorage.getItem(PREFIX + list)
    return v === 'cards' || v === 'list' ? v : undefined
  } catch {
    return undefined
  }
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

/**
 * `list`: the sheet's id without the persona (`academics.students`).
 * `fromAddress`: the view the address names, if any.
 */
export function useTableView(list: string, fromAddress?: TableView): [TableView, (view: TableView) => void] {
  const kept = useSyncExternalStore(
    subscribe,
    () => read(list),
    () => undefined,
  )
  const set = useCallback(
    (view: TableView) => {
      try {
        if (view === 'list') window.localStorage.removeItem(PREFIX + list)
        else window.localStorage.setItem(PREFIX + list, view)
      } catch {
        // Private browsing: the choice lasts this visit only, through the address.
      }
      listeners.forEach((l) => l())
    },
    [list],
  )
  return [fromAddress ?? kept ?? 'list', set]
}
