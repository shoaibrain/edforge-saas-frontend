/**
 * F-6: before asking again after a lost answer, the refund sheet looks for the
 * same ask already waiting. The server filters waiting requests after each
 * page, so the search reads every page, never only the first.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@edforge/api-client', () => ({ api: { get: vi.fn() }, apiGet: vi.fn(), apiPost: vi.fn() }))

import { apiGet } from '@edforge/api-client'
import { findWaitingRefundRequest } from '../services/payments.service'

const ask = { paymentId: 'pay-1', invoiceId: 'inv-1', amount: 1400, reason: 'Charged twice' }
const other = (n: number) => ({ id: `rr-${n}`, paymentId: `pay-${n + 100}`, invoiceId: 'inv-9', amount: 500, reason: 'x', status: 'pending_approval' })

beforeEach(() => vi.mocked(apiGet).mockReset())

describe('findWaitingRefundRequest', () => {
  it('reads past the first page until it finds the same ask', async () => {
    vi.mocked(apiGet)
      .mockResolvedValueOnce({ items: Array.from({ length: 200 }, (_, i) => other(i)), hasMore: true, lastEvaluatedKey: 'k1' })
      .mockResolvedValueOnce({ items: [], hasMore: true, lastEvaluatedKey: 'k2' })
      .mockResolvedValueOnce({ items: [{ id: 'rr-mine', status: 'pending_approval', ...ask }], hasMore: false })
    await expect(findWaitingRefundRequest('s-1', ask)).resolves.toMatchObject({ id: 'rr-mine' })
    expect(vi.mocked(apiGet).mock.calls.map((c) => c[1])).toEqual([
      { status: 'pending_approval', limit: 200 },
      { status: 'pending_approval', limit: 200, cursor: 'k1' },
      { status: 'pending_approval', limit: 200, cursor: 'k2' },
    ])
  })

  it('finds nothing once the last page is read', async () => {
    vi.mocked(apiGet).mockResolvedValueOnce({ items: [other(1)], hasMore: false })
    await expect(findWaitingRefundRequest('s-1', ask)).resolves.toBeNull()
    expect(apiGet).toHaveBeenCalledTimes(1)
  })
})
