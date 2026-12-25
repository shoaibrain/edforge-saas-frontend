/**
 * Scores typed on Enter scores that the server doesn't hold yet (a split
 * paper saves a row only once every part is in, and a save can fail), kept
 * on this device per exam, paper and class with the version of the saved row
 * it was typed over. A typed score is never dropped for a newer save: it
 * comes back as a clash the reader settles.
 */
import { draftOwner, isOwnDraft, markDraftKey, type StorageOwner } from '@edforge/config/user-storage'
import type { MarkEdit, SavedScore } from './marks'

const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

export interface KeptRow {
  edit: MarkEdit
  /** Version of the saved row it was typed over; null when there was none. */
  version: number | null
  /** That row's scores as they were then. */
  over?: MarkEdit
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

export const versionOf = (row: SavedScore | undefined): number | null => (row ? (row.version ?? 0) : null)

/**
 * Kept rows against what is saved now: those the server already holds drop
 * out, those typed over the row as it still stands are `unsent`, and those
 * whose saved row has changed since are `clashed`. A save that left the
 * reader's own parts as they were (another scorer's) is not a clash. Versions
 * are compared, never this device's clock with the server's.
 */
export function sortKept(
  kept: Readonly<Record<string, KeptRow>>,
  saved: ReadonlyMap<string, SavedScore>,
  holds: (saved: SavedScore, edit: MarkEdit) => boolean,
  left: (saved: SavedScore | undefined, over: MarkEdit | undefined) => boolean = () => false,
): { unsent: Record<string, KeptRow>; clashed: Record<string, KeptRow> } {
  const unsent: Record<string, KeptRow> = {}
  const clashed: Record<string, KeptRow> = {}
  for (const [id, row] of Object.entries(kept)) {
    const s = saved.get(id)
    if (s && holds(s, row.edit)) continue
    if (versionOf(s) === row.version) unsent[id] = row
    else if (left(s, row.over)) unsent[id] = { ...row, version: versionOf(s) }
    else clashed[id] = row
  }
  return { unsent, clashed }
}
