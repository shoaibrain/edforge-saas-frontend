/**
 * The bulk invoice-generate job poller. Every finance job is served at
 * `GET /finance/jobs/:jobId`. The D1–D4 bulk-send routes this file used to call
 * do not exist on the backend.
 */

import { apiGet } from '@edforge/api-client'
import type { AsyncBulkJobResult } from '../types/async-jobs'

/** The finance job row as `GET /finance/jobs/:jobId` returns it; a finished generate job also carries its drafts. */
interface FinanceJobRowWithResult {
  jobId: string
  status: AsyncBulkJobResult['status']
  counters?: { requested?: number; succeeded?: number; failed?: number; skipped?: number }
  failedStudentIds?: string[]
  errors?: Array<{ at?: string; message?: string }>
  invoiceIds?: string[]
  skippedStudents?: AsyncBulkJobResult['skippedStudents']
  startedAt?: string
  completedAt?: string
  createdAt: string
  updatedAt: string
}

/**
 * A bulk invoice-generate job. The backend serves every finance job at
 * `GET /finance/jobs/:jobId` (no school in the path, so job ids can't be
 * probed across schools); `/finance/schools/:s/invoices/jobs/:id` does not
 * exist and API Gateway answers it with 403.
 */
export async function getInvoiceGenerateJob(jobId: string): Promise<AsyncBulkJobResult> {
  const row = await apiGet<FinanceJobRowWithResult>(`/finance/jobs/${jobId}`)
  const c = row.counters ?? {}
  const lastError = row.errors?.length ? row.errors[row.errors.length - 1]?.message : undefined
  return {
    jobId: row.jobId ?? jobId,
    status: row.status,
    totalRecords: c.requested ?? 0,
    succeeded: c.succeeded ?? 0,
    failed: c.failed ?? 0,
    skipped: c.skipped ?? 0,
    failures: (row.failedStudentIds ?? []).map((recordId) => ({ recordId, reason: lastError ?? '' })),
    invoiceIds: row.invoiceIds,
    skippedStudents: row.skippedStudents,
    startedAt: row.startedAt,
    completedAt: row.completedAt,
    error: row.status === 'failed' ? lastError : undefined,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}
