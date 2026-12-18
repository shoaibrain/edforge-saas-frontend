/**
 * Fee setup read as the accountant thinks of it: a class, then its fees, each
 * with how often and how much (review screen "Fee setup"). The year's catalog
 * (versions and copies folded, catalogEntries) is the source; test records
 * never show, retired fees only when asked for.
 */
import type { DiscountRule, FeeStructure } from '@edforge/types'
import { roundMoney } from '../../../utils/amount'
import { appliesToGrade, perBill, type CatalogEntry } from '../../../lib/finance'
import { kindOf } from '../discount-rules/discount-rule-model'

const RHYTHM_ORDER: Record<FeeStructure['frequency'], number> = { monthly: 0, quarterly: 1, annual: 2, one_time: 3 }

export type FeeWho = 'everyone' | 'chosen' | 'new' | 'returning' | 'some'

/** Who a fee is billed to: everyone in its classes, the students assigned to it, new or returning students, or some kinds of enrolment. */
export function whoPays(fee: Pick<FeeStructure, 'assignmentMode' | 'enrollmentTypes'>): FeeWho {
  if (fee.assignmentMode === 'opt_in') return 'chosen'
  const kinds = fee.enrollmentTypes ?? []
  if (kinds.length === 0) return 'everyone'
  if (kinds.every((k) => k === 'new_admission')) return 'new'
  return kinds.every((k) => k === 'returning' || k === 're_enrollment') ? 'returning' : 'some'
}

function live(e: CatalogEntry): boolean {
  return e.standing !== 'test' && e.standing !== 'retired'
}

/** A class's fees: the ones billed most often first, tuition leading each rhythm, then by name. */
export function classFees(entries: readonly CatalogEntry[], grade: string, retired = false): CatalogEntry[] {
  return entries
    .filter((e) => (retired ? e.standing === 'retired' : live(e)) && appliesToGrade(e.fee, grade))
    .sort(
      (a, b) =>
        RHYTHM_ORDER[a.fee.frequency] - RHYTHM_ORDER[b.fee.frequency] ||
        Number(b.fee.feeType === 'tuition') - Number(a.fee.feeType === 'tuition') ||
        a.fee.name.localeCompare(b.fee.name),
    )
}

/** What one class's tuition comes to on a monthly bill (0 when no monthly tuition is set). */
export function monthlyTuition(entries: readonly CatalogEntry[], grade: string): number {
  return roundMoney(
    entries
      .filter((e) => live(e) && e.fee.feeType === 'tuition' && e.fee.frequency === 'monthly' && appliesToGrade(e.fee, grade))
      .reduce((n, e) => n + perBill(e.fee), 0),
  )
}

/** What most families of a class see on a monthly bill: every monthly fee billed to everyone in it. */
export function monthlyForMost(entries: readonly CatalogEntry[], grade: string): number {
  return roundMoney(
    entries
      .filter((e) => live(e) && e.fee.frequency === 'monthly' && whoPays(e.fee) === 'everyone' && appliesToGrade(e.fee, grade))
      .reduce((n, e) => n + perBill(e.fee), 0),
  )
}

/** Discounts that apply on their own (a sibling rule needs nobody to grant it) and ones granted to named students. */
export function discountGroups(rules: readonly DiscountRule[]): { automatic: DiscountRule[]; granted: DiscountRule[] } {
  const byName = (a: DiscountRule, b: DiscountRule) => b.priority - a.priority || a.name.localeCompare(b.name)
  return {
    automatic: rules.filter((r) => kindOf(r) === 'sibling').sort(byName),
    granted: rules.filter((r) => kindOf(r) !== 'sibling').sort(byName),
  }
}
