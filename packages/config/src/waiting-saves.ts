/**
 * Waiting saves (FR-2, FR-3): one count of the work this person saved on the
 * device that the server has not confirmed yet, with each save's status.
 *
 * Any module reports into it by registering a source that reads its own saves
 * (the shared save queue in @edforge/api-client, the Academics roll call) and
 * calling `notifyWaitingSaves()` after it changes them. The account menu reads
 * `useWaitingSaveCount()`, a row reads `useWaitingSave(id)`, and "Send now"
 * calls `sendWaitingSavesNow()`.
 *
 * Roll calls are read straight from their stored keys here, so the count is
 * right on any page, before the Academics module has loaded.
 *
 * State lives on `globalThis`, so the shell and every module share one copy.
 */
import { useSyncExternalStore } from 'react'
import {
  ATTENDANCE_DRAFT_PREFIX,
  isOwnDraft,
  onUserScopePurge,
  sendUnsentDrafts,
  storageOwner,
  unsentRollCallKeys,
} from './user-storage'

/** `waiting` to send, `sending` now, `parked` until the person decides, `sent` for a moment after. */
export type WaitingSaveStatus = 'waiting' | 'sending' | 'parked' | 'sent'

/** Why a save is parked: the server's answer, which another try won't change. */
export interface WaitingSaveReason {
  /** HTTP status of a refused request; absent when the refusal came per row. */
  status?: number
  /** The server's stable code (`IDEMPOTENCY_CONFLICT`, `SECTION_CLOSED`, …). */
  code?: string
  message?: string
  /** The rows the server refused in a bulk save, each with its own code (and the version saved now, on a version conflict). */
  rows?: Array<{ id: string; code?: string; currentVersion?: number }>
}

export interface WaitingSave {
  /** Stable for the life of the save, so a screen can find its row's save again after a reload. */
  id: string
  /** Who reported it. */
  source: string
  /** What it saves, by the Ed-Fi entity: `StudentSectionAttendanceEvent`, … */
  kind: string
  status: WaitingSaveStatus
  /** Rows it carries (the students in a roll call), when it has rows. */
  rows?: number
  /** What the save is about, so a screen can match it: `{ sectionId, date }`. */
  subject?: Readonly<Record<string, string>>
  /** What the person calls the thing saved: the classroom's name for attendance ("Grade 6 A"). */
  label?: string
  /** When the person saved it on this device (ms). */
  savedAt?: number
  /** When the server confirmed it (ms), while `sent`. */
  sentAt?: number
  reason?: WaitingSaveReason
}

export interface WaitingSaveCounts {
  /** Not on the server yet and sending by itself. */
  waiting: number
  /** Not on the server and needs the person: Retry or Discard. */
  parked: number
  /** Everything not on the server: waiting + parked. */
  total: number
}

type Source = () => readonly WaitingSave[]

interface Store {
  sources: Map<string, Source>
  listeners: Set<() => void>
  snapshot: readonly WaitingSave[]
  counts: WaitingSaveCounts
  stale: boolean
  wired: boolean
}

const STORE_KEY = '__edforgeWaitingSaves'
const EMPTY_COUNTS: WaitingSaveCounts = { waiting: 0, parked: 0, total: 0 }

function store(): Store {
  const g = globalThis as typeof globalThis & { [STORE_KEY]?: Store }
  let s = g[STORE_KEY]
  if (!s) {
    s = { sources: new Map(), listeners: new Set(), snapshot: [], counts: EMPTY_COUNTS, stale: true, wired: false }
    g[STORE_KEY] = s
  }
  if (!s.wired) {
    s.wired = true
    s.sources.set(ROLL_CALL_SOURCE, readStoredRollCalls)
    onUserScopePurge(notifyWaitingSaves)
    if (typeof window !== 'undefined') window.addEventListener('storage', notifyWaitingSaves)
  }
  return s
}

/** Register a module's reader of its own saves. Returns the unregister. */
export function registerWaitingSource(source: string, read: Source): () => void {
  const s = store()
  s.sources.set(source, read)
  notifyWaitingSaves()
  return () => {
    if (s.sources.get(source) === read) {
      s.sources.delete(source)
      notifyWaitingSaves()
    }
  }
}

/** A source's saves changed: read them again and tell every subscriber. */
export function notifyWaitingSaves(): void {
  const s = store()
  s.stale = true
  for (const listener of [...s.listeners]) listener()
}

function refresh(s: Store): void {
  if (!s.stale) return
  s.stale = false
  const all: WaitingSave[] = []
  for (const read of s.sources.values()) {
    try {
      all.push(...read())
    } catch {
      // a source that cannot read its storage reports nothing this time
    }
  }
  const counts = { waiting: 0, parked: 0, total: 0 }
  for (const save of all) {
    if (save.status === 'parked') counts.parked++
    else if (save.status !== 'sent') counts.waiting++
  }
  counts.total = counts.waiting + counts.parked
  const prev = s.counts
  s.counts = prev.waiting === counts.waiting && prev.parked === counts.parked ? prev : counts
  s.snapshot = all
}

export function getWaitingSaves(): readonly WaitingSave[] {
  const s = store()
  refresh(s)
  return s.snapshot
}

export function getWaitingSaveCounts(): WaitingSaveCounts {
  const s = store()
  refresh(s)
  return s.counts
}

export function subscribeWaitingSaves(listener: () => void): () => void {
  const s = store()
  s.listeners.add(listener)
  return () => {
    s.listeners.delete(listener)
  }
}

/** Every save not yet confirmed, and those just sent. */
export function useWaitingSaves(): readonly WaitingSave[] {
  return useSyncExternalStore(subscribeWaitingSaves, getWaitingSaves, () => [])
}

/** Waiting and parked counts, for "3 saves waiting to send". */
export function useWaitingSaveCounts(): WaitingSaveCounts {
  return useSyncExternalStore(subscribeWaitingSaves, getWaitingSaveCounts, () => EMPTY_COUNTS)
}

/** The number the account menu shows (FR-3): saves not on the server, waiting or parked. */
export function useWaitingSaveCount(): number {
  return useWaitingSaveCounts().total
}

/** One save by its id, for the row it was made on. */
export function useWaitingSave(id: string | null | undefined): WaitingSave | undefined {
  const all = useWaitingSaves()
  return id ? all.find((save) => save.id === id) : undefined
}

/** "Send now": every registered sender tries its waiting saves at once. Resolves with what is still not sent. */
export function sendWaitingSavesNow(timeoutMs?: number): Promise<number> {
  return sendUnsentDrafts(timeoutMs).finally(notifyWaitingSaves)
}

// ---------------------------------------------------------------------------
// Roll calls kept by the Academics roll call (`attendance:<school>:<section>:<date>`).
// ---------------------------------------------------------------------------

export const ROLL_CALL_SOURCE = 'section-attendance'

interface StoredRollCall {
  entries?: Array<{ status?: unknown }>
  dirty?: boolean
  mutationId?: string
  lastSavedAt?: number | null
  parked?: WaitingSaveReason | null
  label?: string
  owner?: unknown
}

function readStoredRollCalls(): WaitingSave[] {
  if (typeof localStorage === 'undefined') return []
  const who = storageOwner()
  const out: WaitingSave[] = []
  for (const key of unsentRollCallKeys(who)) {
    let state: StoredRollCall | null = null
    try {
      state = JSON.parse(localStorage.getItem(key) ?? 'null') as StoredRollCall | null
    } catch {
      continue
    }
    if (!state || !isOwnDraft(state, who)) continue
    const [schoolId = '', sectionId = '', date = ''] = key.slice(ATTENDANCE_DRAFT_PREFIX.length).split(':')
    out.push({
      id: key,
      source: ROLL_CALL_SOURCE,
      kind: 'StudentSectionAttendanceEvent',
      status: state.parked ? 'parked' : 'waiting',
      rows: (state.entries ?? []).filter((e) => e?.status != null).length,
      subject: { schoolId, sectionId, date },
      ...(typeof state.label === 'string' && state.label && { label: state.label }),
      savedAt: state.lastSavedAt ?? undefined,
      reason: state.parked ?? undefined,
    })
  }
  return out
}
