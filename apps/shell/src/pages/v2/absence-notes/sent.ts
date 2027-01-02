/**
 * What this browser already put on the text queue today. The server keeps no
 * guard by day and its queue read doesn't say what is still on the way, so a
 * second tap after coming back would put the same families on twice.
 */
import { absenceQueuedKey } from '@edforge/config/user-storage'

/** The queue takes about this long to show what was put on it. */
const ON_THE_WAY_MS = 3 * 60_000

export interface Queued {
  /** Children whose families the server has taken. */
  ids: string[]
  /** When it last took some, and how many of those get a text. */
  at?: number
  reachable?: number
  /** A send that hasn't been answered: tried again under the same id, it adds nobody twice. */
  attempt?: { key: string; id: string }
}

export function readQueued(schoolId: string, date: string): Queued {
  try {
    const value = JSON.parse(localStorage.getItem(absenceQueuedKey(schoolId, date)) ?? 'null') as Queued | null
    return value && Array.isArray(value.ids) ? value : { ids: [] }
  } catch {
    return { ids: [] }
  }
}

export function writeQueued(schoolId: string, date: string, value: Queued): void {
  try {
    localStorage.setItem(absenceQueuedKey(schoolId, date), JSON.stringify(value))
  } catch {
    // Storage is blocked or full: the page still remembers for as long as it is open.
  }
}

/** Families put on the queue so recently that it may not show them yet. */
export const onTheWay = (queued: Queued, now: number): number => (queued.at && now - queued.at < ON_THE_WAY_MS ? (queued.reachable ?? 0) : 0)
