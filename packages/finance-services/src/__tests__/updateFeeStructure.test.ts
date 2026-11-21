/**
 * The gateway routes fee-structure edits as PATCH only; a PUT never reaches
 * the finance service. The enrolment toggles travel with every edit.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@edforge/api-client', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPatch: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
}))

import { apiPatch, apiPut } from '@edforge/api-client'
import { updateFeeStructure } from '../services/fee-structures.service'

describe('updateFeeStructure', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('sends PATCH to the fee structure, never PUT', async () => {
    vi.mocked(apiPatch).mockResolvedValue({ id: 'fee-1' })

    await updateFeeStructure('sch-1', 'fee-1', { name: 'Tuition' })

    expect(apiPatch).toHaveBeenCalledWith('/finance/schools/sch-1/fee-structures/fee-1', { name: 'Tuition' })
    expect(apiPut).not.toHaveBeenCalled()
  })

  it('passes the enrolment toggles through', async () => {
    vi.mocked(apiPatch).mockResolvedValue({ id: 'fee-1' })

    await updateFeeStructure('sch-1', 'fee-1', { autoApplyOnEnrollment: true, proRateOnMidTermEntry: false })

    expect(vi.mocked(apiPatch).mock.calls[0][1]).toEqual({ autoApplyOnEnrollment: true, proRateOnMidTermEntry: false })
  })
})
