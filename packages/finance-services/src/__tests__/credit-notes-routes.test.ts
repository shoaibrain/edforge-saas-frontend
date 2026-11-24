/** Credit notes (#630): the exact routes, params and bodies of the five credit-note calls. */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const apiGet = vi.fn()
const apiPost = vi.fn()
const apiDelete = vi.fn()
vi.mock('@edforge/api-client', () => ({
  apiGet: (...args: unknown[]) => apiGet(...args),
  apiPost: (...args: unknown[]) => apiPost(...args),
  apiDelete: (...args: unknown[]) => apiDelete(...args),
  apiPatch: vi.fn(),
}))

import { applyCreditNote, cancelCreditNote, createCreditNote, getCreditNote, getCreditNotes } from '../services/credit-notes.service'

beforeEach(() => {
  apiGet.mockReset()
  apiPost.mockReset()
  apiDelete.mockReset()
})

describe('credit notes service routes', () => {
  it('lists with status, type, limit and cursor only, dropping empty filters', async () => {
    apiGet.mockResolvedValue({ items: [{ id: 'cn-1' }], lastEvaluatedKey: 'next', hasMore: true })
    const page = await getCreditNotes('s-1', { status: 'active', type: 'scholarship', limit: 50, cursor: 'c-1' })
    expect(apiGet).toHaveBeenCalledWith('/finance/schools/s-1/credit-notes', { status: 'active', type: 'scholarship', limit: 50, cursor: 'c-1' })
    expect(page).toEqual({ items: [{ id: 'cn-1' }], lastEvaluatedKey: 'next', hasMore: true })

    apiGet.mockResolvedValue({ items: [], hasMore: false })
    await getCreditNotes('s-1', { status: undefined, type: undefined, limit: 50 })
    expect(apiGet).toHaveBeenLastCalledWith('/finance/schools/s-1/credit-notes', { limit: 50 })
  })

  it('reads one credit note by id', async () => {
    apiGet.mockResolvedValue({ id: 'cn-1' })
    await getCreditNote('s-1', 'cn-1')
    expect(apiGet).toHaveBeenCalledWith('/finance/schools/s-1/credit-notes/cn-1')
  })

  it('creates with the body as given', async () => {
    apiPost.mockResolvedValue({ id: 'cn-1' })
    const body = { studentId: 'st-1', amount: 5000, currency: 'NPR' as const, type: 'scholarship' as const, description: 'Merit', effectiveDate: '2026-11-24' }
    await createCreditNote('s-1', body)
    expect(apiPost).toHaveBeenCalledWith('/finance/schools/s-1/credit-notes', body)
  })

  it('applies with invoiceId, amount and the idempotency key in the body', async () => {
    apiPost.mockResolvedValue({ id: 'cn-1' })
    await applyCreditNote('s-1', 'cn-1', { invoiceId: 'inv-1', amount: 1500, idempotencyKey: 'k-1' })
    expect(apiPost).toHaveBeenCalledWith('/finance/schools/s-1/credit-notes/cn-1/apply', { invoiceId: 'inv-1', amount: 1500, idempotencyKey: 'k-1' })
    expect(apiPost.mock.calls[0]).toHaveLength(2)
  })

  it('cancels with DELETE on the note', async () => {
    apiDelete.mockResolvedValue(undefined)
    await cancelCreditNote('s-1', 'cn-1')
    expect(apiDelete).toHaveBeenCalledWith('/finance/schools/s-1/credit-notes/cn-1')
  })
})
