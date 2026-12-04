/**
 * The account sheet channel (#760, phone spec §6.6, spike CA-6).
 *
 * The shell owns the phone account sheet, which holds every setup page,
 * grouped by module. Anything may ask for it through here: the dock's account
 * circle, a module's "… set up in Settings" row, or a setup page's
 * "‹ Account".
 *
 * A setup row in the sheet records a trip before it navigates: the page the
 * sheet was opened over (the opener), its history entry, and the setup page.
 * On that page the back reads "‹ Account", and it goes back to the opener's
 * own history entry and shows the sheet there again. A page below it keeps
 * its own back (Settings › Your profile goes back to Settings), and the trip
 * holds while the person stays there. Leaving any other way ends the trip, so
 * the same page reached from anywhere else keeps its usual back. Nothing here
 * guesses: the trip is written at the tap and read by path and history index.
 *
 * State lives on `globalThis`, so the shell and every remote share one copy;
 * the trip is also kept in sessionStorage, so reloading the setup page keeps
 * its way back.
 */

export interface AccountTrip {
  /** The opener: the path, search and hash the sheet was opened over. */
  from: string
  /** The history index (`__TSR_index`) of the setup page's own entry. */
  toIndex: number
  /** The setup page's path, as the row's `href`. */
  to: string
}

interface Store {
  /** The sheet was asked for and has not opened yet. */
  requested: boolean
  trip: AccountTrip | null | undefined
  listeners: Set<() => void>
}

const STORE_KEY = '__edforgeAccountSheet'
const SESSION_KEY = 'edforge.accountTrip'
const INDEX_KEY = '__TSR_index'

function store(): Store {
  const holder = globalThis as typeof globalThis & { [STORE_KEY]?: Store }
  holder[STORE_KEY] ??= { requested: false, trip: undefined, listeners: new Set() }
  return holder[STORE_KEY]
}

function notify(): void {
  store().listeners.forEach((listener) => listener())
}

export function subscribeAccountSheet(listener: () => void): () => void {
  const { listeners } = store()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Ask the shell to show the account sheet over the page on screen. */
export function openAccountSheet(): void {
  if (store().requested) return
  store().requested = true
  notify()
}

/** True while a request for the sheet waits for the sheet to show it. */
export function isAccountSheetRequested(): boolean {
  return store().requested
}

/** The sheet took the request (it is open now, or it closed). */
export function clearAccountSheetRequest(): void {
  if (!store().requested) return
  store().requested = false
  notify()
}

// ---------------------------------------------------------------------------
// The trip from the sheet to a setup page
// ---------------------------------------------------------------------------

function isTrip(value: unknown): value is AccountTrip {
  const trip = value as AccountTrip | null
  return !!trip && typeof trip.from === 'string' && typeof trip.to === 'string' && typeof trip.toIndex === 'number'
}

function readTrip(): AccountTrip | null {
  const s = store()
  if (s.trip !== undefined) return s.trip
  let saved: AccountTrip | null = null
  try {
    const raw = globalThis.sessionStorage?.getItem(SESSION_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    saved = isTrip(parsed) ? parsed : null
  } catch {
    saved = null
  }
  s.trip = saved
  return saved
}

function writeTrip(trip: AccountTrip | null): void {
  store().trip = trip
  try {
    if (trip) globalThis.sessionStorage?.setItem(SESSION_KEY, JSON.stringify(trip))
    else globalThis.sessionStorage?.removeItem(SESSION_KEY)
  } catch {
    // Private mode or no storage: the trip lives as long as the page does.
  }
  notify()
}

/** The `__TSR_index` of the history entry on screen, or null when the router wrote none. */
export function currentHistoryIndex(): number | null {
  const state = (globalThis.history?.state ?? null) as Record<string, unknown> | null
  const index = state?.[INDEX_KEY]
  return typeof index === 'number' ? index : null
}

const pathOf = (pathname: string) => pathname.replace(/\/+$/, '') || '/'

/** True when `pathname` is `base` or a page below it. */
function within(base: string, pathname: string): boolean {
  const path = pathOf(pathname)
  const root = pathOf(base)
  return path === root || path.startsWith(`${root}/`)
}

/**
 * Called by a sheet row right before it navigates from the opener `from` to
 * `to`. The setup page's entry gets the index on screen now when the
 * navigation replaces the sheet's entry (the sheet's rows do), one more when
 * it pushes. Without a router index there is no trip.
 */
export function startAccountTrip({ from, to, replace }: { from: string; to: string; replace: boolean }): void {
  const index = currentHistoryIndex()
  writeTrip(index === null ? null : { from, to, toIndex: replace ? index : index + 1 })
}

/**
 * The trip of the setup page at `pathname`, or null when it was not opened
 * from the sheet. A page below the setup page gets null: its back is its parent.
 */
export function accountTripFor(pathname: string): AccountTrip | null {
  const trip = readTrip()
  if (!trip || pathOf(trip.to) !== pathOf(pathname)) return null
  const index = currentHistoryIndex()
  return index !== null && index >= trip.toIndex ? trip : null
}

/** The shell calls this on every navigation: leaving the setup page ends its trip. */
export function keepAccountTripOn(pathname: string): void {
  const trip = readTrip()
  if (trip && !within(trip.to, pathname)) writeTrip(null)
}

/**
 * "‹ Account": back through history to the opener's own entry (so Back from
 * there behaves as before the sheet opened), then the sheet shows again and
 * the trip ends. Returns false, doing nothing, when the page at `pathname` is
 * not on a trip.
 */
export function returnToAccount(pathname: string): boolean {
  const trip = accountTripFor(pathname)
  const index = currentHistoryIndex()
  if (!trip || index === null) return false
  const delta = -(index - trip.toIndex + 1)
  const arrive = () => {
    globalThis.removeEventListener('popstate', arrive)
    writeTrip(null)
    openAccountSheet()
  }
  globalThis.addEventListener('popstate', arrive)
  globalThis.history.go(delta)
  return true
}
