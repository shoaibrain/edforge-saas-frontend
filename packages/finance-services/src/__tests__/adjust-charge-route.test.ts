/** FIN-5.9: "Adjust charge" posts to the charge adjustment route (backend FIN-5.6). */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const apiPost = vi.fn()
vi.mock('@edforge/api-client', () => ({
  apiGet: vi.fn(),
  apiPatch: vi.fn(),
  apiPost: (...args: unknown[]) => apiPost(...args),
}))

import { adjustInvoiceCharge } from '../services/invoices.service'

beforeEach(() => apiPost.mockReset())

describe('adjustInvoiceCharge', () => {
  it('POSTs amount, trimmed reason and the idempotency key', async () => {
    apiPost.mockResolvedValue({})
    await adjustInvoiceCharge('s-1', 'i-1', { amount: 250, reason: ' Sibling discount ', idempotencyKey: 'k-1' })
    expect(apiPost).toHaveBeenCalledWith('/finance/schools/s-1/invoices/i-1/adjustments', {
      amount: 250,
      reason: 'Sibling discount',
      idempotencyKey: 'k-1',
    })
  })
})
