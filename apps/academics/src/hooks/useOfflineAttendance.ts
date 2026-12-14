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
 * server can replay it instead of saving twice. Rows that failed in passing are
 * sent again, byte for byte, under the same id (the server keys it per student);
 * rows changed elsewhere or refused stay with the teacher (their draft), never
 * retried on their own.
 * Task 5.1: localStorage cleanup + quota handling
 */

import { useState, useEffect, useCallback, useRef } from 'react'
import { isTransientError } from '@edforge/api-client'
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

export type SaveStatus = 'idle' | 'saved' | 'saving' | 'offline' | 'error'

interface AttendanceEntry {
  studentId: string
  status: AttendanceStatus | null
  notes: string
  // Sprint 1.7 — the reason must survive the localStorage round-trip + reconnect flush.
  excuseReason?: string
  /** The version of the mark loaded with the roll (0 = none shown), kept for every retry. */
  expectedVersion?: number
}

/** One row as sent to the bulk save. */
export interface OfflineRecord {
  studentId: string
  status: AttendanceStatus
  notes?: string
  excuseReason?: string
  expectedVersion?: number
}

interface OfflineAttendanceState {
  entries: AttendanceEntry[]
  lastSavedAt: number | null
  dirty: boolean
  /** Who took it: another user's or tenant's roll call is never read (S1-10). */
  owner?: StorageOwner | null
  /** The queued save's id: the same on every retry of it. */
  mutationId?: string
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
}

function clearStorage(key: string) {
  try {
    localStorage.removeItem(key)
  } catch {
    // Silently ignore storage errors
  }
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
 * took and did not send, by the school, classroom and day in its key. A
 * record the server refuses stays kept; the rest are marked sent.
 */
export async function sendStoredRollCalls(): Promise<void> {
  for (const key of unsentRollCallKeys()) {
    const [schoolId, sectionId, date] = key.slice(STORAGE_PREFIX.length).split(':')
    const state = loadFromStorage(key)
    if (!schoolId || !sectionId || !date || !state) continue
    const records = toRecords(state.entries)
    if (records.length === 0) continue
    const mutationId = state.mutationId ?? newMutationId()
    try {
      const result = await recordBulkSectionAttendance({ schoolId, sectionId, date, records, mutationId })
      const retry = new Set(sortOutcomes(records.map((r) => r.studentId), result).retry)
      saveToStorage(key, retry.size > 0
        ? { entries: state.entries.filter((e) => retry.has(e.studentId)), lastSavedAt: Date.now(), dirty: true, mutationId }
        : { entries: state.entries, lastSavedAt: Date.now(), dirty: false })
    } catch {
      // Still offline or refused: it stays kept, and sign-out asks.
    }
  }
}

registerDraftSender(sendStoredRollCalls)

function toRecords(entries: AttendanceEntry[]): OfflineRecord[] {
  return entries
    .filter((e) => e.status !== null)
    .map((e) => ({
      studentId: e.studentId,
      status: e.status as AttendanceStatus,
      notes: e.notes || undefined,
      excuseReason: e.excuseReason || undefined,
      expectedVersion: e.expectedVersion,
    }))
}

interface UseOfflineAttendanceOptions {
  schoolId: string
  sectionId: string
  date: string
  /** Sends one save; its answer says what happened to each row. */
  onSave: (records: OfflineRecord[], mutationId: string) => Promise<BulkSaveResult | void>
}

export function useOfflineAttendance({
  schoolId,
  sectionId,
  date,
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
  // What the last save did to each row (edforge#1659).
  const [outcome, setOutcome] = useState<SortedOutcomes | null>(null)
  const draftKey = rollDraftKey(storageKey)
  // A save is queued (kept here, not on the server yet): the only time the timer runs.
  const queued = pending !== null && pending.length > 0

  // Flush to server
  const flushToServer = useCallback(async () => {
    const records = toRecords(entriesRef.current)

    // Never an empty send, and never two at once (the timer and a reconnect can race).
    if (records.length === 0 || inFlightRef.current) return
    inFlightRef.current = true

    setSaveStatus('saving')
    setRefusal(null)
    setLastAttemptAt(Date.now())
    if (!mutationRef.current) mutationRef.current = newMutationId()
    try {
      const result = await onSave(records, mutationRef.current)
      const sorted = sortOutcomes(records.map((r) => r.studentId), result)
      setOutcome(sorted)

      if (sorted.retry.length > 0) {
        // Only the rows that failed in passing stay queued, unchanged and under the same id: the server
        // keys a save per student, so a row that did commit replays its outcome instead of saving twice.
        const retry = new Set(sorted.retry)
        const failedEntries = entriesRef.current.filter((e) => retry.has(e.studentId))
        entriesRef.current = failedEntries
        saveToStorage(storageKey, { entries: failedEntries, lastSavedAt: Date.now(), dirty: true, mutationId: mutationRef.current })
        dirtyRef.current = true
        setPending(failedEntries)
        setSaveStatus('error')
        return
      }
      if (hasProblems(sorted)) {
        // Changed elsewhere or refused: nothing to send again; the teacher's draft keeps those marks.
        dirtyRef.current = false
        mutationRef.current = ''
        saveToStorage(storageKey, { entries: entriesRef.current, lastSavedAt: Date.now(), dirty: false })
        setPending(null)
        setSaveStatus('error')
        return
      }

      // All records succeeded
      dirtyRef.current = false
      mutationRef.current = ''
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
        clearStorage(storageKey)
        mutationRef.current = ''
        dirtyRef.current = false
        setPending(null)
        setRefusal(error)
        setSaveStatus('error')
        return
      }
      setSaveStatus(isOnline ? 'error' : 'offline')
    } finally {
      inFlightRef.current = false
    }
  }, [onSave, storageKey, isOnline])

  // Track online/offline
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true)
      // Auto-flush pending changes on reconnect
      if (dirtyRef.current) {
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
    setOutcome(null)
    saveToStorage(storageKey, {
      entries,
      lastSavedAt: null,
      dirty: true,
      mutationId: mutationRef.current,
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
    /** What the last save did to each row. */
    outcome,
    lastAttemptAt,
    retryEveryMs: AUTO_SAVE_INTERVAL_MS,
  }
}
