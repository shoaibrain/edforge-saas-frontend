/**
 * The opt-in fees a student can be given (S3-14, W2-D3 part 3), one rule for
 * the account page and the phone. The school's catalog can hold copies of the
 * same fee; the choice lists one row per distinct fee (`collapseFees`, the
 * copy in effect today), never a fee that has ended, and never a fee the
 * student already has under any of its copies. A change offers only fees of
 * the same kind as the one it replaces.
 */
import type { FeeStructure } from '@edforge/types'
import { collapseFees } from '../generate-invoice/catalog'

export interface OptionalFeeChoice {
  fee: FeeStructure
  /** Every copy's id, the listed copy included. */
  copyIds: string[]
}

const ended = (fee: FeeStructure, today: string) => !!fee.effectiveTo && !!today && fee.effectiveTo.slice(0, 10) < today

/** One row per distinct active opt-in fee that has not ended. */
export function optInCatalog(fees: readonly FeeStructure[], today: string): OptionalFeeChoice[] {
  const optIn = fees.filter((f) => f.isActive && f.assignmentMode === 'opt_in')
  return collapseFees(optIn, today)
    .filter((row) => !ended(row.fee, today))
    .map((row) => ({ fee: row.fee, copyIds: row.copyIds }))
}

/**
 * The fees offered to add (no `fromFeeId`) or to change to (`fromFeeId`, the
 * assigned fee being replaced): never one the student already has, by any copy.
 */
export function optionalFeeChoices(
  fees: readonly FeeStructure[],
  assignedIds: ReadonlySet<string>,
  today: string,
  fromFeeId?: string,
): FeeStructure[] {
  const kind = fromFeeId ? fees.find((f) => f.id === fromFeeId)?.feeType : undefined
  if (fromFeeId && !kind) return []
  return optInCatalog(fees, today)
    .filter((row) => !row.copyIds.some((id) => assignedIds.has(id)))
    .filter((row) => !kind || row.fee.feeType === kind)
    .map((row) => row.fee)
}
