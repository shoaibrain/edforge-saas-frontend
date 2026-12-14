/**
 * Invoices Service
 *
 * API client for invoice operations (CRUD, generation, filtering).
 */

import { api, apiGet, apiPost, apiPatch, apiPostWithStatus } from '@edforge/api-client'
import type { InvoicePreviewBlocker, InvoicePreviewLine, InvoicePreviewNotice } from './billing-resolution.service'
import type {
  CreateChargeAdjustmentDto,
  Invoice,
  InvoiceFilterDto,
  GenerateInvoiceDto,
  UpdateInvoiceDto,
  StudentAccount,
  StudentAccountSummary,
  StudentLedgerEntry,
  InvoiceProvenance,
  AccountStatement,
  InvoiceStatus,
} from '@edforge/types'
import type {
  FinanceListQueryParams,
  FinancePaginatedResponse,
  StudentAccountListParams,
} from '../types/pagination'
import { normalizeFinanceListResponse } from '../utils/normalize-finance-list-response'

export type { FinancePaginatedResponse } from '../types/pagination'

export type InvoiceListParams = InvoiceFilterDto & FinanceListQueryParams

// ============================================================================
// INVOICE QUERIES
// ============================================================================

/** A status list goes to the server as one comma list (`issued,partially_paid,overdue`). */
function statusParam(status: InvoiceStatus | InvoiceStatus[] | undefined): string | undefined {
  if (!status) return undefined
  return Array.isArray(status) ? (status.length > 0 ? status.join(',') : undefined) : status
}

export async function getInvoices(
  schoolId: string,
  filters?: InvoiceListParams,
): Promise<FinancePaginatedResponse<Invoice>> {
  const params = filters && Array.isArray(filters.status) ? { ...filters, status: statusParam(filters.status) } : filters
  const response = await apiGet<FinancePaginatedResponse<Invoice> | Invoice[]>(
    `/finance/schools/${schoolId}/invoices`,
    params as Record<string, unknown>,
  )
  return normalizeFinanceListResponse(response)
}

/** Filters of `GET …/invoices/totals`: the list's, plus date bounds and the month axis. */
export interface InvoiceTotalsParams {
  status?: InvoiceStatus[]
  studentId?: string
  academicYear?: string
  gradeLevel?: string
  search?: string
  agreementChainId?: string
  /** Inclusive AD dates on `dueDate`. */
  dueFrom?: string
  dueTo?: string
  /** Inclusive AD dates on `issuedDate`. */
  issuedFrom?: string
  issuedTo?: string
  /** `byMonth` by due month (default) or issue month. */
  monthBy?: 'due' | 'issued'
}

export interface InvoiceTotalsFigure {
  count: number
  /** Σ grandTotal, whatever the status. */
  billed: number
  /** Σ amountPaid. */
  collected: number
  /** Σ amountDue of open invoices only. */
  owed: number
}

/** Totals of every invoice the list returns for the same filters (shared-types `invoiceTotalsResponseSchema`). */
export interface InvoiceTotals extends InvoiceTotalsFigure {
  schoolId: string
  /** The school's today. */
  asOf: string
  calendarSystem: 'bikram_sambat' | 'gregorian'
  monthBy: 'due' | 'issued'
  /** One row per stored status; rows never overlap. */
  byStatus: Array<InvoiceTotalsFigure & { status: InvoiceStatus }>
  /** Issued + partially paid + overdue. */
  open: InvoiceTotalsFigure
  /** Open invoices due before `asOf`. */
  late: InvoiceTotalsFigure
  /** `month` is YYYY-MM in the school's calendar; `startDate`/`endDate` its first and last AD days. */
  byMonth: Array<InvoiceTotalsFigure & { month: string; startDate: string; endDate: string }>
  byPeriod: Array<{ billingPeriodKey: string; gradeLevel?: string; invoices: number; students: number; drafts: number }>
  /** The read stopped at its budget: every figure is partial. */
  truncated: boolean
}

export async function getInvoiceTotals(schoolId: string, params: InvoiceTotalsParams): Promise<InvoiceTotals> {
  const query: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(params)) {
    if (key === 'status') continue
    if (value !== undefined && value !== '') query[key] = value
  }
  const status = statusParam(params.status)
  if (status) query.status = status
  return apiGet<InvoiceTotals>(`/finance/schools/${schoolId}/invoices/totals`, query)
}

/** `GET …/invoices/totals?by=dueDate` (edforge#1766): open money by due date for a range. */
export interface InvoicesDueResponse {
  schoolId: string
  from: string
  to: string
  asOf: string
  items: Array<{ dueDate: string; openAmount: number; invoiceCount: number; studentCount: number }>
  totalOpen: number
  truncated: boolean
}

/** Send only with finS5Contracts: a server without it ignores `by` and answers the ordinary totals. */
export async function getInvoicesDue(schoolId: string, range: { from: string; to: string }): Promise<InvoicesDueResponse> {
  return apiGet<InvoicesDueResponse>(`/finance/schools/${schoolId}/invoices/totals`, { by: 'dueDate', from: range.from, to: range.to })
}

export async function getInvoice(
  schoolId: string,
  invoiceId: string,
): Promise<Invoice> {
  return apiGet<Invoice>(`/finance/schools/${schoolId}/invoices/${invoiceId}`)
}

/**
 * Family-billing (FB) — per-line provenance for an invoice: whether each
 * line came from the fee catalog, an agreement, or a custom line, plus any
 * operator override that bypassed a fee structure at generate time.
 * GET /finance/schools/:schoolId/invoices/:invoiceId/provenance
 */
export async function getInvoiceProvenance(
  schoolId: string,
  invoiceId: string,
): Promise<InvoiceProvenance> {
  return apiGet<InvoiceProvenance>(
    `/finance/schools/${schoolId}/invoices/${invoiceId}/provenance`,
  )
}

// ============================================================================
// INVOICE MUTATIONS
// ============================================================================

/**
 * Generate a single invoice.
 *
 * Family-billing (FB): when an active agreement already covers the student
 * for the requested fee types, the backend rejects with
 * 409 `AGREEMENT_ACTIVE` (body carries `agreementId`, `existingInvoiceId`,
 * `coveredFeeTypes`). Pass `opts.overrideAgreement` to bypass the guard and
 * bill from the fee catalog anyway — the service posts
 * `{ ...data, overrideAgreement: true }` on the same route.
 *
 * Every create carries an `Idempotency-Key`. Callers pass one key per
 * submission so a double click or a retry after a lost answer creates one
 * invoice; the server refuses a create without the header (FIN-2.13).
 */
export async function generateInvoice(
  schoolId: string,
  data: GenerateInvoiceDto,
  opts?: { overrideAgreement?: boolean; overrideReason?: string; idempotencyKey?: string },
): Promise<Invoice> {
  // FIN-AG.6 — the server refuses an override without a reason of 10+ characters.
  const body = opts?.overrideAgreement
    ? { ...data, overrideAgreement: true, ...(opts.overrideReason ? { overrideReason: opts.overrideReason.trim() } : {}) }
    : data
  return apiPost<Invoice, GenerateInvoiceDto & { overrideAgreement?: boolean; overrideReason?: string }>(
    `/finance/schools/${schoolId}/invoices`,
    body,
    { headers: { 'Idempotency-Key': opts?.idempotencyKey ?? crypto.randomUUID() } },
  )
}

export async function updateInvoice(
  schoolId: string,
  invoiceId: string,
  data: UpdateInvoiceDto,
): Promise<Invoice> {
  return apiPatch<Invoice, UpdateInvoiceDto>(
    `/finance/schools/${schoolId}/invoices/${invoiceId}`,
    data,
  )
}

/**
 * FIN-AG.7 — a draft an active agreement now covers is refused with 409
 * `AGREEMENT_COVERS_DRAFT`; `opts.overrideAgreement` with a reason issues it anyway.
 */
export async function issueInvoice(
  schoolId: string,
  invoiceId: string,
  opts?: { overrideAgreement?: boolean; overrideReason?: string },
): Promise<Invoice> {
  return apiPost<Invoice, { overrideAgreement: true; overrideReason?: string } | undefined>(
    `/finance/schools/${schoolId}/invoices/${invoiceId}/issue`,
    opts?.overrideAgreement
      ? { overrideAgreement: true, overrideReason: opts.overrideReason?.trim() }
      : (undefined as any),
  )
}

/**
 * Cancel an invoice. The reason goes into the status history as `reason`; it
 * never touches the invoice's own notes.
 */
export async function cancelInvoice(
  schoolId: string,
  invoiceId: string,
  reason: string,
): Promise<Invoice> {
  return apiPatch<Invoice, { status: 'cancelled'; reason: string }>(
    `/finance/schools/${schoolId}/invoices/${invoiceId}`,
    { status: 'cancelled', reason: reason.trim() },
  )
}

export interface CancelInvoicesResult {
  cancelled: string[]
  failed: { invoiceId: string; error: unknown }[]
}

/**
 * Cancel `invoiceIds` one request each, in order, with the same reason. The
 * server has no bulk cancel for chosen invoices, so a refusal is kept with
 * its invoice and the rest still run.
 */
export async function cancelInvoicesOneByOne(
  schoolId: string,
  invoiceIds: readonly string[],
  reason: string,
  onProgress?: (done: number, total: number) => void,
): Promise<CancelInvoicesResult> {
  const result: CancelInvoicesResult = { cancelled: [], failed: [] }
  for (const invoiceId of invoiceIds) {
    try {
      await cancelInvoice(schoolId, invoiceId, reason)
      result.cancelled.push(invoiceId)
    } catch (error) {
      result.failed.push({ invoiceId, error })
    }
    onProgress?.(result.cancelled.length + result.failed.length, invoiceIds.length)
  }
  return result
}

/**
 * Lower an issued charge (FIN-5.6). A concession: the server allows it only
 * while charge adjustments are on, and only for the Principal or a TenantAdmin.
 */
export async function adjustInvoiceCharge(
  schoolId: string,
  invoiceId: string,
  data: CreateChargeAdjustmentDto,
): Promise<Invoice> {
  return apiPost<Invoice, CreateChargeAdjustmentDto>(
    `/finance/schools/${schoolId}/invoices/${invoiceId}/adjustments`,
    { amount: data.amount, reason: data.reason.trim(), idempotencyKey: data.idempotencyKey },
  )
}

// ============================================================================
// STUDENT ACCOUNTS
// ============================================================================

/**
 * List student billing accounts. `studentId` resolves one student's account
 * at this school by key (and comes back with the academics name and grade);
 * `search` matches student names and numbers across every account.
 */
export async function getStudentAccounts(
  schoolId: string,
  params?: StudentAccountListParams,
): Promise<FinancePaginatedResponse<StudentAccount>> {
  const response = await apiGet<
    FinancePaginatedResponse<StudentAccount> | StudentAccount[]
  >(`/finance/schools/${schoolId}/student-accounts`, params as Record<string, unknown>)
  return normalizeFinanceListResponse(response)
}

/**
 * School-wide account aggregates for the Student Accounts header.
 *
 * Separate from the list call on purpose: the list is cursor-paginated and
 * carries no count, so header figures derived from loaded rows only ever
 * describe the pages fetched so far.
 */
export async function getStudentAccountSummary(
  schoolId: string,
  params?: Pick<StudentAccountListParams, 'enrollment'>,
): Promise<StudentAccountSummary> {
  return apiGet<StudentAccountSummary>(
    `/finance/schools/${schoolId}/student-accounts/summary`,
    params?.enrollment ? { enrollment: params.enrollment } : undefined,
  )
}

export async function getStudentLedger(
  schoolId: string,
  accountId: string,
  params?: FinanceListQueryParams,
): Promise<FinancePaginatedResponse<StudentLedgerEntry>> {
  const response = await apiGet<
    FinancePaginatedResponse<StudentLedgerEntry> | StudentLedgerEntry[]
  >(
    `/finance/schools/${schoolId}/student-accounts/${accountId}/ledger`,
    params as Record<string, unknown>,
  )
  return normalizeFinanceListResponse(response)
}

// ============================================================================
// BULK OPERATIONS
// ============================================================================

/** Why a batch left a student out (shoaibrain/edforge#537). */
export interface BulkSkippedStudent {
  studentId: string
  reason: 'duplicate' | 'zero_total' | 'agreement_blocked' | 'no_applicable_fees'
  /** The existing invoice (`duplicate`), or the agreement's (`agreement_blocked`). */
  invoiceId?: string
}

export interface BulkGenerateInvoiceResponse {
  generated: number
  skipped: number
  invoiceIds?: string[]
  /** Absent from a backend older than shoaibrain/edforge#537. */
  skippedStudents?: BulkSkippedStudent[]
  errors?: { studentId: string; reason: string }[] | string[]
  /** Sprint C — populated when caller used grades/legacy paths; mirrors resolvedStudentCount on the BE. */
  resolvedStudentCount?: number
}

/**
 * Sprint E — async worker branch on `bulk-generate`.
 *
 * The BE returns 202 + { jobId } when the resolved student count exceeds
 * the sync threshold (currently 25) OR the caller opts in with
 * `?async=true`. Worker creates DRAFT invoices (operator-review by
 * design — operator clicks Issue to dispatch). Poll via
 * `useAsyncBulkJob(schoolId, 'invoices', jobId)` until terminal.
 */
export type BulkGenerateResult =
  | ({ mode: 'sync' } & BulkGenerateInvoiceResponse)
  | { mode: 'async'; jobId: string }

export interface BulkGenerateOptions {
  /**
   * Opt into the async worker path regardless of resolved student count.
   * Sent as `?async=true`. When omitted, the BE picks sync vs async by
   * the configured threshold (>25 students → async).
   */
  async?: boolean
  /**
   * Value for the required `Idempotency-Key` header.
   *
   * The route is `@Idempotent()` on the server, which both REQUIRES the
   * header (a request without it is rejected 400) and uses it to
   * deduplicate a double submit. Callers should therefore keep one key for
   * one submission and reuse it when retrying that same submission —
   * minting a fresh key per attempt satisfies the header check but
   * defeats the deduplication it exists for. Defaults to a new UUID.
   */
  idempotencyKey?: string
}

/**
 * Sprint C Phase 1 — three operator-facing modes (single object schema +
 * .refine() on the BE per `bulkGenerateInvoiceSchema`). All shapes share
 * the base fields; only `studentIds[]` / `gradeLevels[]` differ.
 *
 *   - selectionMode 'students' → flat studentIds[]
 *   - selectionMode 'grades'   → gradeLevels[] (or ['ALL']) → server resolves
 *   - selectionMode omitted    → legacy flat studentIds[]
 */
export interface BulkGenerateInvoiceDto {
  selectionMode?: 'students' | 'grades'
  studentIds?: string[]
  gradeLevels?: string[]
  academicYear: string
  billingPeriod?: string
  feeStructureIds: string[]
  dueDate: string
  notes?: string
  /** Sprint C Phase 1 — operator-supplied ad-hoc line items. Cap 10 BE-side. */
  customLineItems?: Array<{ name: string; amount: number; feeType: string }>
  /** Sprint C Phase 1 — when true, BE pre-filter drops zero-total students. */
  skipZeroTotal?: boolean
  /** Send `false` for invoices that state their own charges only. */
  includeBalanceBroughtForward?: boolean
}

/**
 * Sprint C kept the simple Promise<BulkGenerateInvoiceResponse> signature
 * because there was only one return shape. Sprint E.5 widens to a
 * discriminated union — the BE now returns either:
 *
 *   - 200 + { generated, skipped, errors, resolvedStudentCount }     (sync)
 *   - 202 + { jobId }                                                (async)
 *
 * The shapes are disjoint, so we use the HTTP status code (not body
 * inspection) to pick the mode. `apiPostWithStatus` returns the raw
 * status alongside the unwrapped body — kept off the standard `apiPost`
 * path to avoid widening every caller's return type for a one-call need.
 */
export async function bulkGenerateInvoices(
  schoolId: string,
  data: BulkGenerateInvoiceDto,
  options: BulkGenerateOptions = {},
): Promise<BulkGenerateResult> {
  const url = `/finance/schools/${schoolId}/invoices/bulk-generate`
  const config = {
    headers: { 'Idempotency-Key': options.idempotencyKey ?? crypto.randomUUID() },
    ...(options.async ? { params: { async: true } } : {}),
  }
  const { status, data: body } = await apiPostWithStatus<
    BulkGenerateInvoiceResponse | { jobId: string },
    BulkGenerateInvoiceDto
  >(url, data, config)
  if (status === 202) {
    return { mode: 'async', jobId: (body as { jobId: string }).jobId }
  }
  return { mode: 'sync', ...(body as BulkGenerateInvoiceResponse) }
}

// ============================================================================
// BULK PREVIEW (Sprint C.6 + Phase 1 segment counters)
// ============================================================================

export interface BulkPreviewParams {
  selectionMode?: 'students' | 'grades'
  studentIds?: string[]
  gradeLevels?: string[]
  feeStructureIds?: string[]
  billingPeriod?: string
  /** Required with `detail`. */
  academicYear?: string
  /** Priced into each student's lines with `detail`, as the run will bill them. */
  customLineItems?: Array<{ name: string; amount: number; feeType: string }>
  /** `'lines'`: each student row carries the server's resolved invoice lines. */
  detail?: 'lines'
}

export interface BulkPreviewResponse {
  studentCount: number
  eligibleCount: number
  duplicateCount: number
  estimatedDurationSec: number
  /**
   * Sprint C Phase 1 — three derivable-segment counters powering the wizard
   * Step 1 rail. Each is optional (best-effort BE-side; undefined when the
   * underlying query fails OR — for studentsNotBilledThisPeriod — when no
   * billingPeriod was supplied). Frontend renders as "—" on undefined.
   */
  studentsWithBalance?: number
  studentsNotBilledThisPeriod?: number
  studentsNewAdmission?: number
  /**
   * Family-billing (FB) — per-student billing-source breakdown so the wizard
   * can flag which students in the batch will be priced via an agreement vs
   * the standard catalog. Optional (best-effort BE-side). The backend emits
   * this under the key `students` (invoices.controller.ts bulk-preview).
   */
  students?: Array<{
    studentId: string
    /** With `detail=lines`, from a backend that names its rows. */
    studentName?: string
    studentNumber?: string
    gradeLevel?: string | null
    billingSource: 'standard' | 'agreement' | 'mixed'
    coveredFeeTypes?: string[]
    /**
     * #465 — the requested fee structures this student's agreement replaces
     * and what replaces them, so a batch totals as
     *   catalog(requested NOT suppressed) + agreementAmount
     * instead of pricing agreement-covered students at catalog rates.
     */
    suppressedFeeStructureIds?: string[]
    agreementAmount?: number
    /** The agreement already priced this term — generation will reject. */
    agreementBlocked?: boolean
    /** With `detail=lines`: what the server will do with this student. */
    status?: 'billable' | 'duplicate' | 'agreement_blocked' | 'no_applicable_fees' | 'zero_total' | 'unavailable'
    /** With status `unavailable`: why the server could not check this student. Not in `totals`. */
    error?: string
    /** The invoice that already bills the student; `status` is that invoice's (a draft or issued and later). */
    duplicateInvoice?: { invoiceId: string; invoiceNumber: string; status?: InvoiceStatus }
    lines?: InvoicePreviewLine[]
    total?: number
    /** With `detail=lines`: what the one-student preview would say, e.g. ALREADY_PRICED_BY_AGREEMENT. */
    notices?: InvoicePreviewNotice[]
    /** With `detail=lines`: what stops a fee, e.g. FEE_PRICED_BY_AGREEMENT. */
    blockers?: InvoicePreviewBlocker[]
  }>
  /** With `detail=lines`: the batch as the server will bill it. */
  totals?: { invoices: number; students: number; total: number }
  /** #465 — how many students are blocked by the once-per-term guard. */
  agreementBlockedCount?: number
  /**
   * Who is already billed for the period, and on which invoice
   * (shoaibrain/edforge#537); `duplicateCount` is its length. Absent from an
   * older backend. `status` is that invoice's status, so a draft can be told
   * from an issued invoice; absent from a backend before it.
   */
  duplicates?: Array<{ studentId: string; invoiceId: string; invoiceNumber: string; status?: InvoiceStatus }>
  /**
   * shoaibrain/edforge#477 — how many students no requested fee structure
   * applies to, because their grade is excluded from every one of them.
   * Generation skips these rather than billing them, so they are outside
   * `eligibleCount`. Optional: absent from a backend older than that fix.
   */
  noApplicableFeesCount?: number
}

/**
 * The ids travel in the query string, and API Gateway rejects a request whose
 * request line plus headers exceed 10,240 bytes. An id costs 37 bytes; the JWT,
 * cookies and the Vercel proxy's headers take most of the rest. 50 ids keeps
 * a chunk near 2 KB.
 */
export const PREVIEW_CHUNK_SIZE = 50
const PREVIEW_CONCURRENCY = 3

/**
 * GET /finance/schools/:schoolId/invoices/bulk-preview
 *
 * Read-only — same resolution + duplicate-detection as bulk-generate but
 * NO DDB writes. Query params are CSV strings (NOT repeated array syntax)
 * to keep the route shape consistent with the BE's CSV-based parser.
 *
 * Empty / undefined fields are omitted from the URL so the BE sees only
 * the explicitly-supplied filters. A selection larger than one chunk is
 * previewed chunk by chunk and merged (see `mergeBulkPreviews`).
 */
export async function getBulkPreview(
  schoolId: string,
  params: BulkPreviewParams,
): Promise<BulkPreviewResponse> {
  const ids = params.studentIds ?? []
  if (params.selectionMode === 'grades' || ids.length <= PREVIEW_CHUNK_SIZE) {
    return fetchBulkPreview(schoolId, params)
  }

  const chunks: string[][] = []
  for (let i = 0; i < ids.length; i += PREVIEW_CHUNK_SIZE) {
    chunks.push(ids.slice(i, i + PREVIEW_CHUNK_SIZE))
  }
  const parts: BulkPreviewResponse[] = new Array(chunks.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(PREVIEW_CONCURRENCY, chunks.length) }, async () => {
      while (next < chunks.length) {
        const i = next++
        parts[i] = await fetchBulkPreview(schoolId, { ...params, studentIds: chunks[i] })
      }
    }),
  )
  return mergeBulkPreviews(parts)
}

/**
 * One grade of a batch: the whole grade, or the students picked from it, with
 * the fees that apply to that grade. Sending only those keeps the server's
 * duplicate check (every requested fee on one invoice) meaningful per grade.
 */
export type GradePreviewRequest =
  | { grade: string; studentIds?: undefined; feeStructureIds: string[] }
  | { grade: string; studentIds: string[]; feeStructureIds: string[] }

export interface GradePreview {
  grade: string
  preview: BulkPreviewResponse
}

/**
 * One preview per grade, so a batch reports its duplicates and eligibility
 * grade by grade. A whole grade is sent as its grade code and the server
 * resolves the students, so that request does not grow with the roster.
 */
export async function getBulkPreviewByGrade(
  schoolId: string,
  groups: readonly GradePreviewRequest[],
  params: Pick<BulkPreviewParams, 'billingPeriod' | 'academicYear' | 'customLineItems' | 'detail'>,
): Promise<GradePreview[]> {
  const out: GradePreview[] = new Array(groups.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(PREVIEW_CONCURRENCY, groups.length) }, async () => {
      while (next < groups.length) {
        const i = next++
        const group = groups[i]
        const request = (p: typeof params) =>
          getBulkPreview(
            schoolId,
            group.studentIds
              ? { ...p, feeStructureIds: group.feeStructureIds, selectionMode: 'students', studentIds: group.studentIds }
              : { ...p, feeStructureIds: group.feeStructureIds, selectionMode: 'grades', gradeLevels: [group.grade] },
          )
        let preview: BulkPreviewResponse
        try {
          preview = await request(params)
        } catch (err) {
          // The server prices at most 500 students per request with lines; a
          // larger grade still gets its counts and duplicates.
          if (!params.detail || !isDetailLimitExceeded(err)) throw err
          preview = await request({ ...params, detail: undefined })
        }
        out[i] = { grade: group.grade, preview }
      }
    }),
  )
  return out
}

function isDetailLimitExceeded(err: unknown): boolean {
  const response = (err as { response?: { status?: number; data?: { code?: unknown } } })?.response
  return response?.status === 413 && response.data?.code === 'BULK_PREVIEW_DETAIL_LIMIT_EXCEEDED'
}

/**
 * Combine previews of disjoint student chunks.
 *
 * Only fields that are per-student counts or rows over the chunk's own ids add
 * up. The three segment counters do not: the server derives them from
 * school-wide reads truncated by a `Limit` that depends on the chunk size, so
 * summing them would report a number no single preview would. They are left
 * undefined, which the wizard renders as "—".
 */
export function mergeBulkPreviews(parts: BulkPreviewResponse[]): BulkPreviewResponse {
  const sum = (pick: (p: BulkPreviewResponse) => number) => parts.reduce((n, p) => n + pick(p), 0)
  const eligibleCount = sum((p) => p.eligibleCount)
  const everyHasStudents = parts.every((p) => p.students !== undefined)
  const everyHasNoApplicable = parts.every((p) => p.noApplicableFeesCount !== undefined)
  const everyHasDuplicates = parts.every((p) => p.duplicates !== undefined)
  return {
    studentCount: sum((p) => p.studentCount),
    eligibleCount,
    duplicateCount: sum((p) => p.duplicateCount),
    // The server's own estimate: ~0.3s per eligible student.
    estimatedDurationSec: Math.max(1, Math.ceil(Math.max(eligibleCount, 0) * 0.3)),
    ...(everyHasStudents
      ? {
          students: parts.flatMap((p) => p.students ?? []),
          agreementBlockedCount: sum((p) => p.agreementBlockedCount ?? 0),
        }
      : {}),
    ...(everyHasNoApplicable ? { noApplicableFeesCount: sum((p) => p.noApplicableFeesCount ?? 0) } : {}),
    ...(everyHasDuplicates ? { duplicates: parts.flatMap((p) => p.duplicates ?? []) } : {}),
    ...(parts.every((p) => p.totals !== undefined)
      ? {
          totals: {
            invoices: sum((p) => p.totals?.invoices ?? 0),
            students: sum((p) => p.totals?.students ?? 0),
            total: Math.round(sum((p) => p.totals?.total ?? 0) * 100) / 100,
          },
        }
      : {}),
  }
}

async function fetchBulkPreview(
  schoolId: string,
  params: BulkPreviewParams,
): Promise<BulkPreviewResponse> {
  const q: Record<string, string> = {}
  if (params.selectionMode) q.selectionMode = params.selectionMode
  if (params.studentIds && params.studentIds.length > 0) {
    q.studentIds = params.studentIds.join(',')
  }
  if (params.gradeLevels && params.gradeLevels.length > 0) {
    q.gradeLevels = params.gradeLevels.join(',')
  }
  if (params.feeStructureIds && params.feeStructureIds.length > 0) {
    q.feeStructureIds = params.feeStructureIds.join(',')
  }
  if (params.billingPeriod) q.billingPeriod = params.billingPeriod
  if (params.academicYear) q.academicYear = params.academicYear
  if (params.customLineItems && params.customLineItems.length > 0) {
    q.customLineItems = JSON.stringify(params.customLineItems)
  }
  if (params.detail) q.detail = params.detail
  return apiGet<BulkPreviewResponse>(
    `/finance/schools/${schoolId}/invoices/bulk-preview`,
    q,
  )
}

export interface BulkIssueInvoicesDto {
  invoiceIds: string[]
}

/** What `POST …/invoices/bulk-issue` returns: counts, and one message per failure. */
export interface BulkIssueInvoicesResponse {
  issued: number
  failed: number
  errors?: string[]
}

export async function bulkIssueInvoices(
  schoolId: string,
  data: BulkIssueInvoicesDto,
): Promise<BulkIssueInvoicesResponse> {
  return apiPost<BulkIssueInvoicesResponse, BulkIssueInvoicesDto>(
    `/finance/schools/${schoolId}/invoices/bulk-issue`,
    data,
  )
}

/**
 * `POST …/invoices/bulk-cancel-drafts` cancels every draft that matches; it
 * cannot be given invoice ids. The server treats a missing `dryRun` as true,
 * so callers always say which they mean.
 */
export interface BulkCancelDraftsDto {
  /** Drafts created at least this many days ago. */
  olderThanDays?: number
  /** The year's name, matched exactly against each invoice's `academicYear`. */
  academicYear?: string
  dryRun: boolean
}

export interface BulkCancelDraftsResult {
  matched: number
  /** 0 on a dry run; on a real run, drafts issued or changed meanwhile are skipped. */
  cancelled: number
  dryRun: boolean
  /** Up to ten of the matching invoice numbers. */
  sample: string[]
}

export async function bulkCancelDrafts(
  schoolId: string,
  data: BulkCancelDraftsDto,
): Promise<BulkCancelDraftsResult> {
  return apiPost<BulkCancelDraftsResult, BulkCancelDraftsDto>(
    `/finance/schools/${schoolId}/invoices/bulk-cancel-drafts`,
    data,
  )
}

/**
 * The server issues a bulk-issue request ten invoices at a time inside one
 * HTTP call, so a whole batch in one request would outlive the API Gateway
 * timeout. 50 per request keeps each call short.
 */
export const ISSUE_CHUNK_SIZE = 50

export interface IssueInChunksResult {
  issued: number
  /** Invoices still drafts after the run: retry these. */
  failedIds: string[]
}

/**
 * Issue `invoiceIds` 50 at a time. A chunk whose request fails is not
 * re-sent blind: some of its invoices may have been issued before the
 * failure, and issuing an issued invoice is an error. Its invoices are read
 * back and only the ones still drafts are reported as failed.
 */
export async function issueInvoicesInChunks(
  schoolId: string,
  invoiceIds: readonly string[],
  onProgress?: (done: number, total: number) => void,
): Promise<IssueInChunksResult> {
  let issued = 0
  const failedIds: string[] = []
  for (let i = 0; i < invoiceIds.length; i += ISSUE_CHUNK_SIZE) {
    const chunk = invoiceIds.slice(i, i + ISSUE_CHUNK_SIZE)
    try {
      const result = await bulkIssueInvoices(schoolId, { invoiceIds: chunk })
      const chunkIssued = Math.min(chunk.length, Math.max(0, Number(result?.issued) || 0))
      issued += chunkIssued
      if (chunkIssued < chunk.length) {
        const stillDraft = await draftsAmong(schoolId, chunk)
        failedIds.push(...stillDraft)
      }
    } catch {
      const stillDraft = await draftsAmong(schoolId, chunk)
      issued += chunk.length - stillDraft.length
      failedIds.push(...stillDraft)
    }
    onProgress?.(Math.min(i + chunk.length, invoiceIds.length), invoiceIds.length)
  }
  return { issued, failedIds }
}

/** The invoices among `ids` that are still drafts; unreadable ones count as drafts. */
async function draftsAmong(schoolId: string, ids: readonly string[]): Promise<string[]> {
  const states = await Promise.all(
    ids.map(async (id) => {
      try {
        const invoice = await getInvoice(schoolId, id)
        return invoice.status === 'draft' ? id : null
      } catch {
        return id
      }
    }),
  )
  return states.filter((id): id is string => id !== null)
}

// ============================================================================
// INVOICE PDF DOWNLOAD (Sprint M1.3 — frontend half of C.1.5)
// ============================================================================

export async function downloadInvoicePdf(
  schoolId: string,
  invoiceId: string,
): Promise<Blob> {
  try {
    const response = await api.get(
      `/finance/schools/${schoolId}/invoices/${invoiceId}/pdf`,
      { responseType: 'blob', headers: { Accept: 'application/pdf' } },
    )
    if (!response.data || !(response.data instanceof Blob)) {
      throw new Error('Server returned an invalid response for invoice PDF')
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
      throw new Error(parsedMessage || text || 'Failed to download invoice PDF')
    }
    throw error instanceof Error
      ? error
      : new Error('Failed to download invoice PDF')
  }
}

// ============================================================================
// STATEMENT OF ACCOUNT
// ============================================================================

/**
 * Statement of account for a period. Omit `from`/`to` and the server
 * defaults to the current month through today.
 *
 * This is the only document that carries a previous balance — an invoice
 * never does, because EdForge bills open-item and re-charging arrears would
 * demand the same money on two documents.
 */
export async function getAccountStatement(
  schoolId: string,
  accountId: string,
  params?: { from?: string; to?: string },
): Promise<AccountStatement> {
  return apiGet<AccountStatement>(
    `/finance/schools/${schoolId}/student-accounts/${accountId}/statement`,
    params,
  )
}

/**
 * Most lines the server renders into one statement PDF. The server's 422
 * carries the value it enforces (`maxLines`); this copy lets the statement bar
 * warn before asking.
 */
export const STATEMENT_PDF_MAX_LINES = 1000

/** The server refused the PDF (422 `STATEMENT_TOO_LONG`): the period has too many lines. */
export class StatementTooLongError extends Error {
  constructor(
    message: string,
    readonly lineCount: number,
    readonly maxLines: number,
  ) {
    super(message)
    this.name = 'StatementTooLongError'
  }
}

/**
 * The same statement as a PDF.
 *
 * `Accept: application/pdf` is required, not cosmetic: API Gateway only
 * base64-decodes a Lambda proxy response body when the request names a
 * binary media type. Without it the browser receives base64 text.
 */
export async function downloadStatementPdf(
  schoolId: string,
  accountId: string,
  params?: { from?: string; to?: string },
): Promise<Blob> {
  try {
    const response = await api.get(
      `/finance/schools/${schoolId}/student-accounts/${accountId}/statement/pdf`,
      { params, responseType: 'blob', headers: { Accept: 'application/pdf' } },
    )
    if (!response.data || !(response.data instanceof Blob)) {
      throw new Error('Server returned an invalid response for statement PDF')
    }
    return response.data
  } catch (error: any) {
    // An error response on a blob request arrives AS a blob, so the server's
    // actual message is unreadable until it is decoded back to text.
    if (error?.response?.data instanceof Blob) {
      const text = await error.response.data.text()
      let parsedMessage: string | undefined
      let parsed: any
      try {
        parsed = JSON.parse(text)
        if (typeof parsed?.message === 'string') parsedMessage = parsed.message
      } catch {
        // not JSON
      }
      if (parsed?.code === 'STATEMENT_TOO_LONG') {
        throw new StatementTooLongError(
          parsedMessage ?? 'Statement too long for a PDF',
          Number(parsed.lineCount),
          Number(parsed.maxLines) || STATEMENT_PDF_MAX_LINES,
        )
      }
      throw new Error(parsedMessage || text || 'Failed to download statement PDF')
    }
    throw error instanceof Error
      ? error
      : new Error('Failed to download statement PDF')
  }
}

export const invoicesService = {
  getInvoices,
  getInvoice,
  getInvoiceProvenance,
  generateInvoice,
  updateInvoice,
  issueInvoice,
  cancelInvoice,
  getStudentAccounts,
  getStudentLedger,
  getAccountStatement,
  downloadStatementPdf,
  bulkGenerateInvoices,
  bulkIssueInvoices,
  downloadInvoicePdf,
}
