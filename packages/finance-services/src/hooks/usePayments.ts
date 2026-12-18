/**
 * usePayments — TanStack Query hooks for finance operations
 *
 * Query key factory pattern for predictable cache invalidation.
 * Mutations invalidate related queries on success.
 */

import { useCallback } from 'react'
import type { CreateRefundRequestDto, RefundRequest } from '@aibrains/shared-types'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useInvoicesInfinite } from './useInvoicesInfinite'
import { useSchoolPaymentsInfinite } from './useSchoolPaymentsInfinite'
import { useStudentAccountsInfinite } from './useStudentAccountsInfinite'
import { useStudentLedgerInfinite } from './useStudentLedgerInfinite'
import type {
  InvoiceFilterDto,
  GenerateInvoiceDto,
  InitiatePaymentRequest,
  RecordManualPaymentDto,
  VoidPaymentDto,
  SetChequeClearanceDto,
  CreateChargeAdjustmentDto,
  CreateRefundDto,
  Invoice,
  Payment,
} from '@edforge/types'
import {
  getInvoice,
  getInvoiceProvenance,
  generateInvoice,
  issueInvoice,
  cancelInvoice,
  cancelInvoicesOneByOne,
  adjustInvoiceCharge,
  bulkGenerateInvoices,
  bulkCancelDrafts,
  issueInvoicesInChunks,
  downloadInvoicePdf,
  getBulkPreview,
  getBulkPreviewByGrade,
  getStudentAccountSummary,
  getInvoiceTotals,
  getInvoicesDue,
  getAccountStatement,
  downloadStatementPdf,
  StatementTooLongError,
} from '../services/invoices.service'
import { ledgerAuditKeys } from './useLedgerAudit'
import type {
  BulkGenerateInvoiceDto,
  BulkGenerateOptions,
  BulkGenerateResult,
  BulkIssueInvoicesDto,
  BulkIssueInvoicesResponse,
  BulkCancelDraftsDto,
  BulkPreviewParams,
  BulkPreviewResponse,
  GradePreview,
  GradePreviewRequest,
  InvoiceTotalsParams,
} from '../services/invoices.service'
import {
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
  listRefundRequests,
  getDashboardSummary,
  getPaymentsSummary,
  exportInvoicesCsv,
  exportPaymentsCsv,
  downloadReceiptPdf,
} from '../services/payments.service'
import type { PaymentsSummaryPeriod } from '../services/payments.service'
import { searchStudents, listAllStudents, getStudent, getStudentFamily, getGradeCounts } from '../services/students.service'
import { usePdfErrorToast } from './usePdfErrorToast'
import { drainPages } from '../utils/drain-pages'
import {
  trackPdfDownloadStarted,
  trackPdfDownloadSucceeded,
  trackPdfDownloadFailed,
} from '../utils/telemetry'

// ============================================================================
// QUERY KEY FACTORY
// ============================================================================

export const paymentKeys = {
  all: ['payments'] as const,

  // Invoices
  invoices: (schoolId: string) => [...paymentKeys.all, 'invoices', schoolId] as const,
  invoiceList: (schoolId: string, filters?: InvoiceFilterDto) =>
    [...paymentKeys.invoices(schoolId), 'list', filters] as const,
  invoice: (schoolId: string, invoiceId: string) =>
    [...paymentKeys.invoices(schoolId), invoiceId] as const,
  // Under `invoices`, so issuing, cancelling or generating an invoice refreshes the totals.
  invoiceTotals: (schoolId: string, params: InvoiceTotalsParams) =>
    [...paymentKeys.invoices(schoolId), 'totals', params] as const,
  // Family-billing (FB) — per-invoice provenance (agreement/catalog/custom).
  provenance: (schoolId: string, invoiceId: string) =>
    [...paymentKeys.invoices(schoolId), invoiceId, 'provenance'] as const,

  // One student's invoices at a school. Under `invoices`, so issuing,
  // cancelling or generating an invoice refreshes them.
  studentInvoiceHistory: (schoolId: string, studentId: string) =>
    [...paymentKeys.invoices(schoolId), 'studentHistory', studentId] as const,
  studentPayables: (schoolId: string, studentId: string) =>
    [...paymentKeys.invoices(schoolId), 'studentPayables', studentId] as const,

  // Payments (per invoice)
  invoicePayments: (schoolId: string, invoiceId: string) =>
    [...paymentKeys.all, 'history', schoolId, invoiceId] as const,

  // Family-billing (FB) — open invoices across a family's students.
  familySummary: (schoolId: string, familyId: string) =>
    [...paymentKeys.all, 'family-summary', schoolId, familyId] as const,
  familyOpenInvoices: (schoolId: string, familyId: string) =>
    [...paymentKeys.all, 'family-open-invoices', schoolId, familyId] as const,

  // Verification
  verify: (sessionId: string) => [...paymentKeys.all, 'verify', sessionId] as const,

  // Receipt
  receipt: (paymentId: string) => [...paymentKeys.all, 'receipt', paymentId] as const,
  payment: (paymentId: string) => [...paymentKeys.all, 'payment', paymentId] as const,

  // School-wide payments
  schoolPayments: (schoolId: string, filters?: Record<string, unknown>) =>
    [...paymentKeys.all, 'school', schoolId, filters] as const,
  // Under `all`: every mutation that changes a payment invalidates `all`.
  paymentsSummary: (schoolId: string, period?: PaymentsSummaryPeriod) =>
    [...paymentKeys.all, 'payments-summary', schoolId, period ?? {}] as const,

  // Student accounts
  studentAccounts: (schoolId: string) =>
    [...paymentKeys.all, 'accounts', schoolId] as const,
  studentAccount: (schoolId: string, studentId: string) =>
    [...paymentKeys.studentAccounts(schoolId), studentId] as const,
  ledger: (schoolId: string, accountId: string) =>
    [...paymentKeys.all, 'ledger', schoolId, accountId] as const,

  // Dashboard
  // Without filters it is the prefix of every period's key, so invalidating it refreshes them all.
  dashboard: (schoolId: string, filters?: Record<string, unknown>) =>
    filters ? ([...paymentKeys.all, 'dashboard', schoolId, filters] as const) : ([...paymentKeys.all, 'dashboard', schoolId] as const),
}

// ============================================================================
// INVOICE QUERIES
// ============================================================================

/** Cursor-aware invoice list — wraps useInvoicesInfinite for shell + finance MFEs. */
export function useInvoices(schoolId: string, filters?: InvoiceFilterDto) {
  const paginated = useInvoicesInfinite(schoolId, filters)
  return {
    data:
      paginated.isLoading && paginated.items.length === 0
        ? undefined
        : { items: paginated.items, hasMore: paginated.hasMore },
    isLoading: paginated.isLoading,
    isFetching: paginated.isFetchingNextPage,
    error: paginated.error,
    refetch: paginated.refetch,
    hasMore: paginated.hasMore,
    loadMore: paginated.loadMore,
    partial: paginated.partial,
    isFetchingNextPage: paginated.isFetchingNextPage,
    totalLoaded: paginated.totalLoaded,
  }
}

export { useInvoicesInfinite } from './useInvoicesInfinite'

export function useInvoice(schoolId: string, invoiceId: string) {
  return useQuery({
    queryKey: paymentKeys.invoice(schoolId, invoiceId),
    queryFn: () => getInvoice(schoolId, invoiceId),
    enabled: !!schoolId && !!invoiceId,
    staleTime: 30 * 1000,
  })
}

/**
 * Family-billing (FB) — per-line provenance for an invoice. Read-only;
 * gated on both ids and cached with the same 30s stale window as the
 * invoice detail it accompanies.
 */
export function useInvoiceProvenance(schoolId: string, invoiceId: string) {
  return useQuery({
    queryKey: paymentKeys.provenance(schoolId, invoiceId),
    queryFn: () => getInvoiceProvenance(schoolId, invoiceId),
    enabled: !!schoolId && !!invoiceId,
    staleTime: 30 * 1000,
  })
}

// ============================================================================
// INVOICE MUTATIONS
// ============================================================================

/**
 * Generate a single invoice.
 *
 * Family-billing (FB): the mutation input widens to
 * `{ data, overrideAgreement? }`. When `overrideAgreement` is set the
 * service posts `overrideAgreement: true`, bypassing the 409
 * `AGREEMENT_ACTIVE` guard so the invoice bills from the fee catalog even
 * when an active agreement covers the student. Legacy `mutate(dto)` callers
 * are still accepted for backward compatibility.
 */
export function useGenerateInvoice(schoolId: string) {
  const queryClient = useQueryClient()

  return useMutation<
    Awaited<ReturnType<typeof generateInvoice>>,
    Error,
    { data: GenerateInvoiceDto; overrideAgreement?: boolean; overrideReason?: string; idempotencyKey?: string } | GenerateInvoiceDto
  >({
    mutationFn: (input) => {
      const isWrapped = (
        v: unknown,
      ): v is { data: GenerateInvoiceDto; overrideAgreement?: boolean; overrideReason?: string; idempotencyKey?: string } =>
        !!v && typeof v === 'object' && 'data' in (v as Record<string, unknown>)
      const { data, overrideAgreement, overrideReason, idempotencyKey } = isWrapped(input)
        ? input
        : { data: input, overrideAgreement: undefined, overrideReason: undefined, idempotencyKey: undefined }
      return generateInvoice(schoolId, data, { overrideAgreement, overrideReason, idempotencyKey })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [...paymentKeys.all, 'studentPayables', schoolId] })
      queryClient.invalidateQueries({ queryKey: paymentKeys.invoices(schoolId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.studentAccounts(schoolId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.dashboard(schoolId) })
    },
  })
}

export function useIssueInvoice(schoolId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: string | { invoiceId: string; overrideAgreement?: boolean; overrideReason?: string }) =>
      typeof input === 'string'
        ? issueInvoice(schoolId, input)
        : issueInvoice(schoolId, input.invoiceId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ledgerAuditKeys.all })
      queryClient.invalidateQueries({ queryKey: paymentKeys.invoices(schoolId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.studentAccounts(schoolId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.dashboard(schoolId) })
    },
  })
}

export function useCancelInvoice(schoolId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ invoiceId, reason }: { invoiceId: string; reason: string }) =>
      cancelInvoice(schoolId, invoiceId, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ledgerAuditKeys.all })
      queryClient.invalidateQueries({ queryKey: paymentKeys.invoices(schoolId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.studentAccounts(schoolId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.dashboard(schoolId) })
    },
  })
}

/** Cancels several invoices one request each (`cancelInvoicesOneByOne`), refreshing once at the end. */
export function useCancelInvoices(schoolId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      invoiceIds,
      reason,
      onProgress,
    }: {
      invoiceIds: readonly string[]
      reason: string
      onProgress?: (done: number, total: number) => void
    }) => cancelInvoicesOneByOne(schoolId, invoiceIds, reason, onProgress),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ledgerAuditKeys.all })
      queryClient.invalidateQueries({ queryKey: paymentKeys.invoices(schoolId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.studentAccounts(schoolId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.dashboard(schoolId) })
    },
  })
}

// ============================================================================
// PAYMENT QUERIES
// ============================================================================

export function useInvoicePayments(schoolId: string, invoiceId: string) {
  return useQuery({
    queryKey: paymentKeys.invoicePayments(schoolId, invoiceId),
    queryFn: () => getInvoicePayments(schoolId, invoiceId),
    enabled: !!schoolId && !!invoiceId,
    staleTime: 30 * 1000,
  })
}

/**
 * The payments of a few students, one read per search term through the
 * payment list's student search (a name or student number, which the server
 * reads by key) instead of the whole school's list. The list has no studentId
 * filter yet, so a term may also match other students: callers keep what they
 * need.
 */
export function usePaymentsOfStudents(schoolId: string, terms: readonly string[], options: { enabled?: boolean } = {}) {
  const sorted = [...new Set(terms)].sort()
  return useQuery({
    queryKey: [...paymentKeys.all, 'student-search', schoolId, sorted] as const,
    queryFn: async () => {
      const lists = await Promise.all(
        sorted.map((search) =>
          drainPages((cursor) => getSchoolPayments(schoolId, { search, limit: 200, ...(cursor ? { cursor } : {}) }), {
            maxPages: 20,
            keyOf: (p) => p.id,
          }),
        ),
      )
      return [...new Map(lists.flat().map((p) => [p.id, p])).values()]
    },
    enabled: (options.enabled ?? true) && !!schoolId && sorted.length > 0,
    staleTime: 60 * 1000,
  })
}

/**
 * A payer's last payments, newest first, in one read: a family's
 * (`familyId=`) or one student's (`studentId=`), `limit` at most (10 by
 * default). The counter shows them; it never reads the school's list.
 */
export function usePayerPayments(
  schoolId: string,
  payer: { familyId: string } | { studentId: string } | null,
  options: { enabled?: boolean; limit?: number } = {},
) {
  const limit = options.limit ?? 10
  const by = payer && 'familyId' in payer ? { familyId: payer.familyId } : payer ? { studentId: payer.studentId } : null
  return useQuery({
    queryKey: [...paymentKeys.all, 'payer', schoolId, by, limit] as const,
    queryFn: async () => {
      const page = await getSchoolPayments(schoolId, { ...by!, limit })
      const at = (p: Payment) => p.paidAt ?? p.createdAt ?? ''
      return [...page.items].sort((a, b) => (at(a) < at(b) ? 1 : at(a) > at(b) ? -1 : 0)).slice(0, limit)
    },
    enabled: (options.enabled ?? true) && !!schoolId && !!by,
    staleTime: 30 * 1000,
  })
}

/**
 * Reads an invoice and its payments fresh from the server (bypassing the
 * cache) and stores the results in the cache. Used after a payment request
 * whose outcome is unknown, to see whether it was recorded.
 */
export function useRereadInvoice(schoolId: string) {
  const queryClient = useQueryClient()
  return useCallback(
    async (invoiceId: string): Promise<{ invoice: Invoice; payments: Payment[] }> => {
      const [invoice, payments] = await Promise.all([
        queryClient.fetchQuery({
          queryKey: paymentKeys.invoice(schoolId, invoiceId),
          queryFn: () => getInvoice(schoolId, invoiceId),
          staleTime: 0,
        }),
        queryClient.fetchQuery({
          queryKey: paymentKeys.invoicePayments(schoolId, invoiceId),
          queryFn: () => getInvoicePayments(schoolId, invoiceId),
          staleTime: 0,
        }),
      ])
      return { invoice, payments }
    },
    [queryClient, schoolId],
  )
}

/**
 * Family-billing (FB) — open invoices across every student of a family plus
 * a suggested allocation, powering the multi-target manual-payment flow.
 * Read-only; gated on both ids.
 */
export function useFamilyOpenInvoices(
  schoolId: string,
  familyId: string | null,
) {
  return useQuery({
    queryKey: paymentKeys.familyOpenInvoices(schoolId, familyId ?? ''),
    queryFn: () => getFamilyOpenInvoices(schoolId, familyId!),
    enabled: !!schoolId && !!familyId,
    staleTime: 30 * 1000,
  })
}

export function useFamilySummary(schoolId: string, familyId: string | null | undefined) {
  return useQuery({
    queryKey: paymentKeys.familySummary(schoolId, familyId ?? ''),
    queryFn: () => getFamilySummary(schoolId, familyId!),
    enabled: !!schoolId && !!familyId,
    staleTime: 30 * 1000,
  })
}

// ============================================================================
// PAYMENT INITIATION
// ============================================================================

export function useInitiatePayment(schoolId: string) {
  return useMutation({
    mutationFn: (request: InitiatePaymentRequest) =>
      initiatePayment(schoolId, request),
  })
}

// ============================================================================
// PAYMENT VERIFICATION
// ============================================================================

export function useVerifyPayment(
  sessionId: string | null,
  callbackParams?: Record<string, string>
) {
  return useQuery({
    queryKey: paymentKeys.verify(sessionId ?? ''),
    queryFn: () => verifyPayment(sessionId!, callbackParams),
    enabled: !!sessionId,
    retry: 2,
    staleTime: Infinity,
  })
}

// ============================================================================
// RECEIPT
// ============================================================================

/**
 * Fetch the JSON receipt for a completed payment.
 *
 * `schoolId` is REQUIRED by the backend (see getPaymentReceipt in
 * payments.service.ts for the DDB-key-construction reason). The hook
 * stays gated until BOTH paymentId AND schoolId are resolved, so a
 * cold-mount where activeSchoolId hasn't loaded yet won't fire a
 * request that's destined to 404.
 *
 * The queryKey includes schoolId so React Query naturally invalidates
 * if the active school switches mid-session.
 */
export function usePaymentReceipt(
  paymentId: string | null,
  schoolId: string | null,
) {
  return useQuery({
    queryKey: [...paymentKeys.receipt(paymentId ?? ''), schoolId ?? ''],
    queryFn: () => getPaymentReceipt(paymentId!, schoolId!),
    enabled: !!paymentId && !!schoolId,
    staleTime: Infinity,
  })
}

/** One payment by id, for what it was applied to. Gated like the receipt. */
export function usePayment(paymentId: string | null, schoolId: string | null) {
  return useQuery({
    queryKey: [...paymentKeys.payment(paymentId ?? ''), schoolId ?? ''],
    queryFn: () => getPayment(paymentId!, schoolId!),
    enabled: !!paymentId && !!schoolId,
    staleTime: 30 * 1000,
  })
}

// ============================================================================
// STUDENT ACCOUNTS
// ============================================================================

export function useStudentAccounts(
  schoolId: string,
  filters?: { studentId?: string; search?: string; hasOutstandingBalance?: boolean; enrollment?: 'active' },
) {
  const paginated = useStudentAccountsInfinite(schoolId, filters)
  return {
    data: paginated.items,
    isLoading: paginated.isLoading,
    error: paginated.error,
    refetch: paginated.refetch,
    hasMore: paginated.hasMore,
    loadMore: paginated.loadMore,
    partial: paginated.partial,
    isFetchingNextPage: paginated.isFetchingNextPage,
    totalLoaded: paginated.totalLoaded,
  }
}

/**
 * School-wide account totals for the Student Accounts header.
 *
 * Deliberately NOT derived from `useStudentAccounts` — that hook is
 * cursor-paginated, so totals computed from its rows describe only the
 * pages loaded so far and climb as the operator pages through.
 */
export function useStudentAccountSummary(schoolId: string, filters?: { enrollment?: 'active' }) {
  const enrollment = filters?.enrollment
  return useQuery({
    queryKey: [...paymentKeys.studentAccounts(schoolId), 'summary', enrollment ?? 'any'] as const,
    queryFn: () => getStudentAccountSummary(schoolId, enrollment ? { enrollment } : undefined),
    enabled: !!schoolId,
    staleTime: 60_000,
  })
}

/**
 * The server's totals for an invoice filter (`GET …/invoices/totals`, one
 * read): count, billed, collected and owed, by status, open, late and by
 * month in the school's calendar. `truncated` means every figure is partial.
 */
export function useInvoiceTotals(schoolId: string, params: InvoiceTotalsParams, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: paymentKeys.invoiceTotals(schoolId, params),
    queryFn: () => getInvoiceTotals(schoolId, params),
    enabled: !!schoolId && (options.enabled ?? true),
    staleTime: 60_000,
  })
}

/** Open money by due date for a range (edforge#1766). Pass `enabled: false` until the backend is live. */
export function useInvoicesDue(schoolId: string, range: { from: string; to: string }, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: [...paymentKeys.invoices(schoolId), 'due', range] as const,
    queryFn: () => getInvoicesDue(schoolId, range),
    enabled: !!schoolId && (options.enabled ?? false),
    staleTime: 60_000,
  })
}

/**
 * Statement of account for a period. Omit the period and the server defaults
 * to the current month through today.
 */
export function useAccountStatement(
  schoolId: string,
  accountId: string,
  params?: { from?: string; to?: string },
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: [
      ...paymentKeys.studentAccounts(schoolId),
      accountId,
      'statement',
      params?.from ?? null,
      params?.to ?? null,
    ] as const,
    queryFn: () => getAccountStatement(schoolId, accountId, params),
    enabled: (options?.enabled ?? true) && !!schoolId && !!accountId,
    staleTime: 60_000,
  })
}

/**
 * Download the statement PDF.
 *
 * Mirrors `useDownloadReceiptPdf`, including the explicit application/pdf
 * Blob wrap — Safari and Edge honour the .pdf extension on save from the
 * client-side MIME, independent of what the server sent.
 */
export function useDownloadStatementPdf() {
  const showPdfError = usePdfErrorToast()
  return useMutation({
    mutationFn: (vars: {
      schoolId: string
      accountId: string
      from?: string
      to?: string
      studentName?: string
    }) => {
      trackPdfDownloadStarted({ docType: 'statement', schoolId: vars.schoolId })
      return downloadStatementPdf(vars.schoolId, vars.accountId, {
        from: vars.from,
        to: vars.to,
      })
    },
    onSuccess: (blob, vars) => {
      trackPdfDownloadSucceeded({
        docType: 'statement',
        schoolId: vars.schoolId,
        byteSize: blob.size,
      })
      // Name it after the student when we have one — an operator saving
      // statements for several families needs to tell them apart.
      const who = vars.studentName
        ? vars.studentName.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')
        : vars.accountId.slice(0, 8)
      const filename = `statement-${who}${vars.to ? `-${vars.to}` : ''}.pdf`
      const pdfBlob = new Blob([blob], { type: 'application/pdf' })
      const url = URL.createObjectURL(pdfBlob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.style.display = 'none'
      document.body.appendChild(a)
      a.click()
      setTimeout(() => {
        document.body.removeChild(a)
        URL.revokeObjectURL(url)
      }, 100)
    },
    onError: (error, vars) => {
      trackPdfDownloadFailed({ docType: 'statement', schoolId: vars.schoolId, error })
      // The statement bar explains this one in place and offers shorter periods.
      if (!(error instanceof StatementTooLongError)) showPdfError(error, 'statement')
    },
  })
}

export { useStudentAccountsInfinite } from './useStudentAccountsInfinite'

export function useStudentLedger(schoolId: string, accountId: string) {
  const paginated = useStudentLedgerInfinite(schoolId, accountId)
  return {
    data: paginated.items,
    isLoading: paginated.isLoading,
    isError: !!paginated.error,
    error: paginated.error,
    refetch: paginated.refetch,
    hasMore: paginated.hasMore,
    loadMore: paginated.loadMore,
    partial: paginated.partial,
    isFetchingNextPage: paginated.isFetchingNextPage,
    totalLoaded: paginated.totalLoaded,
  }
}

export { useStudentLedgerInfinite } from './useStudentLedgerInfinite'

// ============================================================================
// SCHOOL-WIDE PAYMENTS
// ============================================================================

export function useSchoolPayments(
  schoolId: string,
  // Sprint B.2 — gradeLevel filter routes the backend through GSI14;
  // sparse on unresolved-snapshot rows.
  params?: { status?: string; gateway?: string; gradeLevel?: string; search?: string },
) {
  const paginated = useSchoolPaymentsInfinite(schoolId, params)
  return {
    data: paginated.items,
    isLoading: paginated.isLoading,
    error: paginated.error,
    refetch: paginated.refetch,
    hasMore: paginated.hasMore,
    loadMore: paginated.loadMore,
    partial: paginated.partial,
    isFetchingNextPage: paginated.isFetchingNextPage,
    totalLoaded: paginated.totalLoaded,
  }
}

export { useSchoolPaymentsInfinite } from './useSchoolPaymentsInfinite'

// ============================================================================
// RECORD MANUAL PAYMENT
// ============================================================================

export function useRecordManualPayment(schoolId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (data: RecordManualPaymentDto) =>
      recordManualPayment(schoolId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ledgerAuditKeys.all })
      queryClient.invalidateQueries({ queryKey: paymentKeys.all })
      queryClient.invalidateQueries({ queryKey: paymentKeys.invoices(schoolId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.studentAccounts(schoolId) })
    },
  })
}

// ============================================================================
// VOID PAYMENT
// ============================================================================

export function useVoidPayment(schoolId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ paymentId, data }: { paymentId: string; data: VoidPaymentDto }) =>
      voidPayment(schoolId, paymentId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ledgerAuditKeys.all })
      queryClient.invalidateQueries({ queryKey: paymentKeys.all })
      queryClient.invalidateQueries({ queryKey: paymentKeys.invoices(schoolId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.studentAccounts(schoolId) })
    },
  })
}

/** Settle a pending cheque. A bounce reverses the payment, so it refreshes what a void does. */
export function useSetChequeClearance(schoolId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ paymentId, data }: { paymentId: string; data: SetChequeClearanceDto }) =>
      setChequeClearance(schoolId, paymentId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ledgerAuditKeys.all })
      queryClient.invalidateQueries({ queryKey: paymentKeys.all })
      queryClient.invalidateQueries({ queryKey: paymentKeys.invoices(schoolId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.studentAccounts(schoolId) })
    },
  })
}

// ============================================================================
// REFUND
// ============================================================================

export function useCreateRefund(schoolId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ paymentId, data }: { paymentId: string; data: CreateRefundDto }) =>
      createRefund(schoolId, paymentId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ledgerAuditKeys.all })
      queryClient.invalidateQueries({ queryKey: paymentKeys.all })
      queryClient.invalidateQueries({ queryKey: paymentKeys.invoices(schoolId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.studentAccounts(schoolId) })
    },
  })
}

/** Refund requests waiting for approval on one payment (a client-side filter: the server filters by state only). */
export function useWaitingRefundRequests(schoolId: string | null | undefined, paymentId: string | null | undefined) {
  return useQuery({
    queryKey: [...paymentKeys.all, 'refund-requests', schoolId, 'pending_approval'] as const,
    queryFn: () => listRefundRequests(schoolId!, 'pending_approval'),
    enabled: !!schoolId && !!paymentId,
    select: (rows: RefundRequest[]) => rows.filter((r) => r.paymentId === paymentId),
    staleTime: 30_000,
  })
}

/** Ask for a refund: nothing moves until another finance user approves it. */
export function useCreateRefundRequest(schoolId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: CreateRefundRequestDto) => createRefundRequest(schoolId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [...paymentKeys.all, 'refund-requests', schoolId] })
      queryClient.invalidateQueries({ queryKey: ledgerAuditKeys.all })
    },
  })
}

/** Lower an issued charge (FIN-5.6); the caller supplies the idempotency key. */
export function useAdjustInvoiceCharge(schoolId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ invoiceId, data }: { invoiceId: string; data: CreateChargeAdjustmentDto }) =>
      adjustInvoiceCharge(schoolId, invoiceId, data),
    // Settled, not only succeeded: after a lost answer the invoice is read
    // again, so the page shows a concession that did land.
    onSettled: (_invoice, _error, { invoiceId }) => {
      queryClient.invalidateQueries({ queryKey: paymentKeys.invoice(schoolId, invoiceId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.invoices(schoolId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.studentAccounts(schoolId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.dashboard(schoolId) })
      queryClient.invalidateQueries({ queryKey: [...paymentKeys.all, 'ledger', schoolId] })
      queryClient.invalidateQueries({ queryKey: [...paymentKeys.all, 'family-open-invoices', schoolId] })
      queryClient.invalidateQueries({ queryKey: ledgerAuditKeys.all })
    },
  })
}

// ============================================================================
// BULK GENERATE INVOICES
// ============================================================================

/**
 * Sprint E.5 — the mutation now returns a discriminated `BulkGenerateResult`:
 *   - sync 200 → { mode: 'sync', generated, skipped, … }
 *   - async 202 → { mode: 'async', jobId }
 *
 * On the async branch the caller MUST stash `jobId` and wire
 * `useAsyncBulkJob(schoolId, 'invoices', jobId)` for polling. Cache
 * invalidation for the async branch happens on terminal-succeeded via
 * `useAsyncBulkJob`'s built-in `paymentKeys.all` invalidation; this
 * mutation only invalidates eagerly for the sync branch (DDB writes
 * are already complete by the time the response returns).
 *
 * Input shape: pass `{ data, options }` so the caller can opt into
 * `?async=true`. Backward-compatible with the prior `data`-only callers
 * via the legacy signature path (no callers in tree right now besides
 * the wizard, but keeping the shape symmetric with the service).
 */
export function useBulkGenerateInvoices(schoolId: string) {
  const queryClient = useQueryClient()

  return useMutation<
    BulkGenerateResult,
    Error,
    { data: BulkGenerateInvoiceDto; options?: BulkGenerateOptions } | BulkGenerateInvoiceDto
  >({
    mutationFn: (input) => {
      // Allow both `mutate(dto)` (legacy) and `mutate({ data, options })`.
      const isWrapped = (v: unknown): v is { data: BulkGenerateInvoiceDto; options?: BulkGenerateOptions } =>
        !!v && typeof v === 'object' && 'data' in (v as Record<string, unknown>)
      const { data, options } = isWrapped(input)
        ? { data: input.data, options: input.options }
        : { data: input, options: undefined }
      return bulkGenerateInvoices(schoolId, data, options)
    },
    onSuccess: (result) => {
      if (result.mode === 'sync') {
        queryClient.invalidateQueries({ queryKey: paymentKeys.invoices(schoolId) })
        queryClient.invalidateQueries({ queryKey: paymentKeys.studentAccounts(schoolId) })
        queryClient.invalidateQueries({ queryKey: paymentKeys.dashboard(schoolId) })
      }
      // async: `useAsyncBulkJob` invalidates on terminal-succeeded.
    },
  })
}

// ============================================================================
// BULK PREVIEW (Sprint C.6 + Phase 1 segment counters)
// ============================================================================

/**
 * Read-only preview that drives the wizard confirmation step. The query
 * key is a STABLE signature of every input that changes the response —
 * including the actual `studentIds[]` (joined, not just `.length`) so two
 * different N-student sets within the 30s stale window do NOT reuse each
 * other's preview.
 *
 * Gate on `options.enabled` to skip the call until Step 4 — Step 1 doesn't
 * yet know the fee structures the duplicate detection needs, and the rail
 * counters are a Step-4 concern anyway.
 */
export function useBulkPreview(
  schoolId: string,
  params: BulkPreviewParams,
  options: { enabled?: boolean } = {},
) {
  const enabled = options.enabled !== false && !!schoolId
  return useQuery<BulkPreviewResponse>({
    queryKey: [
      ...paymentKeys.invoices(schoolId),
      'bulk-preview',
      params.selectionMode ?? 'legacy',
      // Stable signature: real IDs, not just .length — otherwise two
      // disjoint sets of the same size reuse each other's cache.
      params.studentIds && params.studentIds.length > 0
        ? params.studentIds.slice().sort().join(',')
        : '',
      params.gradeLevels && params.gradeLevels.length > 0
        ? params.gradeLevels.slice().sort().join(',')
        : '',
      params.feeStructureIds && params.feeStructureIds.length > 0
        ? params.feeStructureIds.slice().sort().join(',')
        : '',
      params.billingPeriod ?? '',
    ],
    queryFn: () => getBulkPreview(schoolId, params),
    enabled,
    staleTime: 30 * 1000,
  })
}

// ============================================================================
// BULK ISSUE INVOICES
// ============================================================================

/**
 * The server refuses more than 100 ids in one bulk-issue request, so the
 * selection goes out in `issueInvoicesInChunks` chunks; a failed chunk does
 * not stop the later ones, and the counts are summed.
 */
export function useBulkIssueInvoices(schoolId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (data: BulkIssueInvoicesDto): Promise<BulkIssueInvoicesResponse> => {
      const { issued, failedIds } = await issueInvoicesInChunks(schoolId, data.invoiceIds)
      return { issued, failed: failedIds.length }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ledgerAuditKeys.all })
      queryClient.invalidateQueries({ queryKey: paymentKeys.invoices(schoolId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.studentAccounts(schoolId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.dashboard(schoolId) })
    },
  })
}

/**
 * A dry run writes nothing. A real run refreshes what a cancel touches even
 * when it fails, since a request that times out may have cancelled some.
 */
export function useBulkCancelDrafts(schoolId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (data: BulkCancelDraftsDto) => bulkCancelDrafts(schoolId, data),
    onSettled: (_result, _error, data) => {
      if (data.dryRun) return
      queryClient.invalidateQueries({ queryKey: ledgerAuditKeys.all })
      queryClient.invalidateQueries({ queryKey: paymentKeys.invoices(schoolId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.studentAccounts(schoolId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.dashboard(schoolId) })
    },
  })
}

/** Issues a whole batch in short requests, reporting progress as it goes. */
export function useIssueInvoicesInChunks(schoolId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      invoiceIds,
      onProgress,
    }: {
      invoiceIds: readonly string[]
      onProgress?: (done: number, total: number) => void
    }) => issueInvoicesInChunks(schoolId, invoiceIds, onProgress),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: paymentKeys.invoices(schoolId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.studentAccounts(schoolId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.dashboard(schoolId) })
    },
  })
}

/** `useBulkPreview`, one request per grade (see `getBulkPreviewByGrade`). */
export function useBulkPreviewByGrade(
  schoolId: string,
  groups: readonly GradePreviewRequest[],
  params: Pick<BulkPreviewParams, 'billingPeriod' | 'academicYear' | 'customLineItems' | 'detail'>,
  options: { enabled?: boolean } = {},
) {
  const enabled = options.enabled !== false && !!schoolId && groups.length > 0
  return useQuery<GradePreview[]>({
    queryKey: [
      ...paymentKeys.invoices(schoolId),
      'bulk-preview-by-grade',
      groups
        .map(
          (g) =>
            `${g.grade}:${g.studentIds ? g.studentIds.slice().sort().join('.') : '*'}:${g.feeStructureIds.slice().sort().join('.')}`,
        )
        .sort()
        .join(','),
      params.billingPeriod ?? '',
      params.academicYear ?? '',
      JSON.stringify(params.customLineItems ?? []),
      params.detail ?? '',
    ],
    queryFn: () => getBulkPreviewByGrade(schoolId, groups, params),
    enabled,
    staleTime: 30 * 1000,
  })
}

// ============================================================================
// DASHBOARD SUMMARY
// ============================================================================

/**
 * `from`/`to` are inclusive days. Invoices are keyed on the day they were
 * issued and `academicYear` (the year's name) filters invoices only; payments
 * are keyed on `paidAt` read as a UTC instant. Each Lambda container caches an
 * answer for five minutes.
 */
export type DashboardSummaryFilters = {
  from?: string
  to?: string
  academicYear?: string
  /** edforge#1768: send with finS6Contracts only. */
  academicYearId?: string
  /** `YYYY-MM` (BS on a BS school); edforge#1768. */
  month?: string
}

export function useDashboardSummary(
  schoolId: string,
  filters?: DashboardSummaryFilters,
  options: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: paymentKeys.dashboard(schoolId, filters),
    queryFn: () => getDashboardSummary(schoolId, filters),
    enabled: !!schoolId && (options.enabled ?? true),
    staleTime: 60 * 1000,
  })
}

// ============================================================================
// PAYMENTS SUMMARY (FIN-8.9)
// ============================================================================

function httpStatusOf(error: unknown): number | undefined {
  return (error as { response?: { status?: number } } | null)?.response?.status
}

/**
 * Payment totals over school-calendar days (`from`/`to` inclusive), net of
 * refunds. Under `paymentKeys.all`, so recording, voiding or refunding a
 * payment reloads them.
 */
export function usePaymentsSummary(schoolId: string, period?: PaymentsSummaryPeriod, options: { enabled?: boolean } = {}) {
  const from = period?.from || undefined
  const to = period?.to || undefined
  const key = { ...(from ? { from } : {}), ...(to ? { to } : {}) }
  return useQuery({
    queryKey: paymentKeys.paymentsSummary(schoolId, key),
    queryFn: () => getPaymentsSummary(schoolId, key),
    enabled: !!schoolId && (options.enabled ?? true),
    staleTime: 30 * 1000,
    retry: (count, error) => {
      const status = httpStatusOf(error)
      if (status !== undefined && status >= 400 && status < 500) return false
      return count < 2
    },
  })
}

// ============================================================================
// STUDENT SEARCH
// ============================================================================

export const studentKeys = {
  all: ['students'] as const,
  search: (schoolId: string, search: string) =>
    [...studentKeys.all, 'search', schoolId, search] as const,
  enrolled: (schoolId: string) =>
    [...studentKeys.all, 'enrolled', schoolId] as const,
  gradeCounts: (schoolId: string) =>
    [...studentKeys.all, 'gradeCounts', schoolId] as const,
  one: (schoolId: string, studentId: string) =>
    [...studentKeys.all, 'one', schoolId, studentId] as const,
  // Family-billing (FB) — student → family group resolution.
  family: (schoolId: string, studentId: string) =>
    [...studentKeys.all, 'studentFamily', schoolId, studentId] as const,
}

export function useSearchStudents(schoolId: string, search: string) {
  return useQuery({
    queryKey: studentKeys.search(schoolId, search),
    // A newer search cancels the read it replaces (S13-14).
    queryFn: ({ signal }) => searchStudents(schoolId, search, undefined, signal),
    enabled: !!schoolId && search.length >= 2,
    staleTime: 60 * 1000,
  })
}

/**
 * Family-billing (FB) — resolve the family group a student belongs to (or
 * null when unaffiliated) plus the sibling set. Read-only; gated on BOTH
 * schoolId and studentId — the academics endpoint REQUIRES ?schoolId= (400s
 * without it), so firing before the active school resolves is a doomed request.
 * schoolId is threaded to getStudentFamily and carried in the queryKey for
 * natural invalidation on school switch.
 */
/** One student of this school; the caller reads a 404 as "no such student". */
export function useStudent(schoolId: string, studentId: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: studentKeys.one(schoolId, studentId),
    queryFn: () => getStudent(studentId, schoolId),
    enabled: !!schoolId && !!studentId && (options.enabled ?? true),
    staleTime: 5 * 60 * 1000,
    retry: false,
  })
}

export function useStudentFamily(schoolId: string, studentId: string | null) {
  return useQuery({
    queryKey: studentKeys.family(schoolId, studentId ?? ''),
    queryFn: () => getStudentFamily(studentId!, schoolId),
    enabled: !!schoolId && !!studentId,
    staleTime: 30 * 1000,
  })
}

/** Every active student at the school, for Bulk Generate's recipient picker. */
export function useEnrolledStudents(schoolId: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: studentKeys.enrolled(schoolId),
    queryFn: () => listAllStudents(schoolId, { status: 'active' }),
    enabled: !!schoolId && (options.enabled ?? true),
    staleTime: 2 * 60 * 1000,
  })
}

/** Active students per grade, from the server; `null` when it can't count them. */
export function useGradeCounts(schoolId: string) {
  return useQuery({
    queryKey: studentKeys.gradeCounts(schoolId),
    queryFn: () => getGradeCounts(schoolId),
    enabled: !!schoolId,
    staleTime: 2 * 60 * 1000,
  })
}

// ============================================================================
// EXPORT INVOICES CSV
// ============================================================================

export function useExportInvoicesCsv() {
  return useMutation({
    mutationFn: (schoolId: string) => exportInvoicesCsv(schoolId),
    onSuccess: (blob, schoolId) => {
      const dateStr = new Date().toISOString().slice(0, 10)
      const filename = `invoices-${schoolId}-${dateStr}.csv`
      const csvBlob = new Blob([blob], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(csvBlob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.style.display = 'none'
      document.body.appendChild(a)
      a.click()
      // Clean up after a short delay to ensure download starts
      setTimeout(() => {
        document.body.removeChild(a)
        URL.revokeObjectURL(url)
      }, 100)
    },
    onError: (error) => {
      throw error instanceof Error
        ? error
        : new Error('Failed to export invoices CSV')
    },
  })
}

// ============================================================================
// EXPORT PAYMENTS CSV
// ============================================================================

export function useExportPaymentsCsv() {
  return useMutation({
    mutationFn: (schoolId: string) => exportPaymentsCsv(schoolId),
    onSuccess: (blob, schoolId) => {
      const dateStr = new Date().toISOString().slice(0, 10)
      const filename = `payments-${schoolId}-${dateStr}.csv`
      const csvBlob = new Blob([blob], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(csvBlob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.style.display = 'none'
      document.body.appendChild(a)
      a.click()
      setTimeout(() => {
        document.body.removeChild(a)
        URL.revokeObjectURL(url)
      }, 100)
    },
    onError: (error) => {
      throw error instanceof Error
        ? error
        : new Error('Failed to export payments CSV')
    },
  })
}

// ============================================================================
// DOWNLOAD RECEIPT PDF (Sprint C.1.6 frontend — retires jspdf+html2canvas)
// ============================================================================

/**
 * Download a payment receipt as a server-rendered PDF.
 *
 * Replaces the prior `jspdf+html2canvas` client-side raster approach in
 * `PaymentReceipt.tsx`. The new server-rendered PDF (via
 * `@aibrains/pdf-renderer` on the finance microservice — Sprint C.1.6
 * backend PR #202) has selectable text + embedded Devanagari fonts +
 * proper BS+AD dual-date rendering + tenant-customized branding,
 * none of which the raster approach could produce.
 *
 * Mirrors `useExportInvoicesCsv` blob-anchor pattern: mutationFn fetches
 * the Blob, onSuccess creates a temporary `<a download>` and clicks it,
 * cleanup after 100ms. Print button on the receipt stays as a fallback
 * through C.5.
 *
 * @example
 *   const downloadReceipt = useDownloadReceiptPdf()
 *   downloadReceipt.mutate({ paymentId: '...', schoolId: '...',
 *                            receiptNumber: 'RCT-2026-001' })
 */
export function useDownloadReceiptPdf() {
  // M1.11 — surface a canonical localized toast on failure so the
  // PaymentReceipt download button stops silently no-op'ing on 4xx/5xx.
  // The hook still re-throws so callers can attach their own onError
  // handling if they want; the toast is purely additive.
  const showPdfError = usePdfErrorToast()
  return useMutation({
    mutationFn: (vars: { paymentId: string; schoolId: string; receiptNumber?: string }) => {
      // M1.10 telemetry — emit `started` at mutation kickoff so the
      // pipeline sees the click even if the network call hangs.
      trackPdfDownloadStarted({ docType: 'receipt', schoolId: vars.schoolId })
      return downloadReceiptPdf(vars.paymentId, vars.schoolId)
    },
    onSuccess: (blob, vars) => {
      trackPdfDownloadSucceeded({
        docType: 'receipt',
        schoolId: vars.schoolId,
        byteSize: blob.size,
      })
      const filename = `${vars.receiptNumber ?? `receipt-${vars.paymentId.slice(0, 8)}`}.pdf`
      // Wrap explicitly with the application/pdf MIME so Safari + Edge
      // honor the .pdf extension on save. The server already sends
      // Content-Type: application/pdf but the Blob constructor here
      // controls the client-side download MIME independent of network.
      const pdfBlob = new Blob([blob], { type: 'application/pdf' })
      const url = URL.createObjectURL(pdfBlob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.style.display = 'none'
      document.body.appendChild(a)
      a.click()
      // Same cleanup window as the CSV export hooks above.
      setTimeout(() => {
        document.body.removeChild(a)
        URL.revokeObjectURL(url)
      }, 100)
    },
    onError: (error, vars) => {
      trackPdfDownloadFailed({ docType: 'receipt', schoolId: vars.schoolId, error })
      showPdfError(error, 'receipt')
      throw error instanceof Error
        ? error
        : new Error('Failed to download receipt PDF')
    },
  })
}

// ============================================================================
// DOWNLOAD INVOICE PDF (Sprint M1.4 — frontend half of C.1.5)
// ============================================================================

/**
 * Download an issued invoice as a server-rendered PDF.
 *
 * Symmetric to `useDownloadReceiptPdf`. Server endpoint is C.1.5
 * (live in prod 2026-05-26). The PDF has selectable text + embedded
 * Devanagari fonts + BS+AD dual-date rendering + tenant-customized
 * branding — none of which the legacy `window.print()` fallback
 * (still mounted as Print button) produces.
 *
 * Filename defaults to the invoice number when supplied
 * (`INV-2026-001.pdf`), falling back to the first 8 chars of the
 * invoiceId so two PDFs from the same browser session don't collide
 * in the user's downloads folder.
 *
 * @example
 *   const downloadInvoice = useDownloadInvoicePdf()
 *   downloadInvoice.mutate({ schoolId: '...', invoiceId: '...',
 *                            invoiceNumber: 'INV-2026-001' })
 */
export function useDownloadInvoicePdf() {
  // M1.11 — same canonical toast as the receipt hook above.
  const showPdfError = usePdfErrorToast()
  return useMutation({
    mutationFn: (vars: { schoolId: string; invoiceId: string; invoiceNumber?: string }) => {
      // M1.10 telemetry — see receipt hook above for rationale.
      trackPdfDownloadStarted({ docType: 'invoice', schoolId: vars.schoolId })
      return downloadInvoicePdf(vars.schoolId, vars.invoiceId)
    },
    onSuccess: (blob, vars) => {
      trackPdfDownloadSucceeded({
        docType: 'invoice',
        schoolId: vars.schoolId,
        byteSize: blob.size,
      })
      // Use `.trim() ||` (NOT `??`) so empty/whitespace invoiceNumber
      // strings — which sometimes leak from optional form fields —
      // fall back to the id-derived name instead of producing ".pdf".
      // Optional-chain on invoiceId is defense against a `as any` cast
      // bypassing the TS-required prop; `unknown` is a stable last
      // resort so we never crash building the download filename.
      const trimmedNumber = vars.invoiceNumber?.trim()
      const idSlice = vars.invoiceId?.slice(0, 8) ?? 'unknown'
      const filename = `${trimmedNumber || `invoice-${idSlice}`}.pdf`
      // Wrap with explicit application/pdf MIME so Safari + Edge honor
      // the .pdf extension on save — same reasoning as the receipt
      // hook above.
      const pdfBlob = new Blob([blob], { type: 'application/pdf' })
      const url = URL.createObjectURL(pdfBlob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.style.display = 'none'
      document.body.appendChild(a)
      a.click()
      // Mirror the receipt hook's cleanup window. Revoking immediately
      // races Safari's download-initiation; 100ms is the documented
      // safe window across browsers.
      setTimeout(() => {
        if (typeof document !== 'undefined' && document.body.contains(a)) {
          document.body.removeChild(a)
        }
        URL.revokeObjectURL(url)
      }, 100)
    },
    onError: (error, vars) => {
      trackPdfDownloadFailed({ docType: 'invoice', schoolId: vars.schoolId, error })
      showPdfError(error, 'invoice')
      throw error instanceof Error
        ? error
        : new Error('Failed to download invoice PDF')
    },
  })
}
