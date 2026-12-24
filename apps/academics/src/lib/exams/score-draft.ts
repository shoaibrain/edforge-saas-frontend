/**
 * Scores typed on Enter scores that the server doesn't hold yet (a split
 * paper saves a row only once every part is in, and a save can fail), kept
 * on this device per exam, paper and class with the time each row was typed.
 * A kept row never lies over a newer save: when the server's copy of that row
 * changed after it was typed here, the server's copy wins and the kept row
 * is dropped.
 */
import { draftOwner, isOwnDraft, markDraftKey, type StorageOwner } from '@edforge/config/user-storage'
import type { MarkEdit, SavedScore } from './marks'

const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

export interface KeptRow {
  edit: MarkEdit
  at: number
}

interface Stored {
  rows: Record<string, KeptRow>
  owner: StorageOwner | null
}

export function scoreDraftKey(examId: string, examCourseId: string, sectionId: string): string {
  return markDraftKey(examId, examCourseId, `section:${sectionId}`)
}

export function readKept(key: string, now = Date.now()): Record<string, KeptRow> {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return {}
    const stored = JSON.parse(raw) as Stored
    if (!isOwnDraft(stored)) return {}
    return Object.fromEntries(Object.entries(stored.rows ?? {}).filter(([, r]) => now - r.at <= MAX_AGE_MS))
  } catch {
    return {}
  }
}

export function writeKept(key: string, rows: Record<string, KeptRow>): void {
  try {
    if (Object.keys(rows).length === 0) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify({ rows, owner: draftOwner() } satisfies Stored))
  } catch {
    // Storage full or blocked: the page still works, only without keeping rows.
  }
}

/** The kept rows still worth showing: those whose saved row is not newer than the typing. */
export function keptOverSaved(kept: Readonly<Record<string, KeptRow>>, saved: ReadonlyMap<string, SavedScore>): Record<string, KeptRow> {
  const out: Record<string, KeptRow> = {}
  for (const [id, row] of Object.entries(kept)) {
    const s = saved.get(id)
    const savedAt = s?.updatedAt ? Date.parse(s.updatedAt) : NaN
    if (Number.isFinite(savedAt) && savedAt > row.at) continue
    out[id] = row
  }
  return out
}
