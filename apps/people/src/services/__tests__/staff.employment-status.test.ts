/**
 * Staff lifecycle routes: employment status is PATCH (with `?dryRun=true` for
 * the preview), giving a login is POST /staff/:id/account with an empty body,
 * and archiving is DELETE /staff/:id (with `?terminate=true` to end a running
 * employment today first).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../lib/api', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))

import { apiDelete, apiPatch, apiPost } from '../../lib/api'
import { archiveStaff, giveLogin, isLifecycleResult, previewEmploymentStatus, updateEmploymentStatus } from '../staff.service'
import { allowedNextStatuses } from '../../lib/staff-lifecycle'

const plan = { staffId: 's', from: 'active', to: 'retired', effectiveDate: '2026-12-01', scheduled: true, effects: [] }
const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>

describe('employment status', () => {
  beforeEach(() => vi.clearAllMocks())

  it('sends PATCH with the body', async () => {
    mock(apiPatch).mockResolvedValue({ staffId: 's', employmentStatus: 'on_leave' })
    const body = { employmentStatus: 'on_leave', effectiveDate: '2026-11-22' } as never
    await updateEmploymentStatus('s', body)
    expect(apiPatch).toHaveBeenCalledWith('/staff/s/employment-status', body)
    expect(apiPost).not.toHaveBeenCalled()
  })

  it('previews with the same PATCH and ?dryRun=true, and returns the plan', async () => {
    mock(apiPatch).mockResolvedValue({ outcome: 'planned', plan })
    const body = { employmentStatus: 'retired', effectiveDate: '2026-12-01' } as never
    await expect(previewEmploymentStatus('s', body)).resolves.toEqual(plan)
    expect(apiPatch).toHaveBeenCalledWith('/staff/s/employment-status', body, { params: { dryRun: 'true' } })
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

describe('give login', () => {
  beforeEach(() => vi.clearAllMocks())

  it('posts an empty body to /staff/:id/account', async () => {
    const result = { staffId: 's', userId: 'u', outcome: 'created', accessStatus: 'invited' }
    mock(apiPost).mockResolvedValue(result)
    await expect(giveLogin('s')).resolves.toEqual(result)
    expect(apiPost).toHaveBeenCalledWith('/staff/s/account', {})
  })
})

describe('archive', () => {
  beforeEach(() => vi.clearAllMocks())

  it('sends DELETE with no query for an ended employment', async () => {
    mock(apiDelete).mockResolvedValue(undefined)
    await archiveStaff('s')
    expect(apiDelete).toHaveBeenCalledWith('/staff/s', undefined)
  })

  it('adds ?terminate=true to end a running employment today first', async () => {
    mock(apiDelete).mockResolvedValue(undefined)
    await archiveStaff('s', { terminate: true })
    expect(apiDelete).toHaveBeenCalledWith('/staff/s', { params: { terminate: 'true' } })
  })
})
