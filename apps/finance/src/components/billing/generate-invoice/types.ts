/**
 * Generate invoices — shared types for One student and Batch.
 */

import type { StudentSearchResult } from '@edforge/finance-services'
import type { FeeStructure } from '@edforge/types'

// ---------------------------------------------------------------------------
// Batch selection
// ---------------------------------------------------------------------------

/** The students a batch bills: whole grades are expanded to their students. */
export interface SelectionState {
  selectedIds: Set<string>
}

export function emptySelection(): SelectionState {
  return { selectedIds: new Set<string>() }
}

// ---------------------------------------------------------------------------
// Charges
// ---------------------------------------------------------------------------

/**
 * Revenue types an ad-hoc line may declare — the backend's `adHocFeeTypeEnum`
 * (`feeTypeEnum` minus `'custom'`). There is deliberately no arrears member:
 * an invoice line credits revenue, and a previous balance is already owed on
 * the invoice that raised it. Arrears go on a statement of account.
 */
export const AD_HOC_FEE_TYPES = [
  'tuition',
  'admission',
  'exam',
  'transport',
  'library',
  'lab',
  'hostel',
  'uniform',
  'miscellaneous',
] as const

export type AdHocFeeType = (typeof AD_HOC_FEE_TYPES)[number]

/** The server accepts at most this many one-off lines per invoice. */
export const MAX_CUSTOM_LINES = 10

export interface CustomLine {
  /** Stable local ID for React keying; NOT sent to backend. */
  id: string
  name: string
  /** Raw text from the input; coerced via Number() at submit time so a
   *  half-typed value doesn't NaN-poison the totals. */
  amount: string
  /** Required by the backend — a line with no declared revenue type is 400. */
  feeType: AdHocFeeType
}

/** feeStructureId → selected marker. */
export type SelectedFeesMap = Record<string, true>

// ---------------------------------------------------------------------------
// Invoice settings (both modes)
// ---------------------------------------------------------------------------

/**
 * Stored on the invoice as typed. Kept in English so the duplicate-period
 * guard matches across operators whatever language they use; the chips show
 * translated labels.
 */
export const TERM_OPTIONS = ['First Term', 'Second Term', 'Third Term', 'Fourth Term'] as const

/** The server's limit on `billingPeriod`. */
export const BILLING_PERIOD_MAX = 50

export interface InvoiceSettings {
  academicYear: string
  billingPeriod: string
  dueDate: string // YYYY-MM-DD
  notes: string
  /** When true (the default), each issued invoice states what the student
   *  already owed and the total due. */
  includeBalanceBroughtForward: boolean
  /** Batch only: drop students whose projected total is 0. */
  skipZeroTotal: boolean
}

/** A date `days` after `from`, as YYYY-MM-DD in the operator's time zone. */
export function localDatePlus(days: number, from: Date = new Date()): string {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** The last day of `from`'s month, as YYYY-MM-DD in the operator's time zone. */
export function localEndOfMonth(from: Date = new Date()): string {
  const d = new Date(from.getFullYear(), from.getMonth() + 1, 0)
  return localDatePlus(0, d)
}

export function defaultSettings(today: Date = new Date()): InvoiceSettings {
  return {
    academicYear: '',
    billingPeriod: '',
    dueDate: localDatePlus(30, today),
    notes: '',
    includeBalanceBroughtForward: true,
    skipZeroTotal: true,
  }
}

/** The school's current academic year, else the first one listed. */
export function defaultAcademicYear(years: ReadonlyArray<{ name: string; isCurrent?: boolean }>): string {
  return (years.find(y => y.isCurrent) ?? years[0])?.name ?? ''
}

// ---------------------------------------------------------------------------
// Computed invoice projections
// ---------------------------------------------------------------------------

export interface ComputedLine {
  /** Stable React key. */
  key: string
  name: string
  feeStructureId?: string // present for fee-structure lines; absent for custom
  base: number
  total: number
  isCustom?: boolean
  /**
   * This catalog fee is replaced by the student's billing agreement, so it
   * contributes 0 to the total. Shown struck through rather than hidden, so
   * the operator can see what the agreement displaced (#465).
   */
  isSuppressed?: boolean
  /** The agreement's replacement line. */
  isAgreement?: boolean
}

/**
 * What a student's active agreement does to this batch, from bulk-preview.
 * Absent for students with no agreement, and absent entirely when the
 * preview has not loaded or the backend omitted it — in which case the
 * projection falls back to catalog pricing (#465).
 */
export interface StudentAgreementPricing {
  billingSource?: 'standard' | 'agreement' | 'mixed'
  /** Requested fee structures the agreement replaces. */
  suppressedFeeStructureIds?: string[]
  /** What replaces them. */
  agreementAmount?: number
  /** The agreement already priced this term — generation will reject it. */
  agreementBlocked?: boolean
}

export interface ComputedInvoice {
  studentId: string
  studentName: string
  gradeLevel: string
  lines: ComputedLine[]
  subtotal: number
  total: number
}

export interface ComputedBatch {
  perStudent: ComputedInvoice[]
  /** Sum of per-student totals BEFORE skipZeroTotal filtering. */
  grossTotal: number
  /** Sum AFTER skipZeroTotal filtering (if enabled). */
  billableTotal: number
  /** Students whose projected total = 0 (filtered out when skipZeroTotal:true). */
  zeroCount: number
  /** Average billable per student. 0 when no billable students. */
  avgPerStudent: number
}

export type { StudentSearchResult, FeeStructure }
