/**
 * Phone chrome channel (#717 plan §1.3, constraint C1).
 *
 * A page tells the shell which kind of screen it is: a root (the shell header
 * shows its caption, large title and one trailing action) or a pushed screen
 * (the page draws its own bar and the shell header hides), and whether the tab
 * bar hides. `MobilePageFrame` publishes while it is mounted; the shell's
 * `AppShell` and `PhoneHeader` read the top of the stack. A stack, so a frame
 * nested in another, or the next page's frame mounting before the last one
 * unmounts, hands back the value under it when it goes.
 *
 * The shell also registers the element its root header keeps for the page's
 * trailing action, so the page can portal into it.
 *
 * State lives on `globalThis`, so the shell and every remote see one stack
 * even if a remote ever bundles its own copy of this module.
 */

export type PhoneChromeKind = 'root' | 'pushed'

export interface PhoneChrome {
  /** Absent: the shell keeps its own header for the route, as before C1. */
  chrome?: PhoneChromeKind
  title: string
  /** The root header's line above the title: "Hillside School · year 2083". */
  caption?: string
  hideTabBar: boolean
}

export interface PhoneChromeHandle {
  update: (next: PhoneChrome) => void
  release: () => void
}

interface Entry {
  value: PhoneChrome
}

interface Store {
  stack: Entry[]
  slot: HTMLElement | null
  listeners: Set<() => void>
}

const STORE_KEY = '__edforgePhoneChrome'

function store(): Store {
  const holder = globalThis as typeof globalThis & { [STORE_KEY]?: Store }
  holder[STORE_KEY] ??= { stack: [], slot: null, listeners: new Set() }
  return holder[STORE_KEY]
}

function notify(): void {
  store().listeners.forEach((listener) => listener())
}

function same(a: PhoneChrome, b: PhoneChrome): boolean {
  return a.chrome === b.chrome && a.title === b.title && a.caption === b.caption && a.hideTabBar === b.hideTabBar
}

export function publishPhoneChrome(value: PhoneChrome): PhoneChromeHandle {
  const entry: Entry = { value }
  store().stack.push(entry)
  notify()
  return {
    update: (next) => {
      if (same(entry.value, next)) return
      entry.value = next
      notify()
    },
    release: () => {
      const { stack } = store()
      const index = stack.indexOf(entry)
      if (index === -1) return
      stack.splice(index, 1)
      notify()
    },
  }
}

/** The chrome the page on screen declared, or null when it declared none. */
export function getPhoneChrome(): PhoneChrome | null {
  const { stack } = store()
  return stack.length > 0 ? stack[stack.length - 1].value : null
}

export function subscribePhoneChrome(listener: () => void): () => void {
  const { listeners } = store()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The shell's root header registers its trailing slot here (null when it goes). */
export function setPhoneChromeSlot(slot: HTMLElement | null): void {
  if (store().slot === slot) return
  store().slot = slot
  notify()
}

export function getPhoneChromeSlot(): HTMLElement | null {
  return store().slot
}
