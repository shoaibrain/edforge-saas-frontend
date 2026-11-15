/**
 * Generate invoices — request bodies and totals. Pure: the page passes the
 * operator's choices in and posts what comes out.
 */

import type { FeeStructure, GenerateInvoiceDto } from '@edforge/types'
import type { BulkGenerateInvoiceDto, BulkPreviewResponse } from '@edforge/finance-services'
import { computeBatch, lineTax, resolveCustomLineItems } from './compute'
import { parseAmountInput, roundMoney } from '../../../utils/amount'
import type {
  ComputedInvoice,
  CustomLine,
  InvoiceSettings,
  SelectedFeesMap,
  StudentAgreementPricing,
  StudentSearchResult,
} from './types'

const round2 = roundMoney

/** A typed amount as a number: blank, partial or invalid text counts as 0. */
export function parseMoney(raw: string | undefined): number {
  return Math.max(0, parseAmountInput(raw))
}

// ---------------------------------------------------------------------------
// One student
// ---------------------------------------------------------------------------

export interface SingleTotals {
  feeCount: number
  feesSubtotal: number
  discountTotal: number
  taxTotal: number
  oneOffCount: number
  oneOffSubtotal: number
  total: number
  /** Fee ids whose discount is larger than the fee. */
  overDiscounted: string[]
}

/**
 * What the invoice will come to, line by line as the server bills it: a
 * discount comes off the fee before tax (`InvoiceLineItem.taxAmount`).
 */
export function singleInvoiceTotals(
  fees: ReadonlyArray<Pick<FeeStructure, 'id' | 'amount' | 'taxRate'>>,
  discounts: Readonly<Record<string, string>>,
  customLines: ReadonlyArray<CustomLine>,
  fallbackName: string,
): SingleTotals {
  let feesSubtotal = 0
  let discountTotal = 0
  let taxTotal = 0
  const overDiscounted: string[] = []
  for (const fee of fees) {
    const base = Number(fee.amount) || 0
    const asked = parseMoney(discounts[fee.id])
    if (asked > base) overDiscounted.push(fee.id)
    const discount = Math.min(asked, base)
    feesSubtotal += base
    discountTotal += discount
    taxTotal += lineTax(base - discount, Number(fee.taxRate) || 0)
  }
  const oneOffs = resolveCustomLineItems(customLines, fallbackName)
  const oneOffSubtotal = oneOffs.reduce((sum, line) => sum + line.amount, 0)
  return {
    feeCount: fees.length,
    feesSubtotal: round2(feesSubtotal),
    discountTotal: round2(discountTotal),
    taxTotal: round2(taxTotal),
    oneOffCount: oneOffs.length,
    oneOffSubtotal: round2(oneOffSubtotal),
    total: round2(feesSubtotal - discountTotal + taxTotal + oneOffSubtotal),
    overDiscounted,
  }
}

export function buildSingleDto(input: {
  studentId: string
  /** Sent so the server enforces the same fee rules the picker showed. */
  gradeLevel?: string
  feeStructureIds: string[]
  discounts: Readonly<Record<string, string>>
  /** Why, per fee id; printed with the discount. */
  discountReasons?: Readonly<Record<string, string>>
  customLines: ReadonlyArray<CustomLine>
  settings: InvoiceSettings
  issue: boolean
  fallbackName: string
}): GenerateInvoiceDto {
  const { settings } = input
  const discounts = input.feeStructureIds
    .map((feeStructureId) => {
      const reason = input.discountReasons?.[feeStructureId]?.trim()
      return { feeStructureId, amount: parseMoney(input.discounts[feeStructureId]), ...(reason ? { reason } : {}) }
    })
    .filter((d) => d.amount > 0)
  const customLineItems = resolveCustomLineItems(input.customLines, input.fallbackName)
  const notes = settings.notes.trim()
  return {
    studentId: input.studentId,
    ...(input.gradeLevel ? { gradeLevel: input.gradeLevel } : {}),
    feeStructureIds: input.feeStructureIds,
    academicYear: settings.academicYear,
    billingPeriod: settings.billingPeriod.trim(),
    dueDate: settings.dueDate,
    ...(notes ? { notes } : {}),
    ...(discounts.length > 0 ? { discounts } : {}),
    ...(customLineItems.length > 0 ? { customLineItems } : {}),
    ...(input.issue ? { autoIssue: true } : {}),
    // On by default server-side; sent only to turn it off.
    ...(settings.includeBalanceBroughtForward ? {} : { includeBalanceBroughtForward: false }),
  }
}

// ---------------------------------------------------------------------------
// Batch
// ---------------------------------------------------------------------------

export type BatchTarget =
  | { kind: 'grades'; gradeLevels: string[] }
  | { kind: 'students'; studentIds: string[] }

export function buildBatchDto(input: {
  target: BatchTarget
  feeStructureIds: string[]
  customLines: ReadonlyArray<CustomLine>
  settings: InvoiceSettings
  fallbackName: string
}): BulkGenerateInvoiceDto {
  const { settings, target } = input
  const customLineItems = resolveCustomLineItems(input.customLines, input.fallbackName)
  const notes = settings.notes.trim()
  return {
    ...(target.kind === 'grades'
      ? { selectionMode: 'grades' as const, gradeLevels: target.gradeLevels }
      : { selectionMode: 'students' as const, studentIds: target.studentIds }),
    feeStructureIds: input.feeStructureIds,
    academicYear: settings.academicYear,
    billingPeriod: settings.billingPeriod.trim(),
    dueDate: settings.dueDate,
    ...(notes ? { notes } : {}),
    ...(customLineItems.length > 0 ? { customLineItems } : {}),
    // On by default server-side; sent only to turn it off.
    ...(settings.includeBalanceBroughtForward ? {} : { includeBalanceBroughtForward: false }),
  }
}

export type CheckedStudent = ComputedInvoice & {
  agreement?: StudentAgreementPricing
  /**
   * Why the server will not bill this student; absent when it will.
   * `unchecked`: the server could not check them, and the run will try again.
   */
  excluded?: 'agreement_blocked' | 'duplicate' | 'no_fee' | 'unchecked'
  /** The invoice that already bills this student for the period. */
  billedOn?: { invoiceId: string; invoiceNumber: string }
  /** The server bills this student, but the page's list of the grade doesn't have them. */
  offRoster?: boolean
  /** ALREADY_PRICED_BY_AGREEMENT: covered fees the agreement already billed are left out. */
  alreadyPricedByAgreement?: boolean
  /** FEE_PRICED_BY_AGREEMENT: an agreement invoice already bills a requested fee this term. */
  feePricedByAgreement?: { invoiceId?: string; invoiceNumber?: string }
}

export interface GradeCheck {
  grade: string
  /** Students this page counted for the grade. */
  rosterCount: number
  /** Students the server resolved for the grade, once previewed. */
  serverCount?: number
  invoices: number
  duplicates: number
  /** The server named who the duplicates are (each is on a student row). */
  duplicatesNamed: boolean
  agreementPriced: number
  agreementBlocked: number
  noFee: number
  /** Students the server could not check; outside `invoices` and `total`. */
  unchecked: number
  total: number
  /** The amount every standard student in the grade is billed, when they all match. */
  eachAmount?: number
  students: CheckedStudent[]
}

export interface BatchCheck {
  grades: GradeCheck[]
  students: number
  invoices: number
  duplicates: number
  agreementPriced: number
  /** Agreement-blocked and no-fee students together. */
  nothingToBill: number
  total: number
  average: number
}

/**
 * The batch as the server will bill it, grade by grade.
 *
 * Duplicates are named when the server lists them (shoaibrain/edforge#537).
 * An older server reports only a count per preview, so that many are taken
 * off the grade's standard (non-agreement) students: in a grade those all
 * bill the same fees, so the count and the total stay exact without guessing
 * who was billed.
 *
 * `agreementBlocked` is per student and authoritative (#465). The
 * no-applicable-fee skip (shoaibrain/edforge#477) is reported only as a
 * count, so the students come from the client's own projection and the
 * server's count gates it: against a backend that skips none, nobody is
 * excluded on that basis.
 */
export function summarizeBatchCheck(
  groups: ReadonlyArray<{ grade: string; students: ReadonlyArray<StudentSearchResult>; preview?: BulkPreviewResponse }>,
  fees: ReadonlyArray<FeeStructure>,
  selectedFees: SelectedFeesMap,
  customLines: ReadonlyArray<CustomLine>,
): BatchCheck {
  const grades: GradeCheck[] = groups.map(({ grade, students, preview }) => {
    const agreements: Record<string, StudentAgreementPricing> = {}
    for (const row of preview?.students ?? []) {
      if (row.suppressedFeeStructureIds?.length || row.agreementAmount || row.agreementBlocked) {
        agreements[row.studentId] = {
          billingSource: row.billingSource,
          suppressedFeeStructureIds: row.suppressedFeeStructureIds,
          agreementAmount: row.agreementAmount,
          agreementBlocked: row.agreementBlocked,
        }
      }
    }
    const batch = computeBatch(students, fees, selectedFees, customLines, { agreements })
    const serverSkipsNoFee = (preview?.noApplicableFeesCount ?? 0) > 0
    const named = preview?.duplicates
      ? new Map(preview.duplicates.map((d) => [d.studentId, { invoiceId: d.invoiceId, invoiceNumber: d.invoiceNumber }]))
      : null
    const checked: CheckedStudent[] = batch.perStudent.map((inv) => {
      const agreement = agreements[inv.studentId]
      const billedOn = named?.get(inv.studentId)
      let excluded: CheckedStudent['excluded']
      if (agreement?.agreementBlocked) excluded = 'agreement_blocked'
      else if (billedOn) excluded = 'duplicate'
      else if (serverSkipsNoFee && !inv.lines.some((l) => l.feeStructureId)) excluded = 'no_fee'
      return { ...inv, agreement, ...(excluded ? { excluded } : {}), ...(billedOn ? { billedOn } : {}) }
    })

    const billable = checked.filter((s) => !s.excluded)
    const standard = billable.filter((s) => !s.agreement)
    const unnamedDuplicates = named ? 0 : Math.min(preview?.duplicateCount ?? 0, standard.length)
    const duplicates = named ? checked.filter((s) => s.excluded === 'duplicate').length : unnamedDuplicates
    const standardTotals = new Set(standard.map((s) => s.total))
    const eachAmount = standardTotals.size === 1 ? [...standardTotals][0] : undefined
    const duplicateTotal = standard
      .slice(standard.length - unnamedDuplicates)
      .reduce((sum, s) => sum + s.total, 0)
    const total = billable.reduce((sum, s) => sum + s.total, 0) - duplicateTotal

    return {
      grade,
      rosterCount: students.length,
      serverCount: preview?.studentCount,
      invoices: billable.length - unnamedDuplicates,
      duplicates,
      duplicatesNamed: !!named,
      agreementPriced: billable.filter((s) => s.agreement).length,
      agreementBlocked: checked.filter((s) => s.excluded === 'agreement_blocked').length,
      noFee: checked.filter((s) => s.excluded === 'no_fee').length,
      unchecked: 0,
      total: round2(total),
      eachAmount,
      students: checked,
    }
  })

  return combineGrades(grades)
}

/** The batch from its grades. */
export function combineGrades(grades: GradeCheck[]): BatchCheck {
  const sum = (pick: (g: GradeCheck) => number) => grades.reduce((n, g) => n + pick(g), 0)
  const invoices = sum((g) => g.invoices)
  const total = round2(sum((g) => g.total))
  return {
    grades,
    students: sum((g) => g.serverCount ?? g.rosterCount),
    invoices,
    duplicates: sum((g) => g.duplicates),
    agreementPriced: sum((g) => g.agreementPriced),
    nothingToBill: sum((g) => g.agreementBlocked + g.noFee),
    total,
    average: invoices > 0 ? round2(total / invoices) : 0,
  }
}

interface CheckGroup {
  grade: string
  /** The page's own list of the grade, when it has one. */
  students: ReadonlyArray<StudentSearchResult>
  /** How many students the page counts in the grade; the list's length by default. */
  rosterCount?: number
  preview?: BulkPreviewResponse
}

/**
 * The batch exactly as the server will bill it, from bulk-preview's
 * per-student lines (`detail=lines`). `null` when a preview did not carry
 * them (an older backend): the caller falls back to `summarizeBatchCheck`.
 */
export function summarizeServerCheck(groups: ReadonlyArray<CheckGroup>): BatchCheck | null {
  if (groups.length === 0) return null
  const grades = groups.map(serverGradeCheck)
  return grades.every((g): g is GradeCheck => g !== null) ? combineGrades(grades) : null
}

/**
 * One grade as the server will bill it; `null` when its preview has no
 * per-student lines (an older backend, or a grade over the server's limit).
 */
export function serverGradeCheck({ grade, students, rosterCount, preview }: CheckGroup): GradeCheck | null {
  if (!preview?.students?.every((row) => row.status !== undefined)) return null
  const names = new Map(students.map((s) => [s.studentId, s.fullName]))
  const checked: CheckedStudent[] = preview.students.map((row) => {
    const lines = (row.lines ?? []).map((l, i) => ({
      key: `${row.studentId}-${i}`,
      name: l.name,
      feeStructureId: l.kind === 'fee' ? l.feeStructureId : undefined,
      base: l.amount,
      total: l.total,
      isCustom: l.kind === 'one_off',
      isAgreement: l.kind === 'agreement',
      isSuppressed: !!l.suppressed,
    }))
    const total = Number(row.total) || 0
    const pricedBy = row.blockers?.find((b) => b.code === 'FEE_PRICED_BY_AGREEMENT')
    const excluded: CheckedStudent['excluded'] =
      row.status === 'duplicate'
        ? 'duplicate'
        : row.status === 'agreement_blocked'
          ? 'agreement_blocked'
          : row.status === 'no_applicable_fees' || row.status === 'zero_total'
            ? 'no_fee'
            : row.status === 'unavailable'
              ? 'unchecked'
              : undefined
    return {
      studentId: row.studentId,
      // Empty when neither the server nor the page can name them.
      studentName: row.studentName ?? names.get(row.studentId) ?? '',
      gradeLevel: grade,
      lines,
      subtotal: total,
      total,
      ...(row.billingSource && row.billingSource !== 'standard'
        ? { agreement: { billingSource: row.billingSource, agreementAmount: row.agreementAmount } }
        : {}),
      ...(excluded ? { excluded } : {}),
      ...(row.duplicateInvoice ? { billedOn: row.duplicateInvoice } : {}),
      ...(students.length > 0 && !names.has(row.studentId) ? { offRoster: true } : {}),
      ...(row.notices?.some((n) => n.code === 'ALREADY_PRICED_BY_AGREEMENT') ? { alreadyPricedByAgreement: true } : {}),
      ...(pricedBy ? { feePricedByAgreement: { invoiceId: pricedBy.invoiceId, invoiceNumber: pricedBy.invoiceNumber } } : {}),
    }
  })
  const billable = checked.filter((s) => !s.excluded)
  const standardTotals = new Set(billable.filter((s) => !s.agreement).map((s) => s.total))
  return {
    grade,
    rosterCount: rosterCount ?? students.length,
    serverCount: preview.studentCount,
    invoices: billable.length,
    duplicates: checked.filter((s) => s.excluded === 'duplicate').length,
    duplicatesNamed: true,
    agreementPriced: billable.filter((s) => s.agreement).length,
    agreementBlocked: checked.filter((s) => s.excluded === 'agreement_blocked').length,
    noFee: checked.filter((s) => s.excluded === 'no_fee').length,
    unchecked: checked.filter((s) => s.excluded === 'unchecked').length,
    total: round2(billable.reduce((sum, s) => sum + s.total, 0)),
    eachAmount: standardTotals.size === 1 ? [...standardTotals][0] : undefined,
    students: checked,
  }
}
