/**
 * Fee groups for Bill students. The server decides whether a fee applies to
 * a student and whether it is already billed (`billable-fees`,
 * `bulk-preview?detail=lines`); this joins that answer with each fee's
 * frequency from the catalogue to say which group it sits in for the
 * period being billed. Nothing about applicability is recomputed here.
 *
 * A fee an agreement covers is grouped like any other: the server replaces it
 * with the agreement's line only when the request carries it.
 */
import type { BillableFee } from '@edforge/finance-services'
import type { FeeFrequency } from '@edforge/types'

export type PeriodKind = 'month' | 'term' | 'year'
type Cycle = 'month' | 'term' | 'once'

export type FeeGroup =
  /** Applies, matches the period's cycle, not billed: ticked by the operator. */
  | 'due'
  /** A once-a-year or once-ever fee that applies and is not billed yet. */
  | 'once'
  /** A shorter cycle inside a term or a year, offered to join the invoice. */
  | 'inside'
  /** Billed on another cycle (a term fee while billing a month). */
  | 'other_cycle'
  | 'billed'
  | 'not_applicable'

/** Quarterly fees are read as per-term until the backend has a per-term frequency. */
export function cycleOf(frequency: FeeFrequency): Cycle {
  if (frequency === 'monthly') return 'month'
  if (frequency === 'quarterly') return 'term'
  return 'once'
}

export function feeGroup(fee: BillableFee, frequency: FeeFrequency, period: PeriodKind): FeeGroup {
  if (!fee.applies) return 'not_applicable'
  if (fee.billed) return 'billed'
  const cycle = cycleOf(frequency)
  if (cycle === 'once') return 'once'
  if (cycle === period) return 'due'
  if (period === 'month') return 'other_cycle'
  return 'inside'
}

export interface GroupedFee {
  fee: BillableFee
  group: FeeGroup
}

/** Fees grouped for one student; fees missing from the catalogue (retired) are left out. */
export function groupStudentFees(fees: readonly BillableFee[], frequencyById: ReadonlyMap<string, FeeFrequency>, period: PeriodKind): GroupedFee[] {
  const out: GroupedFee[] = []
  for (const fee of fees) {
    const frequency = frequencyById.get(fee.feeStructureId)
    if (!frequency) continue
    out.push({ fee, group: feeGroup(fee, frequency, period) })
  }
  return out
}

export interface BulkStudentLines {
  studentId: string
  status?: string
  lines?: readonly { feeStructureId?: string; suppressed?: boolean }[]
}

export interface BulkReach {
  /** Fee id → students whose bill would carry it. */
  byFee: Map<string, number>
  /** Students the preview could price. */
  priced: number
  /** Students skipped as already billed for the period. */
  duplicate: number
  /** Students it could not price: listed apart, never counted in totals. */
  unavailable: string[]
}

/** Per-fee reach across many students, from `bulk-preview?detail=lines` (one call per chunk and month, merged). */
export function bulkReach(students: readonly BulkStudentLines[]): BulkReach {
  const byFee = new Map<string, number>()
  const unavailable: string[] = []
  let priced = 0
  let duplicate = 0
  for (const s of students) {
    if (s.status === 'unavailable') {
      unavailable.push(s.studentId)
      continue
    }
    if (s.status === 'duplicate') duplicate += 1
    if (s.status === 'billable' || s.status === 'agreement_blocked' || s.status === undefined) priced += 1
    const fees = new Set((s.lines ?? []).filter((l) => l.feeStructureId && !l.suppressed).map((l) => l.feeStructureId as string))
    for (const id of fees) byFee.set(id, (byFee.get(id) ?? 0) + 1)
  }
  return { byFee, priced, duplicate, unavailable }
}

/** Splits ids into chunks the bulk preview accepts (at most 500 students per call). */
export function chunkIds(ids: readonly string[], size = 500): string[][] {
  const out: string[][] = []
  for (let i = 0; i < ids.length; i += size) out.push(ids.slice(i, i + size))
  return out
}
