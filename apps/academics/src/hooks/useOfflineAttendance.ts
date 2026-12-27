/**
 * useOfflineAttendance Hook
 *
 * Provides offline-resilient attendance state management.
 * - Save queues the marks on this device first, then sends them (one bulk POST)
 * - A queued save that did not go out is retried every 30 seconds while online,
 *   and on reconnect. The timer runs only while a save is queued (Q6, S11-05):
 *   no write without a change, never two sends at once, never an empty send.
 * - The marks tapped before Save are kept as a local draft (`…:draft`) so a
 *   reload restores them; a draft is never sent, by the timer or at sign-out.
 * - Tracks online/offline state
 *
 * Task 1.15: Fix partial-save data loss — only clear entries that succeeded
 * edforge#1659: each deliberate Save gets a mutationId, kept with the queue and
 * reused on every retry of that save (timer, reconnect, reload, sign-out), so the
 * server can replay it instead of saving twice. While rows that failed in passing
 * are open, every retry sends the first request again byte for byte under the same
 * id (`sent`): the server keeps one record per id and student, replays the rows it
 * has and refuses a changed row under a used id (IDEMPOTENCY_CONFLICT). Only the
 * open rows are read from the answer. Rows changed elsewhere or refused stay with
 * the teacher (their draft), never retried on their own.
 * Task 5.1: localStorage cleanup + quota handling
 * edforge#1669 (FS-12): a whole save the server refuses (a 4xx, also
 * IDEMPOTENCY_CONFLICT) is parked, not dropped: it stays on this device and in
 * the waiting count, is never retried by the timer, reconnect or sign-out, and
 * waits for the teacher's Retry (a new save, new mutationId) or Discard. Every
 * write reports into the shared waiting-saves store.
 */

import { useState, useEffect, useCallback, useRef } from 'react'
import { isTransientError, readApiError } from '@edforge/api-client'
import { isUnansweredWrite } from '@edforge/api-client/errors'
import { notifyWaitingSaves, type WaitingSaveReason } from '@edforge/config/waiting-saves'
import type { AttendanceStatus } from '../services/academics.service'
import { newMutationId, sortOutcomes, hasProblems, type BulkSaveResult, type SortedOutcomes } from '../lib/attendance-outcomes'
import {
  ATTENDANCE_DRAFT_PREFIX as STORAGE_PREFIX,
  attendanceDraftKey,
  draftOwner,
  isOwnDraft,
  registerDraftSender,
  unsentRollCallKeys,
  type StorageOwner,
} from '@edforge/config/user-storage'
import { recordBulkSectionAttendance } from '../services/academics.service'

export type SaveStatus = 'idle' | 'saved' | 'saving' | 'offline' | 'unanswered' | 'error'

interface AttendanceEntry {
  studentId: string
  status: AttendanceStatus | null
  notes: string
  // Sprint 1.7 — the reason must survive the localStorage round-trip + reconnect flush.
  excuseReason?: string
  /** The version of the mark loaded with the roll (0 = none shown), kept for every retry. */
  expectedVersion?: number
  /** When a late student came in ("09:36", school time). */
  checkInTime?: string
}

/** One row as sent to the bulk save. */
export interface OfflineRecord {
  studentId: string
  status: AttendanceStatus
  notes?: string
  excuseReason?: string
  expectedVersion?: number
  checkInTime?: string
}

interface OfflineAttendanceState {
  entries: AttendanceEntry[]
  lastSavedAt: number | null
  dirty: boolean
  /** Who took it: another user's or tenant's roll call is never read (S1-10). */
  owner?: StorageOwner | null
  /** The queued save's id: the same on every retry of it. */
  mutationId?: string
  /** The rows this mutationId first went out with, once some of them are done: every retry sends them unchanged. */
  sent?: OfflineRecord[]
  /** The classroom's name, so sign-out can say whose attendance waits. */
  label?: string
  /** The server refused the whole save: kept for the teacher's Retry or Discard, never retried alone. */
  parked?: WaitingSaveReason | null
}

function parkReason(error: unknown): WaitingSaveReason {
  const info = readApiError(error)
  return { status: info.status, code: info.code, message: info.message }
}

const AUTO_SAVE_INTERVAL_MS = 30 * 1000 // 30 seconds
const CLEANUP_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000 // 7 days

function getStorageKey(schoolId: string, sectionId: string, date: string) {
  return attendanceDraftKey(schoolId, sectionId, date)
}

/** The local draft beside a day's queue: never dirty, so sign-out never sends it (S11-05). */
export function rollDraftKey(storageKey: string) {
  return `${storageKey}:draft`
}

/** The tapped marks before Save; kept on this device only. */
export type RollDraftEntry = AttendanceEntry

function loadFromStorage(key: string): OfflineAttendanceState | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const state = JSON.parse(raw) as OfflineAttendanceState
    return isOwnDraft(state) ? state : null
  } catch {
    return null
  }
}

function saveToStorage(key: string, unstamped: OfflineAttendanceState) {
  const state = { ...unstamped, owner: draftOwner() }
  try {
    localStorage.setItem(key, JSON.stringify(state))
  } catch (error: any) {
    // Task 5.1: Handle QuotaExceededError
    if (error?.name === 'QuotaExceededError' || error?.code === 22) {
      cleanupOldEntries()
      try {
        localStorage.setItem(key, JSON.stringify(state))
      } catch {
        console.warn('Failed to save attendance to localStorage after cleanup:', error)
      }
    } else {
      console.warn('Failed to save attendance to localStorage:', error)
    }
  }
  notifyWaitingSaves()
}

function clearStorage(key: string) {
  try {
    localStorage.removeItem(key)
  } catch {
    // Silently ignore storage errors
  }
  notifyWaitingSaves()
}

/**
 * Task 5.1: Clean up old attendance entries from localStorage
 * Removes clean (non-dirty) entries older than 7 days
 */
function cleanupOldEntries() {
  try {
    const now = Date.now()
    const keys: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key?.startsWith(STORAGE_PREFIX)) {
        keys.push(key)
      }
    }
    for (const key of keys) {
      try {
        const raw = localStorage.getItem(key)
        if (!raw) continue
        const state = JSON.parse(raw) as OfflineAttendanceState
        // Only evict clean (non-dirty) entries older than 7 days
        if (!state.dirty && state.lastSavedAt && (now - state.lastSavedAt) > CLEANUP_MAX_AGE_MS) {
          localStorage.removeItem(key)
        }
      } catch {
        // Skip malformed entries
      }
    }
  } catch {
    // Silently ignore cleanup errors
  }
}

/**
 * Sign-out sends what is kept here first (S1-10): every roll call this user
 * took and did not send, by the school, classroom and day in its key. It is
 * marked sent only when no row was changed elsewhere or refused.
 */
export async function sendStoredRollCalls(): Promise<void> {
  await sendKept(false)
}

/** Roll calls an open page is looking after: it sends those itself. */
const openRolls = new Map<string, number>()

/**
 * Back online after a save made with no signal, on a page since left: the marks
 * go out now, not at the next visit. A row changed elsewhere or refused stays
 * queued, so the roll says so when it is next opened.
 */
function sendOnReconnect(): void {
  void sendKept(true)
}

async function sendKept(reconnect: boolean): Promise<void> {
  for (const key of unsentRollCallKeys()) {
    if (reconnect && openRolls.has(key)) continue
    const [schoolId, sectionId, date] = key.slice(STORAGE_PREFIX.length).split(':')
    const state = loadFromStorage(key)
    // A parked save waits for the teacher; sign-out counts it and asks, it never sends it again.
    if (!schoolId || !sectionId || !date || !state || state.parked) continue
    const open = toRecords(state.entries)
    if (open.length === 0) continue
    const mutationId = state.mutationId ?? newMutationId()
    const records = state.mutationId && state.sent?.length ? state.sent : open
    try {
      const result = await recordBulkSectionAttendance({ schoolId, sectionId, date, records, mutationId })
      const sorted = sortOutcomes(open.map((r) => r.studentId), result)
      // A row changed elsewhere or refused is never marked sent from here, where nobody is told: the roll call
      // stays queued, so sign-out asks, and opening the roll names the students.
      if (sorted.conflict.length + sorted.refused.length > 0 || (reconnect && hasProblems(sorted))) continue
      const retry = new Set(sorted.retry)
      saveToStorage(key, retry.size > 0
        ? { entries: state.entries.filter((e) => retry.has(e.studentId)), lastSavedAt: Date.now(), dirty: true, mutationId, sent: records, label: state.label }
        : { entries: state.entries, lastSavedAt: Date.now(), dirty: false, label: state.label })
    } catch (error) {
      // Still offline: it stays kept, and sign-out asks. Refused: parked, so nothing retries it in a loop.
      if (!isTransientError(error)) saveToStorage(key, { ...state, mutationId, sent: undefined, parked: parkReason(error) })
    }
  }
}

registerDraftSender(sendStoredRollCalls)
if (typeof window !== 'undefined') window.addEventListener('online', sendOnReconnect)

function toRecords(entries: AttendanceEntry[]): OfflineRecord[] {
  return entries
    .filter((e) => e.status !== null)
    .map((e) => ({
      studentId: e.studentId,
      status: e.status as AttendanceStatus,
      notes: e.notes || undefined,
      excuseReason: e.excuseReason || undefined,
      expectedVersion: e.expectedVersion,
      ...(e.checkInTime ? { checkInTime: e.checkInTime } : {}),
    }))
}

interface UseOfflineAttendanceOptions {
  schoolId: string
  sectionId: string
  date: string
  /** The classroom's name ("Grade 6 A"), kept with a queued save so sign-out can name it. */
  label?: string
  /**
   * Sends one save; its answer says what happened to each row. A retry sends
   * the first request's rows again; `open` names the rows not known to be saved.
   */
  onSave: (records: OfflineRecord[], mutationId: string, open: readonly string[]) => Promise<BulkSaveResult | void>
}

export function useOfflineAttendance({
  schoolId,
  sectionId,
  date,
  label,
  onSave,
}: UseOfflineAttendanceOptions) {
  const storageKey = getStorageKey(schoolId, sectionId, date)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true)
  // What is kept on this device and not yet on the server, so a screen can say so after a reload.
  const [pending, setPending] = useState<AttendanceEntry[] | null>(() => {
    const kept = loadFromStorage(storageKey)
    return kept?.dirty && kept.entries.length > 0 ? kept.entries : null
  })
  const [savedAt, setSavedAt] = useState<number | null>(null)
  // The server's refusal of the last save (a 4xx): it won't pass on a retry, so the save isn't kept.
  const [refusal, setRefusal] = useState<unknown>(null)
  const [lastAttemptAt, setLastAttemptAt] = useState<number | null>(null)
  const [draft, setDraft] = useState<AttendanceEntry[] | null>(() => loadFromStorage(rollDraftKey(storageKey))?.entries ?? null)
  const dirtyRef = useRef(false)
  const inFlightRef = useRef(false)
  const entriesRef = useRef<AttendanceEntry[]>([])
  const mutationRef = useRef<string>('')
  const sentRef = useRef<OfflineRecord[] | null>(null)
  const labelRef = useRef(label)
  labelRef.current = label
  // The whole save was refused: kept and counted, but nothing sends it until the teacher says so.
  const [parked, setParked] = useState<WaitingSaveReason | null>(() => loadFromStorage(storageKey)?.parked ?? null)
  const parkedRef = useRef(parked !== null)
  // What the last save did to each row (edforge#1659).
  const [outcome, setOutcome] = useState<SortedOutcomes | null>(null)
  const draftKey = rollDraftKey(storageKey)
  // A save is queued (kept here, not on the server yet): the only time the timer runs.
  const queued = pending !== null && pending.length > 0 && parked === null

  useEffect(() => {
    openRolls.set(storageKey, (openRolls.get(storageKey) ?? 0) + 1)
    return () => {
      const others = (openRolls.get(storageKey) ?? 1) - 1
      if (others > 0) openRolls.set(storageKey, others)
      else openRolls.delete(storageKey)
    }
  }, [storageKey])

  // Flush to server
  const flushToServer = useCallback(async () => {
    const open = toRecords(entriesRef.current)

    // Never an empty send, never two at once (the timer and a reconnect can race), never a parked save.
    if (open.length === 0 || inFlightRef.current || parkedRef.current) return
    inFlightRef.current = true

    setSaveStatus('saving')
    setRefusal(null)
    setLastAttemptAt(Date.now())
    if (!mutationRef.current) {
      mutationRef.current = newMutationId()
      sentRef.current = null
    }
    const records = sentRef.current ?? open
    const openIds = open.map((r) => r.studentId)
    try {
      const result = await onSave(records, mutationRef.current, openIds)
      const sorted = sortOutcomes(openIds, result)
      setOutcome(sorted)

      if (sorted.retry.length > 0) {
        // The rows that failed in passing stay open; the retry is this same request again under the same id,
        // and the server replays the rows that did commit instead of saving them twice.
        const retry = new Set(sorted.retry)
        const failedEntries = entriesRef.current.filter((e) => retry.has(e.studentId))
        entriesRef.current = failedEntries
        sentRef.current = records
        saveToStorage(storageKey, { entries: failedEntries, lastSavedAt: Date.now(), dirty: true, mutationId: mutationRef.current, sent: records, label: labelRef.current })
        dirtyRef.current = true
        setPending(failedEntries)
        setSaveStatus('error')
        return
      }
      if (hasProblems(sorted)) {
        // Changed elsewhere or refused: nothing to send again; the teacher's draft keeps those marks.
        dirtyRef.current = false
        mutationRef.current = ''
        sentRef.current = null
        saveToStorage(storageKey, { entries: entriesRef.current, lastSavedAt: Date.now(), dirty: false })
        setPending(null)
        setSaveStatus('error')
        return
      }

      // All records succeeded
      dirtyRef.current = false
      mutationRef.current = ''
      sentRef.current = null
      const now = Date.now()
      saveToStorage(storageKey, {
        entries: entriesRef.current,
        lastSavedAt: now,
        dirty: false,
      })
      setPending(null)
      setSavedAt(now)
      setSaveStatus('saved')
    } catch (error) {
      if (!isTransientError(error)) {
        const reason = parkReason(error)
        // The teacher's Retry is a new save of the open rows: no earlier request is kept.
        sentRef.current = null
        saveToStorage(storageKey, { entries: entriesRef.current, lastSavedAt: Date.now(), dirty: true, mutationId: mutationRef.current, parked: reason, label: labelRef.current })
        parkedRef.current = true
        setParked(reason)
        setPending(entriesRef.current)
        setRefusal(error)
        setSaveStatus('error')
        return
      }
      // The send got no answer: it may be on the server, and the timer sends it again.
      setSaveStatus(!isOnline ? 'offline' : isUnansweredWrite(error) ? 'unanswered' : 'error')
    } finally {
      inFlightRef.current = false
    }
  }, [onSave, storageKey, isOnline])

  // Track online/offline
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true)
      // Auto-flush pending changes on reconnect
      if (dirtyRef.current && !parkedRef.current) {
        flushToServer()
      }
    }
    const handleOffline = () => {
      setIsOnline(false)
      setSaveStatus('offline')
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [flushToServer])

  // Load from localStorage on mount + cleanup old entries
  useEffect(() => {
    // Task 5.1: Clean up old entries on mount
    cleanupOldEntries()

    const kept = loadFromStorage(draftKey)
    setDraft(kept && kept.entries.length > 0 ? kept.entries : null)

    const saved = loadFromStorage(storageKey)
    if (saved && saved.entries.length > 0) {
      entriesRef.current = saved.entries
      dirtyRef.current = saved.dirty
      mutationRef.current = saved.dirty ? saved.mutationId ?? '' : ''
      sentRef.current = saved.dirty && saved.mutationId && saved.sent?.length ? saved.sent : null
      parkedRef.current = saved.dirty && !!saved.parked
      setParked(saved.dirty ? saved.parked ?? null : null)
      if (saved.dirty) {
        setPending(saved.entries)
        setSaveStatus(isOnline ? 'idle' : 'offline')
      } else {
        setSavedAt(saved.lastSavedAt)
        setSaveStatus('saved')
      }
    }
  }, [storageKey, draftKey, isOnline])

  // Retry timer (Q6): armed only while a save is queued and the browser is online.
  useEffect(() => {
    if (!queued || !isOnline) return
    const timer = setInterval(() => {
      if (dirtyRef.current) void flushToServer()
    }, AUTO_SAVE_INTERVAL_MS)
    return () => clearInterval(timer)
  }, [queued, isOnline, flushToServer])

  /** Keeps the tapped marks on this device (restored after a reload); never sent. */
  const keepDraft = useCallback((entries: AttendanceEntry[]) => {
    if (entries.length === 0) {
      clearStorage(draftKey)
      return
    }
    saveToStorage(draftKey, { entries, lastSavedAt: Date.now(), dirty: false })
  }, [draftKey])

  /** Drops the draft: it matches the server again, or Save queued it. */
  const dropDraft = useCallback(() => {
    clearStorage(draftKey)
    setDraft(null)
  }, [draftKey])

  /** Queues a deliberate Save on this device: a new save, so a new mutationId. */
  const persistLocally = useCallback((entries: AttendanceEntry[]) => {
    entriesRef.current = entries
    dirtyRef.current = true
    mutationRef.current = newMutationId()
    sentRef.current = null
    parkedRef.current = false
    setParked(null)
    setRefusal(null)
    setOutcome(null)
    saveToStorage(storageKey, {
      entries,
      lastSavedAt: null,
      dirty: true,
      mutationId: mutationRef.current,
      label: labelRef.current,
    })
    setPending(entries)
    if (!isOnline) {
      setSaveStatus('offline')
    }
  }, [storageKey, isOnline])

  // Manual save trigger
  const save = useCallback(() => {
    if (isOnline) {
      return flushToServer()
    }
    setSaveStatus('offline')
    return Promise.resolve()
  }, [isOnline, flushToServer])

  // Clean up stored data for this date
  const clearSaved = useCallback(() => {
    clearStorage(storageKey)
    dirtyRef.current = false
    mutationRef.current = ''
    sentRef.current = null
    parkedRef.current = false
    setParked(null)
    setPending(null)
    setSaveStatus('idle')
  }, [storageKey])

  /** The teacher's Retry of a parked save: the same marks as a new save, so a new mutationId. */
  const retryParked = useCallback(() => {
    if (!parkedRef.current) return Promise.resolve()
    mutationRef.current = newMutationId()
    sentRef.current = null
    parkedRef.current = false
    setParked(null)
    setRefusal(null)
    saveToStorage(storageKey, { entries: entriesRef.current, lastSavedAt: null, dirty: true, mutationId: mutationRef.current, label: labelRef.current })
    if (!isOnline) {
      setSaveStatus('offline')
      return Promise.resolve()
    }
    return flushToServer()
  }, [storageKey, isOnline, flushToServer])

  /** The teacher's Discard of a parked save: the only way it leaves this device unsent. */
  const discardParked = useCallback(() => {
    if (!parkedRef.current) return
    clearStorage(storageKey)
    entriesRef.current = []
    dirtyRef.current = false
    mutationRef.current = ''
    sentRef.current = null
    parkedRef.current = false
    setParked(null)
    setRefusal(null)
    setPending(null)
    setSaveStatus('idle')
  }, [storageKey])

  return {
    saveStatus,
    isOnline,
    persistLocally,
    save,
    clearSaved,
    keepDraft,
    dropDraft,
    /** Entries kept on this device that the server does not have yet. */
    pending,
    /** The marks tapped before Save, as kept at mount (local only). */
    draft,
    savedAt,
    refusal,
    /** Why the whole save is parked (kept here, not retried), until retryParked or discardParked. */
    parked,
    retryParked,
    discardParked,
    /** What the last save did to each row. */
    outcome,
    lastAttemptAt,
    retryEveryMs: AUTO_SAVE_INTERVAL_MS,
  }
}
