/**
 * The mark sheet's draft on a phone (#717 C7): a call or a dropped connection
 * must not wipe 40 entries. Marks are kept per exam, paper and grade in
 * localStorage (enrolment ids and the typed values only, no names), cleared
 * on save, and drafts older than a week are dropped. The same pattern the
 * attendance queue uses.
 */
import { MARK_DRAFT_PREFIX as PREFIX, markDraftKey } from '@edforge/config/user-storage'
import type { MarkEdit } from '../../../../lib/exams/marks'

const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

interface Stored {
  edits: Record<string, MarkEdit>
  at: number
}

export function draftKey(examId: string, examCourseId: string, grade: string): string {
  return markDraftKey(examId, examCourseId, grade)
}

export function readDraft(key: string): Record<string, MarkEdit> {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return {}
    const stored = JSON.parse(raw) as Stored
    if (Date.now() - stored.at > MAX_AGE_MS) {
      localStorage.removeItem(key)
      return {}
    }
    return stored.edits ?? {}
  } catch {
    return {}
  }
}

/** Keeps the given edits (or removes the draft when there are none). */
export function writeDraft(key: string, edits: Record<string, MarkEdit>): void {
  try {
    if (Object.keys(edits).length === 0) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify({ edits, at: Date.now() } satisfies Stored))
  } catch {
    // Storage full or blocked: the sheet still works, only without a draft.
  }
}

/** Drops drafts older than a week, so the phone's storage does not fill up. */
export function cleanOldDrafts(): void {
  try {
    const now = Date.now()
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i)
      if (!key?.startsWith(PREFIX)) continue
      try {
        const stored = JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<Stored>
        if (!stored.at || now - stored.at > MAX_AGE_MS) localStorage.removeItem(key)
      } catch {
        localStorage.removeItem(key)
      }
    }
  } catch {
    // Nothing to clean when storage is unavailable.
  }
}
