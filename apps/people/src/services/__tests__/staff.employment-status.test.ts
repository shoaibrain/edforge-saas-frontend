/**
 * Catch-up P0-2: employment status is PATCH, and the response is either the
 * staff record (applied) or `{ outcome, plan }` (planned or scheduled).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../lib/api', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))

import { apiPatch, apiPost } from '../../lib/api'
import { updateEmploymentStatus, isLifecycleResult } from '../staff.service'
import { allowedNextStatuses } from '../../components/staff/EmploymentHistory'

const plan = { staffId: 's', from: 'active', to: 'retired', effectiveDate: '2026-12-01', scheduled: true, effects: [] }

describe('employment status', () => {
  beforeEach(() => vi.clearAllMocks())

  it('sends PATCH with the body', async () => {
    ;(apiPatch as ReturnType<typeof vi.fn>).mockResolvedValue({ staffId: 's', employmentStatus: 'on_leave' })
    const body = { employmentStatus: 'on_leave', effectiveDate: '2026-11-22' } as never
    await updateEmploymentStatus('s', body)
    expect(apiPatch).toHaveBeenCalledWith('/staff/s/employment-status', body)
    expect(apiPost).not.toHaveBeenCalled()
  })

  it('tells the three responses apart', () => {
    expect(isLifecycleResult({ staffId: 's' } as never)).toBe(false)
    expect(isLifecycleResult({ outcome: 'scheduled', plan } as never)).toBe(true)
    expect(isLifecycleResult({ outcome: 'planned', plan } as never)).toBe(true)
  })

  it('offers only the transitions the server accepts', () => {
    expect(allowedNextStatuses('terminated')).toEqual(['active'])
    expect(allowedNextStatuses('suspended')).toEqual(['active', 'terminated', 'resigned', 'retired'])
    expect(allowedNextStatuses('active')).not.toContain('active')
  })
})
