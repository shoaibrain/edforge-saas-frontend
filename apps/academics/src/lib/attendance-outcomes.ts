/**
 * What a roll call save did to each row (edforge#1659). The server answers a
 * bulk save with one outcome per row; a row is saved, needs the teacher
 * (someone else changed it, or it was refused), or failed on the way and is
 * sent again. A server without outcomes reports failures in `errors`, which
 * are sent again as before.
 */

export type BulkRowResult = 'created' | 'updated' | 'cleared' | 'unchanged' | 'conflict' | 'refused' | 'failed'

export interface BulkRowOutcome {
  studentId: string
  result: BulkRowResult
  code?: string
  currentVersion?: number
  ownerSectionId?: string
  ownerStatus?: string
  replayed?: boolean
}

export interface BulkSaveResult {
  errors?: Array<{ studentId: string; error?: string }>
  outcomes?: BulkRowOutcome[]
}

export interface SortedOutcomes {
  saved: string[]
  /** Changed elsewhere since it was loaded, or held by another classroom: the teacher decides. */
  conflict: BulkRowOutcome[]
  /** Refused for good (closed classroom, not on the roster): sending again won't help. */
  refused: BulkRowOutcome[]
  /** Not saved, or not known to be, for a passing reason: sent again unchanged under the same id. */
  retry: string[]
}

const SAVED: ReadonlySet<BulkRowResult> = new Set(['created', 'updated', 'cleared', 'unchanged'])

export function sortOutcomes(sent: readonly string[], result: BulkSaveResult | void | null | undefined): SortedOutcomes {
  const out: SortedOutcomes = { saved: [], conflict: [], refused: [], retry: [] }
  const outcomes = result?.outcomes
  if (!outcomes) {
    const failed = new Set((result?.errors ?? []).map((e) => e.studentId))
    for (const id of sent) (failed.has(id) ? out.retry : out.saved).push(id)
    return out
  }
  const byId = new Map(outcomes.map((o) => [o.studentId, o]))
  for (const id of sent) {
    const o = byId.get(id)
    // A row the answer leaves out is not known to be saved: send it again.
    if (!o || o.result === 'failed') out.retry.push(id)
    else if (SAVED.has(o.result)) out.saved.push(id)
    else if (o.result === 'conflict') out.conflict.push(o)
    else out.refused.push(o)
  }
  return out
}

export function hasProblems(s: SortedOutcomes): boolean {
  return s.conflict.length + s.refused.length + s.retry.length > 0
}

/** The rows another classroom already holds for the day (daily presence). */
export function ownedElsewhere(s: SortedOutcomes): string[] {
  return [...s.conflict, ...s.refused].filter((o) => o.code === 'ATTENDANCE_DAY_OWNED').map((o) => o.studentId)
}

type T = (key: string, options?: Record<string, unknown>) => string

/** One line per kind of problem, naming the students, for the save's toast. */
export function outcomeLines(s: SortedOutcomes, nameOf: (id: string) => string, t: T): string[] {
  const names = (ids: string[]) => ids.map((id) => nameOf(id) || id).join(', ')
  const lines: string[] = []
  const owned = ownedElsewhere(s)
  const ownedSet = new Set(owned)
  const changed = s.conflict.filter((o) => !ownedSet.has(o.studentId)).map((o) => o.studentId)
  const closed = s.refused.filter((o) => o.code === 'SECTION_CLOSED' || o.code === 'SECTION_DELETED').map((o) => o.studentId)
  const roster = s.refused.filter((o) => o.code === 'ATTENDANCE_STUDENT_NOT_ON_ROSTER').map((o) => o.studentId)
  const notMeeting = s.refused.filter((o) => o.code === 'ATTENDANCE_SECTION_NOT_MEETING').map((o) => o.studentId)
  const known = new Set([...owned, ...closed, ...roster, ...notMeeting])
  const other = s.refused.filter((o) => !known.has(o.studentId)).map((o) => o.studentId)
  if (changed.length) lines.push(t('classrooms.progress.roll.conflict', { names: names(changed) }))
  if (owned.length) lines.push(t('classrooms.progress.roll.outcome.owned', { names: names(owned) }))
  if (closed.length) lines.push(t('classrooms.progress.refusal.sectionClosed'))
  if (roster.length) lines.push(t('classrooms.progress.roll.outcome.notOnRoster', { names: names(roster) }))
  if (notMeeting.length) lines.push(t('classrooms.progress.roll.outcome.notMeeting', { names: names(notMeeting) }))
  if (other.length) lines.push(t('classrooms.progress.roll.outcome.refused', { names: names(other) }))
  if (s.retry.length) lines.push(t('classrooms.progress.roll.outcome.retrying', { names: names(s.retry) }))
  return lines
}

/** A new id for one deliberate Save; every retry of that save reuses it. */
export function newMutationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  // Older browsers: a v4-shaped id from Math.random is enough to tell saves apart.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })
}
