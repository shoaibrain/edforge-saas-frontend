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

type SearchHandler = () => void

/**
 * A list on screen (DK-16, one search): the dock's search narrows it first and
 * offers "Search everywhere" below. `noun` names the rows ("students"),
 * `setQuery` narrows them, `count` is how many rows show now.
 */
export interface ListSearch {
  noun: string
  /** The list field's words ("Name, ID or parent"), the dock's search circle names itself with them. */
  placeholder?: string
  setQuery: (query: string) => void
  count: () => number
}

interface Store {
  handlers: SearchHandler[]
  lists: ListSearch[]
  listeners: Set<() => void>
}

const STORE_KEY = '__edforgeSearch'

function store(): Store {
  const holder = globalThis as typeof globalThis & { [STORE_KEY]?: Store }
  holder[STORE_KEY] ??= { handlers: [], lists: [], listeners: new Set() }
  holder[STORE_KEY].lists ??= []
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
export function openSearch(): boolean {
  const { handlers } = store()
  const handler = handlers[handlers.length - 1]
  if (!handler) return false
  handler()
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

/** A list registers while it is on screen; the returned function unregisters it. The last registered is the one in sight. */
export function registerListSearch(list: ListSearch): () => void {
  store().lists.push(list)
  notify()
  return () => {
    const { lists } = store()
    const index = lists.indexOf(list)
    if (index === -1) return
    lists.splice(index, 1)
    notify()
  }
}

/** The list on screen, or null when the page has none (the dock's search then opens Search). */
export function currentListSearch(): ListSearch | null {
  const { lists } = store()
  return lists[lists.length - 1] ?? null
}
