/**
 * Bulk StudentSectionAttendanceEvent saves through the shared queue
 * (edforge#1659, #1669). The server answers a bulk save with one outcome per
 * row (`outcomes`, @aibrains/shared-types `section-attendance.schema.ts`):
 *
 * - created / updated / cleared / unchanged (also `replayed: true`): on the server, done;
 * - failed, or a row the answer leaves out: not known to be saved, sent again
 *   unchanged under the same mutationId (the server keys a replay per student);
 * - conflict / refused (stale version, held by another section, section
 *   closed, not on the roster, `IDEMPOTENCY_CONFLICT`): parked for the person.
 *
 * An older answer without `outcomes` lists failed rows in `errors`; those go again.
 */
import type { BulkSectionAttendanceDto, BulkSectionAttendanceResponseDto } from '@aibrains/shared-types'
import type { Reconciled, SaveHandler } from './queue'

export const SECTION_ATTENDANCE_KIND = 'StudentSectionAttendanceEvent'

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
              rows: sorted.parked.map((o) => ({ id: o.studentId, code: o.code })),
            },
          }
        : null,
  }
}

/** The handler for bulk saves; `send` posts the body (with the mutationId) to the bulk endpoint. */
export function sectionAttendanceSaveHandler(
  send: (body: BulkSectionAttendanceDto) => Promise<SectionAttendanceAnswer>,
): SaveHandler<SectionAttendancePayload, SectionAttendanceAnswer> {
  return {
    send: (payload, mutationId) => send({ ...payload, mutationId }),
    reconcile: reconcileSectionAttendance,
    rows: (payload) => payload.records.length,
  }
}
