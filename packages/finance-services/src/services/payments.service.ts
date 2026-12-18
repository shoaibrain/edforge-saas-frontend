/**
 * Payments Service
 *
 * API client for payment operations. The frontend NEVER calls
 * gateway APIs (eSewa, Khalti) directly — all payment initiation
 * goes through EdForge backend which resolves the correct gateway adapter.
 */

import { api, apiGet, apiPost } from '@edforge/api-client'
import type { CreateRefundRequestDto, RefundRequest } from '@aibrains/shared-types'
import type {
  Payment,
  InitiatePaymentRequest,
  InitiatePaymentResponse,
  VerifyPaymentResponse,
  Receipt,
  RecordManualPaymentDto,
  VoidPaymentDto,
  SetChequeClearanceDto,
  CreateRefundDto,
  Refund,
  DashboardSummary,
  FamilyOpenInvoicesResponse,
  FamilySummaryResponse,
  PaymentsSummary,
  PaymentsSummaryBucket,
} from '@edforge/types'
import type { FinanceListQueryParams } from '../types/pagination'
import type { FinancePaginatedResponse } from '../types/pagination'
import { normalizeFinanceListResponse } from '../utils/normalize-finance-list-response'

export type SchoolPaymentListParams = FinanceListQueryParams & {
  status?: string
  gateway?: string
  gradeLevel?: string
  search?: string
  /** One student's payments, by key. */
  studentId?: string
  /** Every member's payments of this family. Not with `studentId` or `search`. */
  familyId?: string
  /** Payments with at least one leg of this kind (edforge#1766). Send only with finS5Contracts. */
  targetKind?: 'invoice' | 'previous_balance'
}

// ============================================================================
// PAYMENT INITIATION
// ============================================================================

export async function initiatePayment(
  schoolId: string,
  request: InitiatePaymentRequest,
): Promise<InitiatePaymentResponse> {
  return apiPost<InitiatePaymentResponse, InitiatePaymentRequest>(
    `/finance/schools/${schoolId}/payments/initiate`,
    request,
  )
}

// ============================================================================
// PAYMENT VERIFICATION
// ============================================================================

export async function verifyPayment(
  sessionId: string,
  callbackParams?: Record<string, string>,
): Promise<VerifyPaymentResponse> {
  const params = callbackParams
    ? new URLSearchParams(callbackParams).toString()
    : ''
  const qs = params ? `?${params}` : ''
  return apiGet<VerifyPaymentResponse>(`/finance/payments/verify/${sessionId}${qs}`)
}

// ============================================================================
// PAYMENT HISTORY
// ============================================================================

export async function getInvoicePayments(
  schoolId: string,
  invoiceId: string,
): Promise<Payment[]> {
  return apiGet<Payment[]>(`/finance/schools/${schoolId}/invoices/${invoiceId}/payments`)
}

export async function getSchoolPayments(
  schoolId: string,
  params?: SchoolPaymentListParams,
): Promise<FinancePaginatedResponse<Payment>> {
  const response = await apiGet<FinancePaginatedResponse<Payment> | Payment[]>(
    `/finance/schools/${schoolId}/payments`,
    params as Record<string, unknown>,
  )
  return normalizeFinanceListResponse(response)
}

/**
 * One payment, with what it was applied to (`invoiceId`, or `applications[]`
 * for a payment spread over several invoices or a previous balance).
 * `GET /finance/payments/:paymentId?schoolId=<sid>` — schoolId is a query
 * param, as on the receipt route below.
 */
export async function getPayment(
  paymentId: string,
  schoolId: string,
): Promise<Payment> {
  return apiGet<Payment>(`/finance/payments/${paymentId}`, { schoolId })
}

// ============================================================================
// RECEIPT
// ============================================================================

/**
 * Fetch the JSON receipt for a completed payment.
 *
 * `schoolId` is a QUERY PARAM, not a path segment. The backend route is
 * `GET /finance/payments/:paymentId/receipt?schoolId=<sid>`
 * (payments.controller.ts:179). There is NO `/finance/schools/:schoolId/...`
 * variant — calling one produces a 403 SigV4 (API Gateway has no such
 * route and falls through to its IAM auth default). The controller
 * resolves the payment via SK `PAYMENT#{schoolId}#{paymentId}`, so a
 * missing schoolId yields `PAYMENT#undefined#...` → null → 404.
 */
export async function getPaymentReceipt(
  paymentId: string,
  schoolId: string,
): Promise<Receipt> {
  return apiGet<Receipt>(`/finance/payments/${paymentId}/receipt`, {
    schoolId,
  })
}

// ============================================================================
// MANUAL PAYMENT / VOID / REFUND
// ============================================================================

export async function recordManualPayment(
  schoolId: string,
  data: RecordManualPaymentDto,
): Promise<Payment> {
  return apiPost<Payment, RecordManualPaymentDto>(
    `/finance/schools/${schoolId}/payments/manual`,
    data,
  )
}

// ============================================================================
// FAMILY OPEN INVOICES (family-billing — multi-target payment allocation)
// ============================================================================

/**
 * Fetch every open invoice across a family's students plus a suggested
 * allocation, for the multi-target manual-payment flow.
 * GET /finance/schools/:schoolId/families/:familyId/open-invoices
 */
export async function getFamilyOpenInvoices(
  schoolId: string,
  familyId: string,
): Promise<FamilyOpenInvoicesResponse> {
  return apiGet<FamilyOpenInvoicesResponse>(
    `/finance/schools/${schoolId}/families/${familyId}/open-invoices`,
  )
}

/** A family's members with their balances, and its agreement in force. */
export async function getFamilySummary(
  schoolId: string,
  familyId: string,
): Promise<FamilySummaryResponse> {
  return apiGet<FamilySummaryResponse>(
    `/finance/schools/${schoolId}/families/${familyId}/summary`,
  )
}

export async function voidPayment(
  schoolId: string,
  paymentId: string,
  data: VoidPaymentDto,
): Promise<Payment> {
  return apiPost<Payment, VoidPaymentDto>(
    `/finance/schools/${schoolId}/payments/${paymentId}/void`,
    data,
  )
}

/**
 * Settle a pending cheque (#1505): `cleared` marks it paid; `bounced` reverses
 * it as a void does and records the reason. Behind finCheques: the server
 * answers 404 FEATURE_DISABLED while its switch is off.
 */
export async function setChequeClearance(
  schoolId: string,
  paymentId: string,
  data: SetChequeClearanceDto,
): Promise<Payment> {
  return apiPost<Payment, SetChequeClearanceDto>(
    `/finance/schools/${schoolId}/payments/${paymentId}/clearance`,
    data,
  )
}

export async function createRefund(
  schoolId: string,
  paymentId: string,
  data: CreateRefundDto,
): Promise<Refund> {
  return apiPost<Refund, CreateRefundDto>(
    `/finance/schools/${schoolId}/payments/${paymentId}/refund`,
    data,
  )
}

/** Ask for a refund (the governed workflow): another finance user approves it before money goes back. */
export async function createRefundRequest(schoolId: string, data: CreateRefundRequestDto): Promise<RefundRequest> {
  return apiPost<RefundRequest, CreateRefundRequestDto>(`/finance/schools/${schoolId}/refunds`, data)
}

/** The school's refund requests in one state; the server filters by state only. */
export async function listRefundRequests(schoolId: string, status: RefundRequest['status']): Promise<RefundRequest[]> {
  const res = await apiGet<{ items?: RefundRequest[] }>(`/finance/schools/${schoolId}/refunds`, { status, limit: 200 })
  return Array.isArray(res?.items) ? res.items : []
}

/** Pages of waiting refund requests read before giving up the search (200 a page). */
const WAITING_PAGES = 25

/**
 * POST /refunds takes no idempotency key, so a retry after a lost answer could
 * ask twice. Before asking again, look for the same request already waiting,
 * through every page of the school's waiting requests (the server filters by
 * state after each page, so a page may come back short with more to read).
 * Past WAITING_PAGES pages the search stops and finds nothing.
 */
export async function findWaitingRefundRequest(schoolId: string, data: CreateRefundRequestDto): Promise<RefundRequest | null> {
  let cursor: string | undefined
  for (let page = 0; page < WAITING_PAGES; page++) {
    const res = await apiGet<{ items?: RefundRequest[]; hasMore?: boolean; lastEvaluatedKey?: string }>(`/finance/schools/${schoolId}/refunds`, {
      status: 'pending_approval',
      limit: 200,
      ...(cursor ? { cursor } : {}),
    })
    const items = Array.isArray(res?.items) ? res.items : []
    const match = items.find((r) => r.paymentId === data.paymentId && r.invoiceId === data.invoiceId && r.amount === data.amount && r.reason === data.reason)
    if (match) return match
    if (!res?.hasMore || !res.lastEvaluatedKey) return null
    cursor = res.lastEvaluatedKey
  }
  return null
}

// ============================================================================
// DASHBOARD
// ============================================================================

export async function getDashboardSummary(
  schoolId: string,
  filters?: { from?: string; to?: string; academicYear?: string; academicYearId?: string; month?: string },
): Promise<DashboardSummary> {
  return apiGet<DashboardSummary>(
    `/finance/schools/${schoolId}/dashboard/summary`,
    filters as Record<string, unknown>,
  )
}

// ============================================================================
// PAYMENTS SUMMARY (FIN-8.9)
// ============================================================================

export interface PaymentsSummaryPeriod {
  from?: string
  to?: string
}

function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

function bucketOf(v: unknown): PaymentsSummaryBucket | null {
  const b = v as Partial<PaymentsSummaryBucket> | null | undefined
  return b && isNum(b.count) && isNum(b.amount) ? { count: b.count, amount: b.amount } : null
}

/** A body that is not a payments summary reads as null. */
export function parsePaymentsSummary(body: unknown): PaymentsSummary | null {
  const b = body as Record<string, unknown> | null | undefined
  if (!b || typeof b !== 'object') return null
  const completed = bucketOf(b.completed)
  const refunded = bucketOf(b.refunded)
  const voided = bucketOf(b.voided)
  const partialRaw = b.partiallyRefunded as Record<string, unknown> | undefined
  const partial = bucketOf(partialRaw)
  if (!completed || !refunded || !voided || !partial) return null
  if (!isNum(b.netCollected) || !isNum(b.totalRefunded) || !isNum(b.totalCount)) return null
  const zero = { count: 0, amount: 0 }
  return {
    schoolId: typeof b.schoolId === 'string' ? b.schoolId : '',
    ...(typeof b.from === 'string' ? { from: b.from } : {}),
    ...(typeof b.to === 'string' ? { to: b.to } : {}),
    completed,
    partiallyRefunded: {
      ...partial,
      refundedAmount: isNum(partialRaw?.refundedAmount) ? partialRaw.refundedAmount : 0,
      netAmount: isNum(partialRaw?.netAmount) ? partialRaw.netAmount : partial.amount,
    },
    refunded,
    voided,
    pending: bucketOf(b.pending) ?? zero,
    failed: bucketOf(b.failed) ?? zero,
    netCollected: b.netCollected,
    totalRefunded: b.totalRefunded,
    totalCount: b.totalCount,
    generatedAt: typeof b.generatedAt === 'string' ? b.generatedAt : '',
    truncated: b.truncated === true,
  }
}

/**
 * `GET /finance/schools/:schoolId/payments/summary?from=&to=`: every payment
 * of the school whose school-calendar day falls in the inclusive range, net of
 * refunds. A body that is not a summary is an error, never a zero total.
 */
export async function getPaymentsSummary(
  schoolId: string,
  period: PaymentsSummaryPeriod = {},
): Promise<PaymentsSummary> {
  const params: Record<string, unknown> = {}
  if (period.from) params.from = period.from
  if (period.to) params.to = period.to
  const summary = parsePaymentsSummary(
    await apiGet<unknown>(`/finance/schools/${schoolId}/payments/summary`, params, { meta: { gracefulDegradation: true } }),
  )
  if (!summary) throw new Error('The payments summary came back in a shape the page cannot read.')
  return summary
}

// ============================================================================
// CSV EXPORT
// ============================================================================

export async function exportInvoicesCsv(
  schoolId: string,
  filters?: Record<string, unknown>,
): Promise<Blob> {
  const response = await api.get(
    `/finance/schools/${schoolId}/invoices/export`,
    { params: filters, responseType: 'blob' },
  )
  return response.data
}

export async function exportPaymentsCsv(
  schoolId: string,
  filters?: Record<string, unknown>,
): Promise<Blob> {
  const response = await api.get(
    `/finance/schools/${schoolId}/payments/export`,
    { params: filters, responseType: 'blob' },
  )
  return response.data
}

export async function downloadReceiptPdf(
  paymentId: string,
  schoolId: string,
): Promise<Blob> {
  try {
    const response = await api.get(`/finance/payments/${paymentId}/receipt/pdf`, {
      params: { schoolId },
      responseType: 'blob',
      headers: { Accept: 'application/pdf' },
    })
    if (!response.data || !(response.data instanceof Blob)) {
      throw new Error('Server returned an invalid response for receipt PDF')
    }
    return response.data
  } catch (error: any) {
    if (error?.response?.data instanceof Blob) {
      const text = await error.response.data.text()
      let parsedMessage: string | undefined
      try {
        const parsed = JSON.parse(text)
        const candidate = parsed?.message
        if (typeof candidate === 'string') {
          parsedMessage = candidate
        } else if (candidate != null) {
          try {
            parsedMessage = JSON.stringify(candidate)
          } catch {
            // fall through
          }
        }
      } catch {
        // not JSON
      }
      throw new Error(parsedMessage || text || 'Failed to download receipt PDF')
    }
    throw error instanceof Error
      ? error
      : new Error('Failed to download receipt PDF')
  }
}

export const paymentsService = {
  initiatePayment,
  verifyPayment,
  getInvoicePayments,
  getSchoolPayments,
  getPayment,
  getPaymentReceipt,
  recordManualPayment,
  getFamilyOpenInvoices,
  getFamilySummary,
  voidPayment,
  setChequeClearance,
  createRefund,
  createRefundRequest,
  findWaitingRefundRequest,
  listRefundRequests,
  getDashboardSummary,
  getPaymentsSummary,
  exportInvoicesCsv,
  exportPaymentsCsv,
  downloadReceiptPdf,
}
