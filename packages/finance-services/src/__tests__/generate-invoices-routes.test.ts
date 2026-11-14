import { describe, it, expect, vi, beforeEach } from 'vitest'

/**
 * Generate invoices — the batch Check previews one grade per request, and
 * Issue all issues a batch in short requests.
 */

vi.mock('@edforge/api-client', () => ({
  apiGet: vi.fn(() => Promise.resolve({ studentCount: 1, eligibleCount: 1, duplicateCount: 0, estimatedDurationSec: 1 })),
  apiPost: vi.fn((_url: string, body: { invoiceIds: string[] }) =>
    Promise.resolve({ issued: body.invoiceIds.length, skipped: 0 }),
  ),
  apiPostWithStatus: vi.fn(),
}))

import { apiGet, apiPost } from '@edforge/api-client'
import {
  getBulkPreviewByGrade,
  issueInvoicesInChunks,
  mergeBulkPreviews,
  ISSUE_CHUNK_SIZE,
  type BulkPreviewResponse,
} from '../services/invoices.service'

const mockApiGet = vi.mocked(apiGet)
const mockApiPost = vi.mocked(apiPost)
const SCHOOL = 'sch-1'

describe('getBulkPreviewByGrade', () => {
  beforeEach(() => vi.clearAllMocks())

  it('sends a whole grade as its grade code, one request per grade, with that grade’s fees', async () => {
    const out = await getBulkPreviewByGrade(
      SCHOOL,
      [{ grade: '1', feeStructureIds: ['f1'] }, { grade: '2', feeStructureIds: ['f2'] }],
      { billingPeriod: 'First Term', detail: 'lines' },
    )
    expect(out.map((p) => p.grade)).toEqual(['1', '2'])
    expect(mockApiGet).toHaveBeenCalledTimes(2)
    const params = mockApiGet.mock.calls.map(([, q]) => q as Record<string, string>)
    expect(params).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ selectionMode: 'grades', gradeLevels: '1', feeStructureIds: 'f1', billingPeriod: 'First Term', detail: 'lines' }),
        expect.objectContaining({ selectionMode: 'grades', gradeLevels: '2', feeStructureIds: 'f2' }),
      ]),
    )
    for (const q of params) expect(q).not.toHaveProperty('studentIds')
  })

  it('sends the year and the one-off lines the server prices into each student’s lines', async () => {
    await getBulkPreviewByGrade(SCHOOL, [{ grade: '1', feeStructureIds: ['f1'] }], {
      academicYear: '2026-2027',
      customLineItems: [{ name: 'Picnic', amount: 500, feeType: 'miscellaneous' }],
      detail: 'lines',
    })
    const [, q] = mockApiGet.mock.calls[0] as [string, Record<string, string>]
    expect(q.academicYear).toBe('2026-2027')
    expect(JSON.parse(q.customLineItems)).toEqual([{ name: 'Picnic', amount: 500, feeType: 'miscellaneous' }])
  })

  it('asks again without lines for a grade over the server’s per-request limit', async () => {
    mockApiGet.mockRejectedValueOnce(
      Object.assign(new Error('413'), { response: { status: 413, data: { code: 'BULK_PREVIEW_DETAIL_LIMIT_EXCEEDED' } } }),
    )
    const out = await getBulkPreviewByGrade(SCHOOL, [{ grade: '1', feeStructureIds: ['f1'] }], { academicYear: 'y', detail: 'lines' })
    expect(mockApiGet).toHaveBeenCalledTimes(2)
    expect((mockApiGet.mock.calls[1] as [string, Record<string, string>])[1]).not.toHaveProperty('detail')
    expect(out[0].preview.studentCount).toBe(1)
  })

  it('sends picked students by id, keeping the grade they were picked from', async () => {
    const out = await getBulkPreviewByGrade(SCHOOL, [{ grade: '3', studentIds: ['a', 'b'], feeStructureIds: ['f1'] }], {})
    expect(out[0].grade).toBe('3')
    const [, q] = mockApiGet.mock.calls[0] as [string, Record<string, string>]
    expect(q).toMatchObject({ selectionMode: 'students', studentIds: 'a,b' })
    expect(q).not.toHaveProperty('gradeLevels')
  })
})

describe('mergeBulkPreviews with named duplicates', () => {
  const part = (over: Partial<BulkPreviewResponse>): BulkPreviewResponse => ({
    studentCount: 2,
    eligibleCount: 1,
    duplicateCount: 1,
    estimatedDurationSec: 1,
    ...over,
  })

  it('joins the lists when every chunk names its duplicates', () => {
    const merged = mergeBulkPreviews([
      part({ duplicates: [{ studentId: 'a', invoiceId: 'i1', invoiceNumber: 'INV-1' }] }),
      part({ duplicates: [{ studentId: 'b', invoiceId: 'i2', invoiceNumber: 'INV-2' }] }),
    ])
    expect(merged.duplicates?.map((d) => d.studentId)).toEqual(['a', 'b'])
  })

  it('names nobody when one chunk came from an older backend', () => {
    const merged = mergeBulkPreviews([
      part({ duplicates: [{ studentId: 'a', invoiceId: 'i1', invoiceNumber: 'INV-1' }] }),
      part({}),
    ])
    expect(merged.duplicates).toBeUndefined()
    expect(merged.duplicateCount).toBe(2)
  })
})

describe('issueInvoicesInChunks', () => {
  beforeEach(() => vi.clearAllMocks())

  it(`issues ${ISSUE_CHUNK_SIZE} at a time and reports progress`, async () => {
    const ids = Array.from({ length: ISSUE_CHUNK_SIZE * 2 + 3 }, (_, i) => `inv-${i}`)
    const progress: Array<[number, number]> = []
    const result = await issueInvoicesInChunks(SCHOOL, ids, (done, total) => progress.push([done, total]))

    expect(mockApiPost).toHaveBeenCalledTimes(3)
    expect(mockApiPost.mock.calls[0][0]).toBe(`/finance/schools/${SCHOOL}/invoices/bulk-issue`)
    expect((mockApiPost.mock.calls[0][1] as { invoiceIds: string[] }).invoiceIds).toHaveLength(ISSUE_CHUNK_SIZE)
    expect((mockApiPost.mock.calls[2][1] as { invoiceIds: string[] }).invoiceIds).toHaveLength(3)
    expect(progress.at(-1)).toEqual([ids.length, ids.length])
    expect(result).toEqual({ issued: ids.length, failedIds: [] })
  })

  it('reads back a chunk the server only partly issued and reports the drafts left', async () => {
    mockApiPost.mockResolvedValueOnce({ issued: 1, failed: 2 })
    mockApiGet.mockImplementation((url: string) =>
      Promise.resolve({ status: url.endsWith('/a') ? 'issued' : 'draft' }),
    )
    const result = await issueInvoicesInChunks(SCHOOL, ['a', 'b', 'c'])
    expect(result).toEqual({ issued: 1, failedIds: ['b', 'c'] })
  })

  it('does not count a failed request as all failed: some of its invoices may be issued', async () => {
    mockApiPost.mockRejectedValueOnce(new Error('timeout'))
    mockApiGet.mockImplementation((url: string) =>
      Promise.resolve({ status: url.endsWith('/c') ? 'draft' : 'issued' }),
    )
    const result = await issueInvoicesInChunks(SCHOOL, ['a', 'b', 'c'])
    expect(result).toEqual({ issued: 2, failedIds: ['c'] })
  })
})
