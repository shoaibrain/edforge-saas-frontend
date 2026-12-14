/**
 * What the admin did with the school's setup problems that the server cannot
 * know (#1068): the `check` problems the school leaves as is on purpose, and
 * every problem seen so far, so the list can say "3 of 15 done". Kept per
 * school in this browser until the backend stores dismissals.
 */
import { useCallback, useSyncExternalStore } from 'react'

const LEFT = (schoolId: string) => `edforge.attention.left.${schoolId}`
const SEEN = (schoolId: string) => `edforge.attention.seen.${schoolId}`
const EMPTY: ReadonlySet<string> = new Set()

const listeners = new Set<() => void>()
const cache = new Map<string, { raw: string | null; set: ReadonlySet<string> }>()

function read(key: string): ReadonlySet<string> {
  let raw: string | null = null
  try {
    raw = window.localStorage.getItem(key)
  } catch {
    return EMPTY
  }
  const hit = cache.get(key)
  if (hit && hit.raw === raw) return hit.set
  let set: ReadonlySet<string> = EMPTY
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : []
    if (Array.isArray(parsed)) set = new Set(parsed.filter((v): v is string => typeof v === 'string'))
  } catch {
    set = EMPTY
  }
  cache.set(key, { raw, set })
  return set
}

function write(key: string, values: Iterable<string>) {
  const list = [...values]
  try {
    if (list.length === 0) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, JSON.stringify(list))
  } catch {
    return
  }
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

/** The problems this school left as is, and the calls that change them. */
export function useLeftAsIs(schoolId: string) {
  const key = LEFT(schoolId)
  const left = useSyncExternalStore(subscribe, () => read(key), () => EMPTY)
  const leave = useCallback((problem: string) => write(key, new Set([...read(key), problem])), [key])
  const undo = useCallback((problem: string) => write(key, [...read(key)].filter((p) => p !== problem)), [key])
  return { left, leave, undo }
}

/** Every problem seen on this school since the list was last empty. */
export function useSeenProblems(schoolId: string): ReadonlySet<string> {
  const key = SEEN(schoolId)
  return useSyncExternalStore(subscribe, () => read(key), () => EMPTY)
}

/**
 * Adds today's problems to the ones seen. A problem that appears once every
 * earlier one is done starts a new count. A dismissal whose problem is gone is
 * dropped, so the same problem coming back later asks again.
 */
export function recordSeen(schoolId: string, current: readonly string[], open: readonly string[]) {
  const seen = read(SEEN(schoolId))
  const left = read(LEFT(schoolId))
  const now = new Set(current)
  if ([...left].some((p) => !now.has(p))) write(LEFT(schoolId), [...left].filter((p) => now.has(p)))
  const fresh = open.filter((p) => !seen.has(p))
  if (fresh.length === 0) return
  const runOver = ![...seen].some((p) => open.includes(p))
  write(SEEN(schoolId), runOver ? current : new Set([...seen, ...current]))
}
