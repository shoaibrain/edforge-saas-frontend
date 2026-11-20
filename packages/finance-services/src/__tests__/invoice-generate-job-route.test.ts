/**
 * Route-shape guard: a bulk invoice-generate job is read from
 * GET /finance/jobs/:jobId. The school-scoped path the page used before
 * does not exist and API Gateway answered it with 403.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const apiGet = vi.fn()
vi.mock('@edforge/api-client', () => ({ apiGet: (...a: unknown[]) => apiGet(...a), apiPost: vi.fn() }))

import { getAsyncBulkJob, getInvoiceGenerateJob } from '../services/async-bulk-jobs.service'

beforeEach(() => apiGet.mockReset())

describe('invoice generate job', () => {
  it('reads /finance/jobs/:jobId and maps the counters and drafts', async () => {
    apiGet.mockResolvedValueOnce({
      jobId: 'j1',
      status: 'succeeded',
      counters: { requested: 41, succeeded: 39, failed: 0, skipped: 2 },
      invoiceIds: ['a', 'b'],
      skippedStudents: [{ studentId: 's', reason: 'duplicate' }],
      createdAt: 'c',
      updatedAt: 'u',
    })
    const job = await getInvoiceGenerateJob('j1')
    expect(apiGet).toHaveBeenCalledWith('/finance/jobs/j1')
    expect(job).toMatchObject({ status: 'succeeded', totalRecords: 41, succeeded: 39, skipped: 2, failed: 0, invoiceIds: ['a', 'b'] })
  })

  it('getAsyncBulkJob for invoices goes to the same route; a failed job carries its last error', async () => {
    apiGet.mockResolvedValueOnce({ jobId: 'j2', status: 'failed', counters: { requested: 3, succeeded: 0, failed: 3, skipped: 0 }, errors: [{ message: 'first' }, { message: 'boom' }], createdAt: 'c', updatedAt: 'u' })
    const job = await getAsyncBulkJob('s-1', 'invoices', 'j2')
    expect(apiGet).toHaveBeenCalledWith('/finance/jobs/j2')
    expect(job.error).toBe('boom')
  })
})
