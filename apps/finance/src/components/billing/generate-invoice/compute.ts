/**
 * Generate invoices — batch invoice math.
 *
 * Pure functions over already-resolved students + selected fees +
 * customLines. Used by the batch Check (per-grade totals and the per-student
 * rows) and the skipZeroTotal projection, which matches the server's
 * pre-filter so the count shown and the count generated agree.
 *
 * NO discounts: the backend's bulkGenerateInvoiceSchema carries no discounts
 * field, so batch invoices always bill full price. Discounts are only
 * supported on One student — the projection here must match what the
 * server actually bills.
 *
 * Phase 1 simplifications (lift in Phase 2):
 *   - No per-grade fee bands. Today's FeeStructure has flat `amount`; the
 *     prototype's perGrade ranges don't exist server-side yet.
 *   - No fee-scope rules (transportOnly / boardersOnly / newAdmissionOnly).
 *     Coverage is determined by gradeLevels match alone.
 */

import type {
  ComputedInvoice,
  ComputedBatch,
  ComputedLine,
  CustomLine,
  AdHocFeeType,
  FeeStructure,
  SelectedFeesMap,
  StudentAgreementPricing,
  StudentSearchResult,
} from './types'

/**
 * Does this fee apply to this student? Phase 1: gradeLevels match only.
 * Empty gradeLevels[] on the fee structure means "applies to all grades".
 *
 * A student whose grade is unknown gets every fee, as the server bills them
 * (`fee-applicability.ts` `feeAppliesToGrade`): dropping a fee on that basis
 * would under-bill without telling anyone.
 */
export function feeApplies(
  fee: Pick<FeeStructure, 'gradeLevels'>,
  student: Pick<StudentSearchResult, 'currentGradeLevel'>,
): boolean {
  if (!student.currentGradeLevel) return true
  if (!fee.gradeLevels || fee.gradeLevels.length === 0) return true
  return fee.gradeLevels.includes(student.currentGradeLevel)
}

/**
 * Does this fee belong to the academic year being billed? The configuration
 * form writes both the year's id and its name onto a fee structure; older rows
 * may carry only one, so either matching is enough.
 */
export function feeInYear(
  fee: Pick<FeeStructure, 'academicYear' | 'academicYearId'>,
  year: { id?: string; name: string },
): boolean {
  if (year.id && fee.academicYearId === year.id) return true
  return !!year.name && fee.academicYear === year.name
}

/**
 * May this fee be offered for billing in this year at all? The server checks
 * neither, so the pickers are the only guard against billing a deactivated
 * or other-year structure.
 */
export function isBillableFee(
  fee: Pick<FeeStructure, 'isActive' | 'academicYear' | 'academicYearId'>,
  year: { id?: string; name: string },
): boolean {
  return fee.isActive !== false && feeInYear(fee, year)
}

/**
 * Count how many of the selected students each fee actually applies to.
 * Drives the batch charges table's "Applies to" column.
 */
export function coverageOf(
  fee: FeeStructure,
  students: ReadonlyArray<StudentSearchResult>,
): number {
  let n = 0
  for (const s of students) {
    if (feeApplies(fee, s)) n++
  }
  return n
}

/**
 * A line's tax exactly as the server bills it (`invoices.service.ts`): tax on
 * the amount after discount, `Math.round(amount × rate) / 100`, then the line
 * rounded to cents. Agreement and one-off lines carry no tax.
 */
export function lineTax(afterDiscount: number, taxRate: number): number {
  if (afterDiscount <= 0 || !taxRate) return 0
  return Math.round(Math.round(afterDiscount * taxRate) / 100 * 100) / 100
}

export function lineTotalWithTax(afterDiscount: number, taxRate: number): number {
  return Math.round((afterDiscount + lineTax(afterDiscount, taxRate)) * 100) / 100
}

/**
 * Project ONE student's invoice. Returns the line breakdown + totals so the
 * Check's student rows can render them and the skipZeroTotal projection can
 * compare totals to 0.
 *
 * Custom lines are added regardless of fee applicability — they're
 * operator-supplied "applies to everyone" line items by definition.
 */
export function computeStudentInvoice(
  student: StudentSearchResult,
  fees: ReadonlyArray<FeeStructure>,
  selectedFees: SelectedFeesMap,
  customLines: ReadonlyArray<CustomLine>,
  agreement?: StudentAgreementPricing,
): ComputedInvoice {
  const lines: ComputedLine[] = []
  let subtotal = 0

  // #465 — an active agreement replaces the catalog fees it covers. Without
  // this the wizard previewed agreement-covered students at catalog rates:
  // a family on a NPR 20,000 agreement showed NPR 33,000, and the operator
  // confirmed a number that would never be billed. `suppressedFeeStructureIds`
  // and `agreementAmount` come from bulk-preview, which derives them from the
  // same code the generate path bills with.
  const suppressed = new Set(agreement?.suppressedFeeStructureIds ?? [])

  for (const fee of fees) {
    if (!selectedFees[fee.id]) continue
    if (!feeApplies(fee, student)) continue
    const base = Number(fee.amount) || 0
    if (suppressed.has(fee.id)) {
      // Kept visible, contributing nothing — the operator should see what
      // the agreement displaced rather than wonder where the fee went.
      lines.push({
        key: fee.id,
        name: fee.name,
        feeStructureId: fee.id,
        base,
        total: 0,
        isSuppressed: true,
      })
      continue
    }
    const total = lineTotalWithTax(base, Number(fee.taxRate) || 0)
    lines.push({
      key: fee.id,
      name: fee.name,
      feeStructureId: fee.id,
      base,
      total,
    })
    subtotal += total
  }

  const agreementAmount = Number(agreement?.agreementAmount) || 0
  if (suppressed.size > 0 && agreementAmount > 0) {
    lines.push({
      // Renderers label this from `isAgreement`; this module stays free of
      // i18n, and an untranslated key can never reach the screen.
      key: `agreement-${student.studentId}`,
      name: '',
      base: agreementAmount,
      total: agreementAmount,
      isAgreement: true,
    })
    subtotal += agreementAmount
  }

  for (const cli of customLines) {
    const amt = Number(cli.amount)
    if (!cli.name && !amt) continue
    if (Number.isNaN(amt)) continue
    if (amt < 0) continue
    // Unnamed lines keep name '' here — renderers apply the t()'d fallback.
    lines.push({
      key: cli.id,
      name: cli.name,
      base: amt,
      total: amt,
      isCustom: true,
    })
    subtotal += amt
  }

  return {
    studentId: student.studentId,
    studentName: student.fullName,
    gradeLevel: student.currentGradeLevel,
    lines,
    subtotal,
    total: subtotal,
  }
}

/**
 * Project every selected student → roll up to a batch summary.
 *
 * When `skipZeroTotal` is true, students whose total = 0 are excluded
 * from `billableTotal` and `avgPerStudent`; `zeroCount` exposes how many
 * — so the Check can say how many zero-total students are skipped.
 */
export function computeBatch(
  students: ReadonlyArray<StudentSearchResult>,
  fees: ReadonlyArray<FeeStructure>,
  selectedFees: SelectedFeesMap,
  customLines: ReadonlyArray<CustomLine>,
  options: {
    skipZeroTotal?: boolean
    /** studentId → agreement projection from bulk-preview (#465). */
    agreements?: Readonly<Record<string, StudentAgreementPricing>>
  } = {},
): ComputedBatch {
  const perStudent = students.map(s =>
    computeStudentInvoice(s, fees, selectedFees, customLines, options.agreements?.[s.studentId]),
  )
  let grossTotal = 0
  let billableTotal = 0
  let zeroCount = 0
  let billableCount = 0
  for (const inv of perStudent) {
    grossTotal += inv.total
    if (inv.total === 0) {
      zeroCount++
      if (options.skipZeroTotal) continue
    }
    billableTotal += inv.total
    billableCount++
  }
  return {
    perStudent,
    grossTotal,
    billableTotal,
    zeroCount,
    avgPerStudent: billableCount > 0 ? billableTotal / billableCount : 0,
  }
}

/**
 * Normalise the operator's CustomLine[] (string amount, optional name) into
 * the BE-expected shape (number amount, required name, empty-rows dropped).
 * Backend caps at 10 entries; we mirror that here as defense-in-depth.
 * `fallbackName` is the t()'d label for lines the operator left unnamed
 * (customLineItemSchema requires name 1..120).
 */
export function resolveCustomLineItems(
  customLines: ReadonlyArray<CustomLine>,
  fallbackName: string,
): Array<{ name: string; amount: number; feeType: AdHocFeeType }> {
  const out: Array<{ name: string; amount: number; feeType: AdHocFeeType }> = []
  for (const cli of customLines) {
    const amt = Number(cli.amount)
    if (Number.isNaN(amt) || amt < 0) continue
    if (!cli.name && amt === 0) continue
    out.push({
      name: cli.name || fallbackName,
      amount: amt,
      // Defaulted on creation, so this is always set; `?? 'miscellaneous'`
      // only covers state rehydrated from before the field existed.
      feeType: cli.feeType ?? 'miscellaneous',
    })
    if (out.length >= 10) break
  }
  return out
}
