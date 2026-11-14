/**
 * FIN-5.1: cancelling sends the reason as `reason` (into the status history),
 * never as `notes`, which overwrote the invoice's own notes.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const apiPatch = vi.fn()
vi.mock('@edforge/api-client', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPatch: (...args: unknown[]) => apiPatch(...args),
}))

import { cancelInvoice } from '../services/invoices.service'

beforeEach(() => apiPatch.mockReset())

describe('cancelInvoice', () => {
  it('PATCHes status cancelled with the trimmed reason and no notes', async () => {
    apiPatch.mockResolvedValue({})
    await cancelInvoice('s-1', 'i-1', '  Billed twice ')
    expect(apiPatch).toHaveBeenCalledWith('/finance/schools/s-1/invoices/i-1', {
      status: 'cancelled',
      reason: 'Billed twice',
    })
    expect(apiPatch.mock.calls[0][1]).not.toHaveProperty('notes')
  })
})
