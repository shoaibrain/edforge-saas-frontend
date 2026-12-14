/**
 * Finance read views and actions from edforge#1768 (the accountant's reports, the agreement end and
 * the cashier drawer). Each rides an existing route with `view`, `by` or `action`: a server without
 * it ignores the parameter and answers the ordinary body, so callers send these only with
 * finS6Contracts on (see @edforge/config/finance-flags).
 */

import { apiGet, apiPost } from '@edforge/api-client'
import type { AgreementsSummary, CloseDrawerDto, DrawerClose, FeeCleanupReportResponse, PossibleDuplicate } from '@aibrains/shared-types'
import type { EndAgreementDto, EndAgreementResult, FeeStructure } from '@edforge/types'

export interface AccountFamily {
  familyId: string
  name: string
  owed: number
  members: Array<{ studentId: string; name: string; gradeLevel?: string; owed: number }>
}

/** `GET …/student-accounts?view=families`: pages of families with a member that has an account. */
export async function getAccountFamilies(
  schoolId: string,
  params: { limit?: number; cursor?: string },
): Promise<{ items: AccountFamily[]; hasMore: boolean; lastEvaluatedKey?: string; partial?: boolean }> {
  return apiGet(`/finance/schools/${schoolId}/student-accounts`, { ...params, view: 'families' })
}

export type FeeDuplicate = PossibleDuplicate

export type FeeCleanup = FeeCleanupReportResponse

export async function getFeeDuplicates(schoolId: string, year: { academicYear?: string; academicYearId?: string }): Promise<{ items: FeeDuplicate[]; truncated: boolean }> {
  return apiGet(`/finance/schools/${schoolId}/fee-structures/usage`, { ...year, view: 'duplicates' })
}

export async function getFeeCleanup(schoolId: string, year: { academicYear?: string; academicYearId?: string }): Promise<FeeCleanup> {
  return apiGet(`/finance/schools/${schoolId}/fee-structures/usage`, { ...year, view: 'cleanup' })
}

export interface CopyYearRequest {
  fromAcademicYearId: string
  toAcademicYearId: string
  feeStructureIds?: string[]
  percentChange?: number
}

/** `POST …/fee-structures?action=copy-year`: inactive drafts in the target year. */
export async function copyFeeYear(
  schoolId: string,
  body: CopyYearRequest,
): Promise<{ items: FeeStructure[]; skipped: Array<{ feeStructureId: string; reason: 'ALREADY_IN_TARGET_YEAR' }> }> {
  return apiPost(`/finance/schools/${schoolId}/fee-structures?action=copy-year`, body)
}

export interface InvoicesUnbilledResponse {
  period: string
  academicYear: string
  items: Array<{
    studentId: string
    studentName: string
    gradeLevel?: string
    fees: Array<{ feeStructureId: string; name: string; estimatedAmount: number }>
    estimatedAmount: number
  }>
  estimatedTotal: number
  truncated: boolean
}

/** `GET …/invoices/totals?by=unbilled&period=2083-08`: who is not billed yet for a month, with an estimate (no pro-rating). */
export async function getInvoicesUnbilled(schoolId: string, params: { period: string; academicYear?: string }): Promise<InvoicesUnbilledResponse> {
  return apiGet(`/finance/schools/${schoolId}/invoices/totals`, { by: 'unbilled', ...params })
}

export interface InvoicesForecastResponse {
  items: Array<{ dueDate: string; openAmount: number; likelyOnTime: number; atRisk: number; invoiceCount: number }>
  schoolOnTimeShare: number
  atRiskFamilies: number
  asOf: string
  truncated: boolean
}

export async function getInvoicesForecast(schoolId: string, range: { from: string; to: string }): Promise<InvoicesForecastResponse> {
  return apiGet(`/finance/schools/${schoolId}/invoices/totals`, { by: 'forecast', ...range })
}

export type { AgreementsSummary }

export async function getAgreementsSummary(schoolId: string): Promise<AgreementsSummary> {
  return apiGet(`/finance/schools/${schoolId}/agreements`, { view: 'summary' })
}

export interface AgreementStandard {
  total: number
  agreed: number
  off: number
  offPercent: number
  students: Array<{ studentId: string; total: number; lines: Array<{ feeType: string; feeStructureId: string; rate: number; frequency: string; cycles: number; amount: number }> }>
}

/** `POST …/agreements?preview=true`: writes nothing, answers the school's standard fees for the same students. */
export async function previewAgreement(schoolId: string, body: Record<string, unknown>): Promise<{ standard: AgreementStandard }> {
  return apiPost(`/finance/schools/${schoolId}/agreements?preview=true`, body)
}

/** `POST …/agreements/:id/cancel` with `mode: 'end'`. */
export async function endAgreement(schoolId: string, agreementId: string, body: EndAgreementDto): Promise<EndAgreementResult> {
  return apiPost<EndAgreementResult, EndAgreementDto>(`/finance/schools/${schoolId}/agreements/${agreementId}/cancel`, body)
}

export type { DrawerClose }

/** `POST …/payments?action=drawer-close`: 409 `DRAWER_ALREADY_CLOSED`, 400 `DRAWER_DAY_IN_FUTURE`. */
export async function closeDrawer(schoolId: string, body: CloseDrawerDto): Promise<DrawerClose> {
  return apiPost(`/finance/schools/${schoolId}/payments?action=drawer-close`, body)
}

/** `GET …/payments/summary?view=drawer&day=`: the drawer closes of one school day. */
export async function getDrawerCloses(schoolId: string, day: string): Promise<{ items: DrawerClose[] }> {
  return apiGet(`/finance/schools/${schoolId}/payments/summary`, { view: 'drawer', day })
}

