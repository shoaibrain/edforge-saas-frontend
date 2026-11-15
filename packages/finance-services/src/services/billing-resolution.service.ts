/**
 * What the server will bill: the fees that apply to one student, and a dry
 * run of an invoice. Both use the same rules as generating the invoice
 * (grade, enrollment type, agreements, sibling discounts, VAT, duplicates),
 * so the page shows the bill instead of re-deriving it.
 *
 * A backend without these routes answers 404, or 403 "Missing Authentication
 * Token" when API Gateway has no such route; both read as `null` so the page
 * can fall back to its own projection.
 */

import { apiGet, apiPost } from '@edforge/api-client'
import type { GenerateInvoiceDto } from '@edforge/types'

export interface BillableFee {
  feeStructureId: string
  applies: boolean
  notApplicableReason?: 'grade' | 'enrollment_type'
  /** Already on one of the student's invoices, by the server's own duplicate guards. */
  billed?: { invoiceId: string; invoiceNumber: string; billingPeriod?: string; status: string }
  /** Billed automatically when the student enrolls. */
  autoAppliedAtEnrollment: boolean
  agreementCovered?: { agreementId: string }
}

export interface StudentBillableFees {
  /** Null when academics could not place the student. */
  gradeLevel?: string | null
  /** Null when the student has no enrollment that year, or no fee depends on it. */
  enrollmentType?: string | null
  fees: BillableFee[]
}

export interface InvoicePreviewLine {
  feeStructureId?: string
  kind: 'fee' | 'agreement' | 'one_off'
  name: string
  amount: number
  discount: number
  discountSource?: 'manual' | 'sibling_rule'
  taxAmount: number
  total: number
  /** A catalog fee an agreement replaces: shown, billed at 0. */
  suppressed?: boolean
}

export interface InvoicePreviewBlocker {
  code:
    | 'DUPLICATE_PERIOD'
    | 'DUPLICATE_ONE_TIME'
    | 'AGREEMENT_ACTIVE'
    | 'NOT_APPLICABLE'
    | 'DISCOUNT_EXCEEDS_LINE'
    /** FIN-AG.8 — a live agreement invoice already bills the fee this term. */
    | 'FEE_PRICED_BY_AGREEMENT'
  message: string
  invoiceId?: string
  invoiceNumber?: string
  feeStructureIds?: string[]
}

export interface InvoicePreview {
  lines: InvoicePreviewLine[]
  subtotal: number
  discountTotal: number
  taxTotal: number
  total: number
  balanceBroughtForward?: number
  blockers: InvoicePreviewBlocker[]
  /** Things the operator should know that do not stop the invoice. Absent when there are none. */
  notices?: InvoicePreviewNotice[]
}

export interface InvoicePreviewNotice {
  /** ALREADY_PRICED_BY_AGREEMENT (FIN-AG.5): covered fees the agreement already billed were left out. */
  code: 'JOIN_DATE_UNVERIFIED' | 'ALREADY_PRICED_BY_AGREEMENT'
  message: string
  feeStructureIds?: string[]
}

/** True when the server has no such route yet (an older backend). */
export function isUnsupportedRoute(err: unknown): boolean {
  const response = (err as { response?: { status?: number; data?: { message?: unknown } } })?.response
  if (!response) return false
  if (response.status === 404) return true
  return (
    response.status === 403
    && typeof response.data?.message === 'string'
    && response.data.message.includes('Missing Authentication Token')
  )
}

export async function getStudentBillableFees(
  schoolId: string,
  studentId: string,
  params: { academicYear: string; billingPeriod?: string },
): Promise<StudentBillableFees | null> {
  try {
    const result = await apiGet<StudentBillableFees>(
      `/finance/schools/${schoolId}/students/${studentId}/billable-fees`,
      {
        academicYear: params.academicYear,
        ...(params.billingPeriod ? { billingPeriod: params.billingPeriod } : {}),
      },
    )
    // Anything without a fee list is not this route's answer.
    return Array.isArray(result?.fees) ? result : null
  } catch (err) {
    if (isUnsupportedRoute(err)) return null
    throw err
  }
}

export async function previewInvoice(
  schoolId: string,
  dto: GenerateInvoiceDto & { overrideAgreement?: boolean },
): Promise<InvoicePreview | null> {
  try {
    const result = await apiPost<InvoicePreview, GenerateInvoiceDto & { overrideAgreement?: boolean }>(
      `/finance/schools/${schoolId}/invoices/preview`,
      dto,
      // An older API answers 403 "Missing Authentication Token"; that is a
      // fallback, not an access problem to toast about.
      { meta: { gracefulDegradation: true } },
    )
    return Array.isArray(result?.lines) ? { ...result, blockers: result.blockers ?? [] } : null
  } catch (err) {
    if (isUnsupportedRoute(err)) return null
    throw err
  }
}
