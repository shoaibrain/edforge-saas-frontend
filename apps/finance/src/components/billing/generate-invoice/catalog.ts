/**
 * The fee catalog as an operator sees it: one row per distinct fee.
 *
 * A school's catalog can hold several identical fee structures (the same
 * name, type, amount and grades, created more than once). Listing each copy
 * lets the same fee land on an invoice twice, and a fee billed with one copy
 * looks un-billed under another. Copies collapse into one row that bills a
 * single copy, chosen the same way every time, and is "billed" when any copy
 * is.
 */

import type { BilledFee, BillableFee, StudentBillableFees } from '@edforge/finance-services'
import type { FeeStructure } from '@edforge/types'

export interface CatalogFee {
  key: string
  /** The copy this row bills. */
  fee: FeeStructure
  /** Every copy's id, the billed copy included. */
  copyIds: string[]
}

const norm = (s: string | undefined) => (s ?? '').trim().toLowerCase().replace(/\s+/g, ' ')

/**
 * Two fee structures with the same key bill exactly the same thing. Unlike the
 * server's duplicate check, effective dates are not part of the key: dated
 * versions of one fee share a row, billed by the version in effect.
 */
export function catalogKey(fee: FeeStructure): string {
  return [
    fee.feeType ?? '',
    norm(fee.name),
    Number(fee.amount) || 0,
    fee.frequency ?? '',
    Number(fee.taxRate) || 0,
    fee.taxType || 'none',
    [...new Set(fee.gradeLevels ?? [])].sort().join(','),
    [...new Set(fee.enrollmentTypes ?? [])].sort().join(','),
    fee.autoApplyOnEnrollment ? 'auto' : '',
  ].join('|')
}

function inEffect(fee: FeeStructure, onDate: string): boolean {
  if (!onDate) return true
  if (fee.effectiveFrom && fee.effectiveFrom.slice(0, 10) > onDate) return false
  if (fee.effectiveTo && fee.effectiveTo.slice(0, 10) < onDate) return false
  return true
}

/** The copy to bill: in effect on the due date, then the oldest, then the lowest id. */
function preferred(a: FeeStructure, b: FeeStructure, onDate: string): FeeStructure {
  const ae = inEffect(a, onDate)
  const be = inEffect(b, onDate)
  if (ae !== be) return ae ? a : b
  const ac = a.createdAt ?? ''
  const bc = b.createdAt ?? ''
  if (ac !== bc) return ac < bc ? a : b
  return a.id <= b.id ? a : b
}

/** `fees` must already be this year's active, billable structures. */
export function collapseFees(fees: ReadonlyArray<FeeStructure>, onDate: string): CatalogFee[] {
  const byKey = new Map<string, CatalogFee>()
  for (const fee of fees) {
    const key = catalogKey(fee)
    const hit = byKey.get(key)
    if (!hit) {
      byKey.set(key, { key, fee, copyIds: [fee.id] })
    } else {
      hit.copyIds.push(fee.id)
      hit.fee = preferred(hit.fee, fee, onDate)
    }
  }
  return [...byKey.values()]
}

/** A fee's identity across edits: its first version's id. */
export function versionRootOf(feeId: string, allFees: ReadonlyArray<FeeStructure>): string {
  return allFees.find((f) => f.id === feeId)?.versionParentId ?? feeId
}

const samePeriod = (a: string | undefined, b: string) => norm(a) === norm(b)

/**
 * Where this fee is already billed to the student, by the rules the server
 * refuses on (stricter for recurring fees: a paid invoice counts too).
 * One-time: any invoice this year, cancelled included. Annual: any invoice
 * this year that is not cancelled. Monthly and quarterly: the same, for this
 * billing period.
 */
export function billedFor(
  row: CatalogFee,
  billed: ReadonlyArray<BilledFee>,
  allFees: ReadonlyArray<FeeStructure>,
  year: string,
  period: string,
): BilledFee | undefined {
  const roots = new Set(row.copyIds.map((id) => versionRootOf(id, allFees)))
  const frequency = row.fee.frequency
  return billed.find((b) => {
    if (!roots.has(versionRootOf(b.feeStructureId, allFees))) return false
    if (b.academicYear !== year) return false
    if (frequency === 'one_time') return true
    if (b.status === 'cancelled') return false
    if (frequency === 'annual') return true
    return !!period && samePeriod(b.billingPeriod, period)
  })
}

/** The server's verdict for a row: any copy it reports on. */
export function serverVerdict(row: CatalogFee, resolved: StudentBillableFees): BillableFee | undefined {
  const verdicts = resolved.fees.filter((f) => row.copyIds.includes(f.feeStructureId))
  if (verdicts.length === 0) return undefined
  return {
    feeStructureId: row.fee.id,
    applies: verdicts.some((v) => v.applies),
    notApplicableReason: verdicts.find((v) => !v.applies)?.notApplicableReason,
    billed: verdicts.find((v) => v.billed)?.billed,
    autoAppliedAtEnrollment: verdicts.some((v) => v.autoAppliedAtEnrollment),
    agreementCovered: verdicts.find((v) => v.agreementCovered)?.agreementCovered,
  }
}

/** Due this period: recurring fees, and annual ones not billed this year. Never one-time fees. */
export function isDueEachPeriod(fee: FeeStructure): boolean {
  return fee.frequency === 'monthly' || fee.frequency === 'quarterly' || fee.frequency === 'annual'
}
