import { describe, it, expect, vi, beforeEach } from 'vitest'

/**
 * Route-shape guard for Sprint C.6 + Phase 1 bulk-preview.
 *
 * Pins the exact URL and query-param encoding the bulk-preview hook
 * sends. CSV-not-array encoding matters: the BE's controller parses
 * `studentIds` via `csv.split(',')`, so a frontend sending
 * `?studentIds=a&studentIds=b` (repeated key) would arrive as the
 * string `'b'` and silently mis-resolve. Pin it here.
 *
 * Also pins the Phase 1 customLineItems + skipZeroTotal forward on the
 * bulk-generate POST body.
 */

vi.mock('@edforge/api-client', () => ({
  apiGet: vi.fn(() => Promise.resolve({})),
  apiPost: vi.fn(() => Promise.resolve({ generated: 0, skipped: 0, errors: [] })),
  // Sprint E.5 — bulkGenerateInvoices switched to apiPostWithStatus to
  // discriminate 200 (sync) vs 202 (async). The Phase-1 body-shape assertions
  // below still target the POST body and URL — both arguments are forwarded
  // verbatim to this helper, so the assertions still hold.
  apiPostWithStatus: vi.fn(() =>
    Promise.resolve({ status: 200, data: { generated: 0, skipped: 0, errors: [] } }),
  ),
}))

import { apiGet, apiPostWithStatus } from '@edforge/api-client'
import {
  getBulkPreview,
  bulkGenerateInvoices,
  mergeBulkPreviews,
  PREVIEW_CHUNK_SIZE,
  type BulkPreviewResponse,
} from '../services/invoices.service'

const mockApiGet = vi.mocked(apiGet)
const mockApiPost = vi.mocked(apiPostWithStatus)

const SCHOOL = 'sch-1'

describe('bulk-preview route shape (Sprint C.6 + Phase 1 counters)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('hits exactly /finance/schools/{schoolId}/invoices/bulk-preview', async () => {
    await getBulkPreview(SCHOOL, { selectionMode: 'students', studentIds: ['a'] })
    expect(mockApiGet).toHaveBeenCalledWith(
      `/finance/schools/${SCHOOL}/invoices/bulk-preview`,
      expect.any(Object),
    )
  })

  it('encodes studentIds[] as a CSV string (NOT a repeated-key array)', async () => {
    await getBulkPreview(SCHOOL, {
      selectionMode: 'students',
      studentIds: ['s1', 's2', 's3'],
    })
    const [, params] = mockApiGet.mock.calls[0]
    expect((params as Record<string, string>).studentIds).toBe('s1,s2,s3')
    expect(Array.isArray((params as Record<string, unknown>).studentIds)).toBe(false)
  })

  it('encodes gradeLevels[] as CSV; encodes feeStructureIds[] as CSV', async () => {
    await getBulkPreview(SCHOOL, {
      selectionMode: 'grades',
      gradeLevels: ['4', '5'],
      feeStructureIds: ['fs1', 'fs2'],
      billingPeriod: '2026-04',
    })
    const [, params] = mockApiGet.mock.calls[0]
    expect(params).toMatchObject({
      selectionMode: 'grades',
      gradeLevels: '4,5',
      feeStructureIds: 'fs1,fs2',
      billingPeriod: '2026-04',
    })
  })

  it('omits empty / undefined params (no &gradeLevels=&studentIds= noise)', async () => {
    await getBulkPreview(SCHOOL, {
      selectionMode: 'students',
      studentIds: ['only'],
      gradeLevels: [], // empty
      // feeStructureIds + billingPeriod absent
    })
    const [, params] = mockApiGet.mock.calls[0]
    expect(params).not.toHaveProperty('gradeLevels')
    expect(params).not.toHaveProperty('feeStructureIds')
    expect(params).not.toHaveProperty('billingPeriod')
  })
})

/**
 * The preview puts every selected id in the query string, so "Select all" at a
 * 607-student school would overflow API Gateway's 10,240-byte request-line +
 * header limit. Large selections are previewed in chunks and merged.
 */
describe('bulk-preview over a selection larger than one request can carry', () => {
  const ids = (n: number) => Array.from({ length: n }, (_, i) => `stu-${i}`)

  function part(over: Partial<BulkPreviewResponse> = {}): BulkPreviewResponse {
    return {
      studentCount: 50,
      eligibleCount: 40,
      duplicateCount: 6,
      estimatedDurationSec: 12,
      studentsWithBalance: 9,
      studentsNotBilledThisPeriod: 3,
      studentsNewAdmission: 1,
      students: [{ studentId: 'x', billingSource: 'standard' }],
      agreementBlockedCount: 2,
      noApplicableFeesCount: 2,
      ...over,
    }
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('splits the ids into chunks that together are exactly the selection', async () => {
    mockApiGet.mockResolvedValue(part())
    const selection = ids(120)

    await getBulkPreview(SCHOOL, { selectionMode: 'students', studentIds: selection, feeStructureIds: ['fs1'] })

    const sent = mockApiGet.mock.calls.map(([, q]) => (q as Record<string, string>).studentIds.split(','))
    expect(sent.map((c) => c.length)).toEqual([50, 50, 20])
    expect(sent.flat()).toEqual(selection)
    for (const [, q] of mockApiGet.mock.calls) {
      expect(q).toMatchObject({ selectionMode: 'students', feeStructureIds: 'fs1' })
    }
  })

  it('keeps at most three requests in flight', async () => {
    let inFlight = 0
    let peak = 0
    mockApiGet.mockImplementation(async () => {
      inFlight++
      peak = Math.max(peak, inFlight)
      await new Promise((r) => setTimeout(r, 1))
      inFlight--
      return part()
    })

    await getBulkPreview(SCHOOL, { selectionMode: 'students', studentIds: ids(7 * PREVIEW_CHUNK_SIZE) })

    expect(mockApiGet).toHaveBeenCalledTimes(7)
    expect(peak).toBe(3)
  })

  it('sends a selection that fits in one request unchanged, with every counter', async () => {
    const whole = part({ studentCount: 50 })
    mockApiGet.mockResolvedValueOnce(whole)

    const result = await getBulkPreview(SCHOOL, { selectionMode: 'students', studentIds: ids(PREVIEW_CHUNK_SIZE) })

    expect(mockApiGet).toHaveBeenCalledTimes(1)
    expect((mockApiGet.mock.calls[0][1] as Record<string, string>).studentIds).toBe(ids(PREVIEW_CHUNK_SIZE).join(','))
    expect(result).toBe(whole)
  })

  it('fails the whole preview when one chunk fails, never returning partial counts', async () => {
    mockApiGet.mockResolvedValueOnce(part()).mockRejectedValueOnce(new Error('boom')).mockResolvedValue(part())

    await expect(
      getBulkPreview(SCHOOL, { selectionMode: 'students', studentIds: ids(150) }),
    ).rejects.toThrow('boom')
  })

  it('sums the per-student fields and recomputes the duration from the merged eligible count', () => {
    const merged = mergeBulkPreviews([
      part({ studentCount: 50, eligibleCount: 40, duplicateCount: 6, agreementBlockedCount: 2, noApplicableFeesCount: 2 }),
      part({
        studentCount: 7,
        eligibleCount: 7,
        duplicateCount: 0,
        agreementBlockedCount: 0,
        noApplicableFeesCount: 0,
        students: [{ studentId: 'y', billingSource: 'agreement' }],
      }),
    ])

    expect(merged).toMatchObject({
      studentCount: 57,
      eligibleCount: 47,
      duplicateCount: 6,
      agreementBlockedCount: 2,
      noApplicableFeesCount: 2,
      estimatedDurationSec: Math.ceil(47 * 0.3),
    })
    expect(merged.students?.map((s) => s.studentId)).toEqual(['x', 'y'])
  })

  it('leaves the segment counters unknown, because they do not add up across chunks', () => {
    const merged = mergeBulkPreviews([part(), part()])

    expect(merged.studentsWithBalance).toBeUndefined()
    expect(merged.studentsNotBilledThisPeriod).toBeUndefined()
    expect(merged.studentsNewAdmission).toBeUndefined()
  })

  it('drops the student rows and their blocked count together when any chunk lacks them', () => {
    const merged = mergeBulkPreviews([part(), part({ students: undefined, agreementBlockedCount: undefined })])

    expect(merged).not.toHaveProperty('students')
    expect(merged).not.toHaveProperty('agreementBlockedCount')
  })

  it('leaves no-applicable-fees unknown when any chunk lacks it', () => {
    const merged = mergeBulkPreviews([part(), part({ noApplicableFeesCount: undefined })])

    expect(merged).not.toHaveProperty('noApplicableFeesCount')
  })
})

describe('bulkGenerateInvoices — Phase 1 customLineItems + skipZeroTotal', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('forwards customLineItems verbatim in the POST body', async () => {
    await bulkGenerateInvoices(SCHOOL, {
      selectionMode: 'students',
      studentIds: ['s1', 's2'],
      academicYear: '2026',
      feeStructureIds: ['fs1'],
      dueDate: '2026-08-15',
      customLineItems: [
        { name: 'Annual picnic', amount: 500, feeType: 'miscellaneous' },
        { name: 'Stationery', amount: 100, feeType: 'library' },
      ],
    })
    const [, body] = mockApiPost.mock.calls[0]
    expect(body).toMatchObject({
      customLineItems: [
        { name: 'Annual picnic', amount: 500, feeType: 'miscellaneous' },
        { name: 'Stationery', amount: 100, feeType: 'library' },
      ],
    })
  })

  /**
   * `feeType` is REQUIRED by the backend (`adHocFeeTypeEnum`). An ad-hoc line
   * used to be free text plus an amount, which is how a receivable could be
   * billed as revenue — "Previous dues — 22,550" on the Kartik invoice. A
   * declared revenue type makes that inexpressible: the enum has no arrears
   * member. Dropping the field on the wire would 400 the whole run, so pin it
   * separately from the verbatim-forwarding case above.
   */
  it('carries feeType on every ad-hoc line', async () => {
    await bulkGenerateInvoices(SCHOOL, {
      selectionMode: 'students',
      studentIds: ['s1'],
      academicYear: '2026',
      feeStructureIds: ['fs1'],
      dueDate: '2026-08-15',
      customLineItems: [{ name: 'Lost library book', amount: 500, feeType: 'library' }],
    })
    const [, body] = mockApiPost.mock.calls[0]
    const lines = (body as { customLineItems: Array<Record<string, unknown>> })
      .customLineItems
    expect(lines).toHaveLength(1)
    for (const line of lines) {
      expect(typeof line.feeType).toBe('string')
      expect(line.feeType).not.toBe('')
      expect(line.feeType).not.toBe('custom')
    }
  })

  it('forwards skipZeroTotal flag in the POST body', async () => {
    await bulkGenerateInvoices(SCHOOL, {
      selectionMode: 'students',
      studentIds: ['s1'],
      academicYear: '2026',
      feeStructureIds: ['fs1'],
      dueDate: '2026-08-15',
      skipZeroTotal: true,
    })
    const [, body] = mockApiPost.mock.calls[0]
    expect((body as Record<string, unknown>).skipZeroTotal).toBe(true)
  })

  it('omits Phase 1 optionals when caller does not supply them (no nulls leak)', async () => {
    await bulkGenerateInvoices(SCHOOL, {
      selectionMode: 'students',
      studentIds: ['s1'],
      academicYear: '2026',
      feeStructureIds: ['fs1'],
      dueDate: '2026-08-15',
    })
    const [, body] = mockApiPost.mock.calls[0]
    expect(body).not.toHaveProperty('customLineItems')
    expect(body).not.toHaveProperty('skipZeroTotal')
  })
})
