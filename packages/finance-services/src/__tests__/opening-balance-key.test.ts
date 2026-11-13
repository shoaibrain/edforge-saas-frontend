/** FIN-6.6: the caller's Idempotency-Key is sent, so a retry or confirmed resend replays. */
import { describe, it, expect, vi } from 'vitest'

const apiPut = vi.fn(async () => ({}))
vi.mock('@edforge/api-client', () => ({ apiPut: (...a: unknown[]) => apiPut(...(a as [])) }))

import { setOpeningBalance } from '../services/student-accounts.service'

describe('setOpeningBalance', () => {
  it('sends the given key and the confirmation flag', async () => {
    await setOpeningBalance('s-1', 'acct-1', { amount: 2500, asOf: '2026-04-01', note: 'n', confirmExistingHistory: true }, 'key-1')
    expect(apiPut).toHaveBeenCalledWith(
      '/finance/schools/s-1/student-accounts/acct-1/opening-balance',
      { amount: 2500, asOf: '2026-04-01', note: 'n', confirmExistingHistory: true },
      { headers: { 'Idempotency-Key': 'key-1' } },
    )
  })
})
