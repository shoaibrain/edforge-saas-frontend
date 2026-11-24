/**
 * Agreements Service (family-billing)
 *
 * API client for family-billing agreements. All routes are school-scoped
 * under /finance/schools/:schoolId/agreements and gated by billing:manage.
 *
 * Route shapes are pinned by agreements-service-routes.test.ts — a wrong
 * path here silently 403s (API GW falls through to IAM auth). Keep the URLs
 * byte-identical to the backend controller + API Gateway spec.
 */

import { apiGet, apiPatch, apiPost } from '@edforge/api-client'
import type {
  Agreement,
  AgreementDetail,
  AgreementListSummary,
  StudentAgreementSummary,
  AgreementVersion,
  AgreementStatus,
  CreateAgreementDto,
  ActivateAgreementDto,
  CancelAgreementDto,
  UpdateAgreementDto,
} from '@edforge/types'
import type { FinancePaginatedResponse } from '../types/pagination'
import { normalizeFinanceListResponse } from '../utils/normalize-finance-list-response'

export interface AgreementListParams {
  status?: AgreementStatus
  /** Student name (≥ 2 characters). */
  search?: string
  limit?: number
  cursor?: string
}

// ============================================================================
// QUERIES
// ============================================================================

export type AgreementListResponse = FinancePaginatedResponse<Agreement> & {
  /** FIN-AG.14 — absent on servers that predate it. */
  summary?: AgreementListSummary
}

export async function getAgreements(
  schoolId: string,
  params?: AgreementListParams,
): Promise<AgreementListResponse> {
  const response = await apiGet<AgreementListResponse | Agreement[]>(
    `/finance/schools/${schoolId}/agreements`,
    params as Record<string, unknown>,
  )
  const page: AgreementListResponse = normalizeFinanceListResponse(response)
  if (!Array.isArray(response) && response?.summary) page.summary = response.summary
  return page
}

export async function getAgreement(
  schoolId: string,
  agreementId: string,
): Promise<AgreementDetail> {
  return apiGet<AgreementDetail>(
    `/finance/schools/${schoolId}/agreements/${agreementId}`,
  )
}

/**
 * Every agreement naming one student at the school, every version and
 * status, oldest first; `status` narrows it on the server. Needs
 * billing:manage, like the school's list.
 */
export async function getStudentAgreements(
  studentId: string,
  schoolId: string,
  status?: AgreementStatus,
): Promise<Agreement[]> {
  const res = await apiGet<{ items: Agreement[] }>(
    `/finance/students/${studentId}/agreements`,
    { schoolId, ...(status ? { status } : {}) },
  )
  return Array.isArray(res?.items) ? res.items : []
}

/** FIN-AG.10 — the agreements that apply to one student, with billed / not yet billed. */
export async function getStudentAgreementSummary(
  studentId: string,
  schoolId: string,
): Promise<StudentAgreementSummary> {
  const res = await apiGet<StudentAgreementSummary>(
    `/finance/students/${studentId}/agreements/summary`,
    { schoolId },
  )
  return { items: Array.isArray(res?.items) ? res.items : [] }
}

export async function getAgreementVersions(
  schoolId: string,
  agreementId: string,
): Promise<AgreementVersion[]> {
  // The backend wraps the version chain as `{ items: [...] }`
  // (agreements.controller getVersionHistory), NOT a bare array. Unwrap to the
  // array the UI iterates; tolerate a bare array too in case the contract shifts.
  const res = await apiGet<{ items: AgreementVersion[] } | AgreementVersion[]>(
    `/finance/schools/${schoolId}/agreements/${agreementId}/versions`,
  )
  return Array.isArray(res) ? res : (res?.items ?? [])
}

// ============================================================================
// MUTATIONS
// ============================================================================

export async function createAgreement(
  schoolId: string,
  data: CreateAgreementDto,
): Promise<Agreement> {
  return apiPost<Agreement, CreateAgreementDto>(
    `/finance/schools/${schoolId}/agreements`,
    data,
  )
}

/**
 * Activate a draft agreement version. May 409 with
 * `CONFLICTING_OPEN_INVOICES` (resolvable via
 * `acknowledgeOpenInvoices: true`) or `AGREEMENT_OVERLAP` (unresolvable —
 * an active agreement already covers overlapping students/fee types).
 */
export async function activateAgreement(
  schoolId: string,
  agreementId: string,
  data: ActivateAgreementDto,
): Promise<Agreement> {
  return apiPost<Agreement, ActivateAgreementDto>(
    `/finance/schools/${schoolId}/agreements/${agreementId}/activate`,
    data,
  )
}

export async function cancelAgreement(
  schoolId: string,
  agreementId: string,
  data: CancelAgreementDto,
): Promise<Agreement> {
  return apiPost<Agreement, CancelAgreementDto>(
    `/finance/schools/${schoolId}/agreements/${agreementId}/cancel`,
    data,
  )
}

export async function updateAgreement(
  schoolId: string,
  agreementId: string,
  data: UpdateAgreementDto,
): Promise<Agreement> {
  return apiPatch<Agreement, UpdateAgreementDto>(
    `/finance/schools/${schoolId}/agreements/${agreementId}`,
    data,
  )
}

export const agreementsService = {
  getAgreements,
  getAgreement,
  getAgreementVersions,
  getStudentAgreements,
  getStudentAgreementSummary,
  createAgreement,
  activateAgreement,
  cancelAgreement,
  updateAgreement,
}
