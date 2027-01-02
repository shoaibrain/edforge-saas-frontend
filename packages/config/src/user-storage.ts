/**
 * Every key the app persists in the browser on behalf of the signed-in user
 * (H5, S1-09): unsent roll calls and mark sheets, the onboarding run, the
 * payment-callback cache, wizard drafts, the school someone last worked in and
 * the records they last opened from search.
 * The modules build their keys here, so a sign-out or a switch to another
 * user or tenant can remove all of them with `purgeUserScopedStorage()` and
 * the next person on a shared phone sees none of it.
 *
 * Device settings are not here and survive a purge: theme, language, the
 * debug switch and the chunk-reload guard. Preferences keyed by user id
 * (calendar layers, phone overview cards) are not data and also stay.
 */

/** Unsent roll call: `attendance:<schoolId>:<sectionId>:<date>` (localStorage). */
export const ATTENDANCE_DRAFT_PREFIX = 'attendance:'
export function attendanceDraftKey(schoolId: string, sectionId: string, date: string): string {
  return `${ATTENDANCE_DRAFT_PREFIX}${schoolId}:${sectionId}:${date}`
}

/** Unsaved marks: `exam-marks:<examId>:<examCourseId>:<grade>` (localStorage). */
export const MARK_DRAFT_PREFIX = 'exam-marks:'
export function markDraftKey(examId: string, examCourseId: string, grade: string): string {
  return `${MARK_DRAFT_PREFIX}${examId}:${examCourseId}:${grade}`
}

/**
 * Saves waiting to send through the shared save queue, one key per person:
 * `edforge-save-queue:<tenantId>:<userId>` (localStorage), owner-stamped.
 */
export const SAVE_QUEUE_PREFIX = 'edforge-save-queue:'
export function saveQueueKey(who: StorageOwner): string {
  return `${SAVE_QUEUE_PREFIX}${who.tenantId}:${who.userId}`
}

/** A notice being written, per person and school: `ef-notice-draft:<userId>:<schoolId>` (localStorage), owner-stamped. */
export const NOTICE_DRAFT_PREFIX = 'ef-notice-draft:'
export function noticeDraftKey(userId: string, schoolId: string): string {
  return `${NOTICE_DRAFT_PREFIX}${userId}:${schoolId}`
}

/** The onboarding run in progress, per tenant (sessionStorage). */
export const ONBOARDING_SESSION_PREFIX = 'edforge-onboarding-'
export function onboardingSessionKey(tenantId: string): string {
  return `${ONBOARDING_SESSION_PREFIX}${tenantId}`
}

/** A cache of the server's "onboarding done", per tenant (localStorage). */
export const ONBOARDING_COMPLETED_PREFIX = 'edforge-onboarding-completed-'
export function onboardingCompletedKey(tenantId: string): string {
  return `${ONBOARDING_COMPLETED_PREFIX}${tenantId}`
}

/** A verified payment-callback result, per checkout session (sessionStorage). */
export const PAYMENT_CALLBACK_PREFIX = 'payment_verified_'
export function paymentCallbackKey(sessionId: string): string {
  return `${PAYMENT_CALLBACK_PREFIX}${sessionId}`
}

/** A wizard's autosaved draft: pass `wizardDraftKey(name)` as `autoSaveKey`. */
export const WIZARD_DRAFT_PREFIX = 'edforge-wizard:'
export function wizardDraftKey(name: string): string {
  return `${WIZARD_DRAFT_PREFIX}${name}`
}

/** The school a user last worked in (localStorage). */
export const ACTIVE_SCHOOL_PREFIX = 'edforge-active-school-'
export function activeSchoolKey(userId: string): string {
  return `${ACTIVE_SCHOOL_PREFIX}${userId}`
}

/** The records someone last opened from global search, per school: names, grades and links (localStorage). */
export const SEARCH_RECENT_PREFIX = 'edforge-search-recent:'
export function searchRecentKey(schoolId: string): string {
  return `${SEARCH_RECENT_PREFIX}${schoolId}`
}

/** Which families this browser put on the text queue for one day's absence notes: ids only (localStorage). */
export const ABSENCE_QUEUED_PREFIX = 'edforge-absence-queued:'
export function absenceQueuedKey(schoolId: string, date: string): string {
  return `${ABSENCE_QUEUED_PREFIX}${schoolId}:${date}`
}

/** Which staff papers a new one takes the place of, by document id, until the old ones are off the file (localStorage). */
export const PAPER_RENEWALS_KEY = 'edforge-paper-renewals'

/** Whose school context this tab resolved (sessionStorage). */
export const SCHOOL_SESSION_KEY = 'edforge-school-session'

/** Every family above, matched by prefix (or by the whole key). */
export const USER_SCOPED_KEY_PREFIXES: readonly string[] = [
  ATTENDANCE_DRAFT_PREFIX,
  MARK_DRAFT_PREFIX,
  SAVE_QUEUE_PREFIX,
  NOTICE_DRAFT_PREFIX,
  ONBOARDING_SESSION_PREFIX, // also covers ONBOARDING_COMPLETED_PREFIX
  ONBOARDING_COMPLETED_PREFIX,
  PAYMENT_CALLBACK_PREFIX,
  WIZARD_DRAFT_PREFIX,
  ACTIVE_SCHOOL_PREFIX,
  SEARCH_RECENT_PREFIX,
  ABSENCE_QUEUED_PREFIX,
  PAPER_RENEWALS_KEY,
  SCHOOL_SESSION_KEY,
]

export function isUserScopedKey(key: string): boolean {
  return USER_SCOPED_KEY_PREFIXES.some((p) => key.startsWith(p))
}

/** Drafts of work not yet on the server: the roll calls, mark sheets, queued saves and a notice being written. */
export const DRAFT_KEY_PREFIXES: readonly string[] = [ATTENDANCE_DRAFT_PREFIX, MARK_DRAFT_PREFIX, SAVE_QUEUE_PREFIX, NOTICE_DRAFT_PREFIX]

function isDraftKey(key: string): boolean {
  return DRAFT_KEY_PREFIXES.some((p) => key.startsWith(p))
}

// ---------------------------------------------------------------------------
// Whose drafts these are (S1-10): every draft carries the user and tenant that
// wrote it, and a reader ignores one that is not its own.
// ---------------------------------------------------------------------------

export interface StorageOwner {
  userId: string
  tenantId: string
}

let ownerSource: () => StorageOwner | null = () => null

/** The shell names the signed-in user once; the apps read it from here. */
export function setStorageOwnerSource(source: () => StorageOwner | null): void {
  ownerSource = source
}

export function storageOwner(): StorageOwner | null {
  try {
    return ownerSource()
  } catch {
    return null
  }
}

/** The owner stamp a draft is written with. */
export function draftOwner(): StorageOwner | null {
  const o = storageOwner()
  return o ? { userId: o.userId, tenantId: o.tenantId } : null
}

/**
 * Whether a stored draft belongs to the signed-in user and tenant. With nobody
 * signed in, only an unstamped draft is anyone's; once someone is signed in an
 * unstamped draft (written before drafts were stamped) is not theirs.
 */
export function isOwnDraft(draft: unknown, who: StorageOwner | null = storageOwner()): boolean {
  const theirs = (draft as { owner?: StorageOwner | null } | null)?.owner
  if (!who) return theirs == null
  return !!theirs && theirs.userId === who.userId && theirs.tenantId === who.tenantId
}

function storage(name: 'localStorage' | 'sessionStorage'): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window[name]
  } catch {
    return undefined // storage blocked (private mode, sandboxed frame)
  }
}

function keysOf(store: Storage, match: (key: string) => boolean): string[] {
  const keys: string[] = []
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i)
    if (key && match(key)) keys.push(key)
  }
  return keys
}

function readJson(store: Storage, key: string): unknown {
  try {
    const raw = store.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

// Whatever holds user-scoped data in memory (the save queue, the waiting-saves
// count) listens here and drops it whenever the stored copy is purged.
const purgeListeners = new Set<() => void>()

export function onUserScopePurge(listener: () => void): () => void {
  purgeListeners.add(listener)
  return () => {
    purgeListeners.delete(listener)
  }
}

function announcePurge(): void {
  for (const listener of [...purgeListeners]) {
    try {
      listener()
    } catch {
      // one listener's failure never stops a sign-out
    }
  }
}

/** Remove every draft this user did not write (a switch of user or tenant). */
export function purgeForeignDrafts(who: StorageOwner | null = storageOwner()): string[] {
  const store = storage('localStorage')
  if (!store) return []
  try {
    const doomed = keysOf(store, isDraftKey).filter((key) => !isOwnDraft(readJson(store, key), who))
    for (const key of doomed) store.removeItem(key)
    return doomed
  } catch {
    return []
  } finally {
    announcePurge()
  }
}

/**
 * Remove every user-scoped key from localStorage and sessionStorage. Returns
 * the keys removed. Never throws: a blocked store is skipped. `keepDrafts`
 * leaves the (owner-stamped) roll-call and mark drafts for a session that
 * merely expired, so the same person signing back in still has them.
 */
export function purgeUserScopedStorage(opts: { keepDrafts?: boolean } = {}): string[] {
  const removed: string[] = []
  for (const name of ['localStorage', 'sessionStorage'] as const) {
    try {
      const store = storage(name)
      if (!store) continue
      const doomed = keysOf(store, (key) => isUserScopedKey(key) && !(opts.keepDrafts && isDraftKey(key)))
      for (const key of doomed) store.removeItem(key)
      removed.push(...doomed)
    } catch {
      // a store that refuses access mid-scan: leave it
    }
  }
  announcePurge()
  return removed
}

// ---------------------------------------------------------------------------
// Unsent roll calls on sign-out (S1-10): sign-out first tries to send them.
// The academics module registers its sender when it loads; until then there
// is no sender and whatever is unsent is counted and asked about.
// ---------------------------------------------------------------------------

type DraftSender = () => Promise<void>
const senders = new Set<DraftSender>()

export function registerDraftSender(send: DraftSender): () => void {
  senders.add(send)
  return () => {
    senders.delete(send)
  }
}

interface StoredRollCall {
  entries?: { status?: unknown }[]
  dirty?: boolean
  owner?: StorageOwner | null
}

/** Roll calls this user kept on the device and has not sent yet. */
export function unsentRollCallKeys(who: StorageOwner | null = storageOwner()): string[] {
  const store = storage('localStorage')
  if (!store) return []
  try {
    return keysOf(store, (key) => key.startsWith(ATTENDANCE_DRAFT_PREFIX)).filter((key) => {
      const d = readJson(store, key) as StoredRollCall | null
      return !!d && d.dirty === true && isOwnDraft(d, who) && (d.entries ?? []).some((e) => e?.status != null)
    })
  } catch {
    return []
  }
}

interface StoredSaveQueue {
  items?: unknown[]
  owner?: StorageOwner | null
}

/** Saves this user queued through the shared save queue and the server has not confirmed. */
export function queuedSaveCount(who: StorageOwner | null = storageOwner()): number {
  const store = storage('localStorage')
  if (!store || !who) return 0
  const q = readJson(store, saveQueueKey(who)) as StoredSaveQueue | null
  return q && isOwnDraft(q, who) && Array.isArray(q.items) ? q.items.length : 0
}

/** Everything this user kept on the device that the server does not have yet, waiting or parked. */
export function unsentSaveCount(who: StorageOwner | null = storageOwner()): number {
  return unsentRollCallKeys(who).length + queuedSaveCount(who)
}

/**
 * Try every registered sender (bounded by `timeoutMs`), then return how many
 * saves are still not sent: roll calls and queued saves, waiting or parked.
 */
export async function sendUnsentDrafts(timeoutMs = 8000): Promise<number> {
  if (unsentSaveCount() > 0 && senders.size > 0) {
    let timer: ReturnType<typeof setTimeout> | undefined
    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, timeoutMs)
    })
    await Promise.race([Promise.allSettled([...senders].map((send) => send())), timeout])
    clearTimeout(timer)
  }
  return unsentSaveCount()
}
