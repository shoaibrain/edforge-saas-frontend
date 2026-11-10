import { describe, it, expect, vi, beforeEach } from 'vitest'

/**
 * Route-shape guard for the statement of account.
 *
 * Two things here fail silently rather than loudly, which is why they are
 * pinned by a test rather than left to types:
 *
 *  1. **`Accept: application/pdf`.** API Gateway only base64-decodes a Lambda
 *     proxy response body when the request names a binary media type. Drop the
 *     header and the download still "succeeds" — the operator just gets a file
 *     full of base64 text. No type error, no exception.
 *  2. **The period params.** `from`/`to` not reaching the wire means the
 *     server quietly applies its own default month, so the operator picks
 *     Kartik and receives November.
 */

vi.mock('@edforge/api-client', () => ({
  apiGet: vi.fn(() => Promise.resolve({})),
  api: { get: vi.fn() },
}))

import { api, apiGet } from '@edforge/api-client'
import { getAccountStatement, downloadStatementPdf } from '../services/invoices.service'

const mockApiGet = vi.mocked(apiGet)
const mockGet = vi.mocked(api.get)

const SCHOOL = 'sch-1'
const ACCOUNT = 'acc-1'
const PATH = `/finance/schools/${SCHOOL}/student-accounts/${ACCOUNT}/statement`

describe('statement route shapes', () => {
  beforeEach(() => vi.clearAllMocks())

  it('getAccountStatement → GET …/student-accounts/:accountId/statement', async () => {
    await getAccountStatement(SCHOOL, ACCOUNT, { from: '2026-10-18', to: '2026-11-16' })

    expect(mockApiGet).toHaveBeenCalledWith(PATH, { from: '2026-10-18', to: '2026-11-16' })
  })

  it('getAccountStatement omits the period when the caller does not pick one', async () => {
    await getAccountStatement(SCHOOL, ACCOUNT)

    expect(mockApiGet).toHaveBeenCalledWith(PATH, undefined)
  })

  it('downloadStatementPdf asks for binary, or API Gateway returns base64 text', async () => {
    mockGet.mockResolvedValueOnce({ data: new Blob(['%PDF-1.7']) })

    await downloadStatementPdf(SCHOOL, ACCOUNT, { from: '2026-10-18', to: '2026-11-16' })

    expect(mockGet).toHaveBeenCalledWith(
      `${PATH}/pdf`,
      expect.objectContaining({
        responseType: 'blob',
        headers: { Accept: 'application/pdf' },
        params: { from: '2026-10-18', to: '2026-11-16' },
      }),
    )
  })

  it('rejects a response that is not a Blob rather than handing back junk', async () => {
    mockGet.mockResolvedValueOnce({ data: 'not-a-blob' })

    await expect(downloadStatementPdf(SCHOOL, ACCOUNT)).rejects.toThrow(
      /invalid response for statement PDF/i,
    )
  })

  it("surfaces the server's message, which arrives as a Blob on an error response", async () => {
    const errorBody = new Blob([JSON.stringify({ message: 'Statement period start must be…' })])
    mockGet.mockRejectedValueOnce({ response: { data: errorBody } })

    await expect(downloadStatementPdf(SCHOOL, ACCOUNT)).rejects.toThrow(
      /Statement period start must be/,
    )
  })
})
