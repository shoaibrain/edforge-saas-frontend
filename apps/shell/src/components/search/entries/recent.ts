/**
 * The records opened from search at a school, newest first, on this device
 * only. The key belongs to the person, so signing out clears it, and one
 * school never shows another's names.
 */
import { searchRecentKey } from '@edforge/config/user-storage'
import type { RecordKind, SearchHit } from './types'

const MOST = 8
const RECORDS: ReadonlySet<string> = new Set<RecordKind>(['student', 'contact', 'staff', 'section', 'invoice'])

export function readRecent(schoolId: string | null | undefined): SearchHit[] {
  if (!schoolId) return []
  try {
    const list: unknown = JSON.parse(localStorage.getItem(searchRecentKey(schoolId)) ?? '[]')
    if (!Array.isArray(list)) return []
    return (list as (SearchHit | null)[]).filter((h): h is SearchHit => !!h && RECORDS.has(h.kind) && typeof h.href === 'string' && typeof h.title === 'string').slice(0, MOST)
  } catch {
    return []
  }
}

/** Keeps the name and where it opens, not what the row said about it: a balance or an absence goes out of date. */
export function rememberRecent(schoolId: string | null | undefined, { key, kind, title, href, person }: SearchHit): void {
  if (!schoolId || !RECORDS.has(kind)) return
  try {
    const next = [{ key, kind, title, href, person }, ...readRecent(schoolId).filter((h) => h.key !== key)].slice(0, MOST)
    localStorage.setItem(searchRecentKey(schoolId), JSON.stringify(next))
  } catch {
    // A private window or a full store: search still works, it only forgets.
  }
}
