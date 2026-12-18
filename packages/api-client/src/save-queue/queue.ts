/**
 * The shared save queue (FR-2, edforge#1659, #1669): a save made on a slow or
 * dropped network is kept on this device and sent by itself.
 *
 * - One `mutationId` per deliberate save, kept on every retry of it (timer,
 *   reconnect, reload, sign-out), so the server replays it (`replayed: true`)
 *   instead of saving twice. Only the person's own Retry of a parked save is a
 *   new save with a new id.
 * - A dropped connection, a 5xx, a 408 or a 429 is tried again with a capped
 *   backoff, and at once when the browser comes back online. Any other 4xx
 *   (including `IDEMPOTENCY_CONFLICT`) is parked: never retried on its own,
 *   shown with Retry or Discard, never dropped without the person.
 * - A handler may reconcile a bulk answer row by row: the rows that committed
 *   are done, the rows the server refused are parked, and while rows that
 *   failed in passing are open the whole first body goes again, unchanged,
 *   under the same id. The server keys a replay per row and refuses a changed
 *   row under a used id (`IDEMPOTENCY_CONFLICT`), so a retry is always the
 *   same request; only the rows still open are read from its answer.
 * - Send again on a parked save first lets the handler bring it up to date
 *   (`refresh`: a version conflict re-reads the current version).
 * - Saves live in localStorage under the signed-in person's own key
 *   (`saveQueueKey`), and go with every purge of user-scoped storage: sign-out,
 *   a revoked session, another person signing in on this device.
 *
 * Each save reports into the waiting-saves store (`@edforge/config/waiting-saves`).
 */
import { isTransientError, readApiError } from '../errors'
import {
  draftOwner,
  isOwnDraft,
  onUserScopePurge,
  registerDraftSender,
  saveQueueKey,
  storageOwner,
  type StorageOwner,
} from '@edforge/config/user-storage'
import {
  notifyWaitingSaves,
  registerWaitingSource,
  type WaitingSave,
  type WaitingSaveReason,
} from '@edforge/config/waiting-saves'

/** What a handler makes of the server's answer to one send. */
export interface Reconciled<P> {
  /** Not saved for a passing reason: sent again, under the same mutationId. */
  retry?: P | null
  /** Refused for good: parked for the person, with the server's reason. */
  parked?: { payload: P; reason: WaitingSaveReason } | null
}

export interface SaveHandler<P = unknown, R = unknown> {
  /** Sends one save. Must pass `mutationId` to the server unchanged. */
  send(payload: P, mutationId: string): Promise<R>
  /** Splits a bulk answer by the rows still open (`payload`). Without it, an answer is a whole success. */
  reconcile?(payload: P, result: R): Reconciled<P>
  /** Before the person's Send again of a parked save: the payload brought up to date for its new mutationId. */
  refresh?(payload: P, reason: WaitingSaveReason | undefined): P | Promise<P>
  /** How many rows a payload carries, for the count on its row. */
  rows?(payload: P): number
}

export interface QueuedSave<P = unknown> {
  /** Stable for the save's whole life, also across a Retry. */
  id: string
  /** The idempotency key the server sees: the same on every retry of one save. */
  mutationId: string
  kind: string
  /** What is not known to be on the server yet. */
  payload: P
  /** The body this mutationId first went out with, once some of its rows are done: every retry sends it unchanged. */
  sent?: P
  subject?: Record<string, string>
  /** What the person calls the thing saved (the classroom's name), for the sign-out question. */
  label?: string
  status: 'waiting' | 'parked'
  attempts: number
  nextAttemptAt: number
  savedAt: number
  reason?: WaitingSaveReason
}

interface StoredQueue {
  v: 1
  owner: StorageOwner | null
  items: QueuedSave[]
}

interface SentSave {
  save: QueuedSave
  sentAt: number
}

export const SAVE_QUEUE_SOURCE = 'save-queue'
/** How long "Sent 10:52 AM" stays on the row before it fades. */
export const SENT_VISIBLE_MS = 4000
const BACKOFF_BASE_MS = 2000
const BACKOFF_MAX_MS = 5 * 60 * 1000

/** 2 s, 4 s, 8 s … capped at 5 min, with ±20% jitter so many phones don't retry in step. */
export function backoffDelay(attempts: number, random: () => number = Math.random): number {
  const base = Math.min(BACKOFF_BASE_MS * 2 ** Math.max(0, attempts - 1), BACKOFF_MAX_MS)
  return Math.round(base * (0.8 + 0.4 * random()))
}

/** A new id for one deliberate save. */
export function newMutationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })
}

function reasonOf(err: unknown): WaitingSaveReason {
  const info = readApiError(err)
  return { status: info.status, code: info.code, message: info.message }
}

interface State {
  handlers: Map<string, SaveHandler<never, never>>
  items: QueuedSave[]
  sent: SentSave[]
  sending: string | null
  key: string | null
  flushing: Promise<void> | null
  timer: ReturnType<typeof setTimeout> | null
  wired: boolean
}

const STATE_KEY = '__edforgeSaveQueue'

function state(): State {
  const g = globalThis as typeof globalThis & { [STATE_KEY]?: State }
  let s = g[STATE_KEY]
  if (!s) {
    s = { handlers: new Map(), items: [], sent: [], sending: null, key: null, flushing: null, timer: null, wired: false }
    g[STATE_KEY] = s
  }
  if (!s.wired) {
    s.wired = true
    registerWaitingSource(SAVE_QUEUE_SOURCE, readWaitingSaves)
    // Sign-out and "Send now" try every waiting save at once, backoff or not.
    registerDraftSender(() => flushSaves({ now: true }))
    onUserScopePurge(dropAll)
    if (typeof window !== 'undefined') {
      window.addEventListener('online', onOnline)
      window.addEventListener('storage', onStorage)
    }
  }
  return s
}

function isOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false
}

function currentKey(): string | null {
  const who = storageOwner()
  return who ? saveQueueKey(who) : null
}

function load(key: string | null): QueuedSave[] {
  if (!key || typeof localStorage === 'undefined') return []
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? 'null') as StoredQueue | null
    if (!stored || !isOwnDraft(stored) || !Array.isArray(stored.items)) return []
    return stored.items
  } catch {
    return []
  }
}

/** The person signed in now is the one whose saves are in memory; reload when that changed. */
function sync(s: State): void {
  const key = currentKey()
  if (key === s.key) return
  s.key = key
  // A fresh page (or the person signing back in) tries what waits at once, as a reconnect does.
  const now = Date.now()
  s.items = load(key).map((save) => (save.status === 'waiting' ? { ...save, nextAttemptAt: Math.min(save.nextAttemptAt, now) } : save))
  s.sent = []
}

function persist(s: State): void {
  if (!s.key || typeof localStorage === 'undefined') return
  try {
    if (s.items.length === 0) localStorage.removeItem(s.key)
    else localStorage.setItem(s.key, JSON.stringify({ v: 1, owner: draftOwner(), items: s.items } satisfies StoredQueue))
  } catch (error) {
    // Quota or blocked storage: the saves stay in memory and keep sending; only a reload would lose them.
    console.warn('[save-queue] could not keep the queue on this device', error)
  }
}

function changed(s: State): void {
  persist(s)
  notifyWaitingSaves()
  schedule(s)
}

function readWaitingSaves(): WaitingSave[] {
  const s = state()
  sync(s)
  const rowsOf = (save: QueuedSave) => s.handlers.get(save.kind)?.rows?.(save.payload as never)
  const waiting: WaitingSave[] = s.items.map((save) => ({
    id: save.id,
    source: SAVE_QUEUE_SOURCE,
    kind: save.kind,
    status: save.status === 'parked' ? 'parked' : s.sending === save.id ? 'sending' : 'waiting',
    rows: rowsOf(save),
    subject: save.subject,
    label: save.label,
    savedAt: save.savedAt,
    reason: save.reason,
  }))
  const sent: WaitingSave[] = s.sent.map(({ save, sentAt }) => ({
    id: save.id,
    source: SAVE_QUEUE_SOURCE,
    kind: save.kind,
    status: 'sent',
    rows: rowsOf(save),
    subject: save.subject,
    label: save.label,
    savedAt: save.savedAt,
    sentAt,
  }))
  return [...waiting, ...sent]
}

/** A module says how to send its kind of save. Saves of a kind with no handler yet wait, counted. */
export function registerSaveHandler<P, R>(kind: string, handler: SaveHandler<P, R>): () => void {
  const s = state()
  s.handlers.set(kind, handler as unknown as SaveHandler<never, never>)
  sync(s)
  schedule(s)
  void flushSaves()
  return () => {
    if (s.handlers.get(kind) === (handler as unknown)) s.handlers.delete(kind)
  }
}

export interface EnqueueOptions<P> {
  kind: string
  payload: P
  /** What the save is about, so the screen can find it again: `{ sectionId, date }`. */
  subject?: Record<string, string>
  /** What the person calls it: the classroom's name for attendance. */
  label?: string
}

/** Keep a deliberate save on this device and start sending it. Returns its id. */
export function enqueueSave<P>({ kind, payload, subject, label }: EnqueueOptions<P>): string {
  const s = state()
  sync(s)
  const now = Date.now()
  const save: QueuedSave<P> = {
    id: newMutationId(),
    mutationId: newMutationId(),
    kind,
    payload,
    subject,
    ...(label && { label }),
    status: 'waiting',
    attempts: 0,
    nextAttemptAt: now,
    savedAt: now,
  }
  s.items.push(save)
  changed(s)
  void flushSaves()
  return save.id
}

/**
 * The person's Send again of a parked save: a new deliberate save, so a new
 * mutationId, with its payload brought up to date by the handler first (a
 * version conflict takes the version saved now). A refresh that fails keeps
 * the payload as it was.
 */
export async function retrySave(id: string): Promise<void> {
  const s = state()
  sync(s)
  const key = s.key
  const save = s.items.find((item) => item.id === id)
  if (!save || save.status !== 'parked') return
  const handler = s.handlers.get(save.kind) as SaveHandler<unknown, unknown> | undefined
  let payload = save.payload
  if (handler?.refresh) {
    try {
      payload = await handler.refresh(save.payload, save.reason)
    } catch (error) {
      console.warn('[save-queue] could not bring the save up to date before sending it again', error)
    }
  }
  if (s.key !== key || !s.items.includes(save) || save.status !== 'parked') return
  save.payload = payload
  delete save.sent
  save.status = 'waiting'
  save.mutationId = newMutationId()
  save.attempts = 0
  save.nextAttemptAt = Date.now()
  delete save.reason
  changed(s)
  void flushSaves()
}

/** The person's Discard: the only way a save leaves without the server confirming it. */
export function discardSave(id: string): void {
  const s = state()
  sync(s)
  const before = s.items.length
  s.items = s.items.filter((item) => item.id !== id)
  if (s.items.length !== before) changed(s)
}

/** Every save of this person not confirmed yet (for tests and the dev page). */
export function queuedSaves(): readonly QueuedSave[] {
  const s = state()
  sync(s)
  return s.items
}

function due(s: State, now: number): QueuedSave | undefined {
  return s.items.find((save) => save.status === 'waiting' && save.nextAttemptAt <= now && s.handlers.has(save.kind))
}

async function sendOne(s: State, save: QueuedSave): Promise<void> {
  const handler = s.handlers.get(save.kind) as SaveHandler<unknown, unknown> | undefined
  if (!handler) return
  const key = s.key
  s.sending = save.id
  notifyWaitingSaves()
  let result: unknown
  try {
    result = await handler.send(save.sent ?? save.payload, save.mutationId)
  } catch (err) {
    s.sending = null
    if (s.key !== key || !s.items.includes(save)) return
    if (isTransientError(err)) {
      save.attempts += 1
      save.nextAttemptAt = Date.now() + backoffDelay(save.attempts)
    } else {
      save.status = 'parked'
      save.reason = reasonOf(err)
    }
    changed(s)
    return
  }
  s.sending = null
  // Signed out (or someone else signed in) while it was on the way: that queue is gone.
  if (s.key !== key || !s.items.includes(save)) return
  const outcome: Reconciled<unknown> = handler.reconcile ? handler.reconcile(save.payload, result) : {}
  const index = s.items.indexOf(save)
  const next: QueuedSave[] = []
  if (outcome.retry != null) {
    save.sent ??= save.payload
    save.payload = outcome.retry
    save.attempts += 1
    save.nextAttemptAt = Date.now() + backoffDelay(save.attempts)
    next.push(save)
  }
  if (outcome.parked) {
    // Parked rows wait for the person's Send again, which is a new save: they keep no earlier body.
    const parked: QueuedSave = { ...save, payload: outcome.parked.payload, status: 'parked', reason: outcome.parked.reason }
    delete parked.sent
    if (outcome.retry != null) parked.id = newMutationId()
    next.push(parked)
  }
  if (next.length === 0) {
    const sent = { save, sentAt: Date.now() }
    s.sent.push(sent)
    setTimeout(() => {
      s.sent = s.sent.filter((x) => x !== sent)
      notifyWaitingSaves()
    }, SENT_VISIBLE_MS)
  }
  s.items.splice(index, 1, ...next)
  changed(s)
}

/** Send every save that is due (`now`: every waiting one), one at a time. A second call while one runs joins it. */
export function flushSaves(opts: { now?: boolean } = {}): Promise<void> {
  const s = state()
  sync(s)
  if (opts.now) {
    const now = Date.now()
    for (const save of s.items) if (save.status === 'waiting') save.nextAttemptAt = Math.min(save.nextAttemptAt, now)
  }
  if (s.flushing) return s.flushing
  const run = (async () => {
    for (;;) {
      if (!isOnline()) break
      const save = due(s, Date.now())
      if (!save) break
      await sendOne(s, save)
    }
  })()
  const flushing = run.finally(() => {
    if (s.flushing === flushing) s.flushing = null
    schedule(s)
  })
  s.flushing = flushing
  return flushing
}

function schedule(s: State): void {
  if (s.timer) clearTimeout(s.timer)
  s.timer = null
  if (!isOnline()) return
  const next = s.items
    .filter((save) => save.status === 'waiting' && s.handlers.has(save.kind))
    .reduce((min, save) => Math.min(min, save.nextAttemptAt), Number.POSITIVE_INFINITY)
  if (!Number.isFinite(next)) return
  s.timer = setTimeout(() => {
    s.timer = null
    void flushSaves()
  }, Math.max(0, next - Date.now()))
}

function onOnline(): void {
  void flushSaves({ now: true })
}

function onStorage(event: StorageEvent): void {
  const s = state()
  if (event.key !== s.key || s.flushing) return
  s.items = load(s.key)
  notifyWaitingSaves()
  schedule(s)
}

function dropAll(): void {
  const s = state()
  if (s.timer) clearTimeout(s.timer)
  s.timer = null
  s.items = []
  s.sent = []
  s.sending = null
  s.key = null
  notifyWaitingSaves()
}

/** Tests only: forget the handlers and the in-memory queue. */
export function resetSaveQueueForTests(): void {
  const s = state()
  dropAll()
  s.handlers.clear()
  s.flushing = null
}
