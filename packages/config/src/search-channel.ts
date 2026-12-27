/**
 * The search channel (DK-13, FS-17): search lives in the dock on every device
 * with one, and in the desktop bar. The chrome draws the search circle and the
 * bar's search field; the search surface (the ⌘K CommandBar) registers here
 * and opens when either is pressed. Until a surface registers, the chrome
 * draws no search control, so it never offers a button that does nothing.
 * The surface marks its root `data-search-surface`, so focus in its field
 * does not hide the dock the way other text fields do.
 *
 * State lives on `globalThis`, so the shell and every remote share one copy.
 */

/** `query`: open over the whole school with this already typed (a list's "Search the whole school for …"). */
type SearchHandler = (query?: string) => void

interface Store {
  handlers: SearchHandler[]
  listeners: Set<() => void>
}

const STORE_KEY = '__edforgeSearch'

function store(): Store {
  const holder = globalThis as typeof globalThis & { [STORE_KEY]?: Store }
  holder[STORE_KEY] ??= { handlers: [], listeners: new Set() }
  return holder[STORE_KEY]
}

function notify(): void {
  store().listeners.forEach((listener) => listener())
}

/** A search surface registers its open handler; the returned function unregisters it. The last registered wins. */
export function registerSearch(handler: SearchHandler): () => void {
  store().handlers.push(handler)
  notify()
  return () => {
    const { handlers } = store()
    const index = handlers.indexOf(handler)
    if (index === -1) return
    handlers.splice(index, 1)
    notify()
  }
}

/** Opens search; false when no surface is registered. */
export function openSearch(query?: string): boolean {
  const { handlers } = store()
  const handler = handlers[handlers.length - 1]
  if (!handler) return false
  handler(query)
  return true
}

export function isSearchAvailable(): boolean {
  return store().handlers.length > 0
}

export function subscribeSearch(listener: () => void): () => void {
  const { listeners } = store()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
