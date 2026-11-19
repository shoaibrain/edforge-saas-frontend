/**
 * Pure helpers for the official returns (reporting snapshots): polling state
 * and the presigned-download click. Kept in a plain `.ts` module so they're
 * unit-testable.
 */

import type { ReportingSnapshot, ReportingSnapshotStatus } from './government-reports.types'

/**
 * After this long in `generating`, the UI stops auto-polling. Generation for a
 * single school is normally seconds; minutes implies a stuck or failed job.
 */
export const GENERATION_STALL_MS = 5 * 60 * 1000

/** `generating` is the only non-terminal state — the UI polls while in it. */
export function isInProgress(status: ReportingSnapshotStatus): boolean {
  return status === 'generating'
}

/**
 * True when a snapshot has been `generating` past the stall budget.
 * `now` is injectable for deterministic tests.
 */
export function isStalledGenerating(
  snapshot: Pick<ReportingSnapshot, 'status' | 'createdAt'>,
  now: number = Date.now(),
): boolean {
  if (snapshot.status !== 'generating') return false
  const started = Date.parse(snapshot.createdAt)
  if (Number.isNaN(started)) return false
  return now - started > GENERATION_STALL_MS
}

export function triggerBrowserDownload(url: string, fileName: string): void {
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
}
