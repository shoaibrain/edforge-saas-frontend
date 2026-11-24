/**
 * Async-job types for the finance D1–D4 framework.
 *
 * Backend repo: claude/finance-d1-d4-async-job-framework (PR #339).
 * Mirrors the established IEMIS-import async pattern (apps/academics →
 * iemis-import.types.ts) but is a separate type tree because finance
 * jobs are per-record dispatch (one input row → one outcome row) rather
 * than the IEMIS file-row shape.
 *
 * All four POST endpoints return AsyncBulkJobAck (202) and clients poll
 * GET /finance/.../jobs/:jobId for the AsyncBulkJobResult terminal row.
 * The result shape is intentionally generic — job-type-specific extra
 * counters (e.g. `delivered` vs `bounced` for sends) live in a typed
 * `meta` bag rather than being part of the canonical envelope.
 */

export type AsyncBulkJobStatus = 'queued' | 'running' | 'succeeded' | 'failed'

/** 202 ack returned synchronously by every D1–D4 POST. */
export interface AsyncBulkJobAck {
  jobId: string
  status: 'queued'
  totalRecords: number
}

export interface AsyncBulkJobFailure {
  recordId: string
  reason: string
}

/**
 * Terminal / polling shape returned by GET /finance/.../jobs/:jobId.
 *
 * `succeeded + failed + skipped === totalRecords` on terminal states.
 * `failures[]` is capped server-side (typically 50) to keep responses
 * small; UI should never assume failures.length === failed.
 */
export interface AsyncBulkJobResult {
  jobId: string
  status: AsyncBulkJobStatus
  totalRecords: number
  succeeded: number
  failed: number
  skipped: number
  failures?: AsyncBulkJobFailure[]
  /** An invoice-generate job's drafts, once it succeeded (shoaibrain/edforge#537). */
  invoiceIds?: string[]
  /** An invoice-generate job's skipped students, once it succeeded (shoaibrain/edforge#537). */
  skippedStudents?: Array<{
    studentId: string
    reason: 'duplicate' | 'zero_total' | 'agreement_blocked' | 'no_applicable_fees'
    invoiceId?: string
  }>
  startedAt?: string
  completedAt?: string
  durationMs?: number
  /** Top-level error message when status === 'failed' (job didn't start). */
  error?: string
  createdAt: string
  updatedAt: string
}
