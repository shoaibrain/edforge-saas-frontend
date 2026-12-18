/**
 * Bulk StudentSectionAttendanceEvent saves through the shared queue
 * (edforge#1659, #1669). The server answers a bulk save with one outcome per
 * row (`outcomes`, @aibrains/shared-types `section-attendance.schema.ts`):
 *
 * - created / updated / cleared / unchanged (also `replayed: true`): on the server, done;
 * - failed, or a row the answer leaves out: not known to be saved, so the
 *   whole first body goes again, unchanged, under the same mutationId. The
 *   server keeps one record per mutationId and student with that row's hash:
 *   a row it has replays its first outcome, a row it lacks is written once,
 *   and a row whose marks differ under a used id is `IDEMPOTENCY_CONFLICT`;
 * - conflict / refused (stale version, held by another section, section
 *   closed, not on the roster, `IDEMPOTENCY_CONFLICT`): parked for the person.
 *   Send again on a version conflict takes the version saved now.
 *
 * An older answer without `outcomes` lists failed rows in `errors`; those go again.
 */
import type { BulkSectionAttendanceDto, BulkSectionAttendanceResponseDto } from '@aibrains/shared-types'
import type { WaitingSaveReason } from '@edforge/config/waiting-saves'
import type { Reconciled, SaveHandler } from './queue'

export const SECTION_ATTENDANCE_KIND = 'StudentSectionAttendanceEvent'
const VERSION_CONFLICT = 'ATTENDANCE_VERSION_CONFLICT'

/** The bulk save's body without its mutationId: the queue adds the same one on every retry. */
export type SectionAttendancePayload = Omit<BulkSectionAttendanceDto, 'mutationId'>
export type SectionAttendanceRecord = SectionAttendancePayload['records'][number]
export type SectionAttendanceOutcome = NonNullable<BulkSectionAttendanceResponseDto['outcomes']>[number]
export type SectionAttendanceAnswer = Pick<BulkSectionAttendanceResponseDto, 'errors' | 'outcomes'>

const COMMITTED: ReadonlySet<SectionAttendanceOutcome['result']> = new Set(['created', 'updated', 'cleared', 'unchanged'])

export interface SortedSectionAttendance {
  saved: string[]
  retry: string[]
  parked: SectionAttendanceOutcome[]
}

/** Each sent row by what happened to it. */
export function sortSectionAttendanceOutcomes(sent: readonly string[], answer: Partial<SectionAttendanceAnswer> | null | undefined): SortedSectionAttendance {
  const out: SortedSectionAttendance = { saved: [], retry: [], parked: [] }
  const outcomes = answer?.outcomes
  if (!outcomes) {
    const failed = new Set((answer?.errors ?? []).map((e) => e.studentId))
    for (const id of sent) (failed.has(id) ? out.retry : out.saved).push(id)
    return out
  }
  const byId = new Map(outcomes.map((o) => [o.studentId, o]))
  for (const id of sent) {
    const o = byId.get(id)
    if (!o || o.result === 'failed') out.retry.push(id)
    else if (COMMITTED.has(o.result)) out.saved.push(id)
    else out.parked.push(o)
  }
  return out
}

function only(payload: SectionAttendancePayload, ids: ReadonlySet<string>): SectionAttendancePayload {
  return { ...payload, records: payload.records.filter((r) => ids.has(r.studentId)) }
}

export function reconcileSectionAttendance(payload: SectionAttendancePayload, answer: SectionAttendanceAnswer): Reconciled<SectionAttendancePayload> {
  const sorted = sortSectionAttendanceOutcomes(payload.records.map((r) => r.studentId), answer)
  const codes = new Set(sorted.parked.map((o) => o.code))
  return {
    retry: sorted.retry.length > 0 ? only(payload, new Set(sorted.retry)) : null,
    parked:
      sorted.parked.length > 0
        ? {
            payload: only(payload, new Set(sorted.parked.map((o) => o.studentId))),
            reason: {
              code: codes.size === 1 ? [...codes][0] : undefined,
              rows: sorted.parked.map((o) => ({
                id: o.studentId,
                code: o.code,
                ...(typeof o.currentVersion === 'number' && { currentVersion: o.currentVersion }),
              })),
            },
          }
        : null,
  }
}

/** A mark as saved now: its version, or none when the student has no mark that day. */
export interface SectionAttendanceVersion {
  studentId: string
  version?: number | null
}

/**
 * The parked rows brought up to date for Send again: a row refused for a stale
 * version takes the version saved now (`read`, else the one the conflict
 * named), so the person's marks go over the change they were told about.
 * Every other row stays as the person saved it.
 */
export async function refreshSectionAttendance(
  payload: SectionAttendancePayload,
  reason: WaitingSaveReason | undefined,
  read?: (payload: SectionAttendancePayload) => Promise<readonly SectionAttendanceVersion[]>,
): Promise<SectionAttendancePayload> {
  const named = new Map((reason?.rows ?? []).filter((r) => r.code === VERSION_CONFLICT).map((r) => [r.id, r.currentVersion]))
  const stale =
    named.size > 0 ? new Set(named.keys()) : reason?.code === VERSION_CONFLICT ? new Set(payload.records.map((r) => r.studentId)) : null
  if (!stale) return payload
  let current: Map<string, number> | null = null
  if (read) {
    try {
      current = new Map((await read(payload)).map((m) => [m.studentId, typeof m.version === 'number' ? m.version : 0]))
    } catch {
      current = null
    }
  }
  return {
    ...payload,
    records: payload.records.map((r) => {
      if (!stale.has(r.studentId)) return r
      const version = current ? (current.get(r.studentId) ?? 0) : named.get(r.studentId)
      return typeof version === 'number' ? { ...r, expectedVersion: version } : r
    }),
  }
}

export interface SectionAttendanceHandlerOptions {
  /** Reads the marks saved now for the payload's classroom and day, for Send again after a version conflict. */
  read?: (payload: SectionAttendancePayload) => Promise<readonly SectionAttendanceVersion[]>
}

/** The handler for bulk saves; `send` posts the body (with the mutationId) to the bulk endpoint. */
export function sectionAttendanceSaveHandler(
  send: (body: BulkSectionAttendanceDto) => Promise<SectionAttendanceAnswer>,
  { read }: SectionAttendanceHandlerOptions = {},
): SaveHandler<SectionAttendancePayload, SectionAttendanceAnswer> {
  return {
    send: (payload, mutationId) => send({ ...payload, mutationId }),
    reconcile: reconcileSectionAttendance,
    refresh: (payload, reason) => refreshSectionAttendance(payload, reason, read),
    rows: (payload) => payload.records.length,
  }
}
