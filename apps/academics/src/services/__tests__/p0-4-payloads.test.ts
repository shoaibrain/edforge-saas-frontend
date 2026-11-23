/** Catch-up P0-4: payload shapes the backend contract requires. */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../lib/api', () => ({ api: {}, apiGet: vi.fn(), apiPost: vi.fn(), apiPut: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))

import { apiDelete, apiPatch } from '../../lib/api'
import { removeStudentFromSection, updateGradingPolicy } from '../academics.service'

describe('P0-4 payloads', () => {
  beforeEach(() => vi.clearAllMocks())

  it('a roster drop can carry its reason as the DELETE body', async () => {
    await removeStudentFromSection('sec', 'sch', 'stu', { reason: 'moved' })
    expect(apiDelete).toHaveBeenCalledWith('/academics/sections/sec/students/stu?schoolId=sch', { reason: 'moved' })
    await removeStudentFromSection('sec', 'sch', 'stu')
    expect(apiDelete).toHaveBeenLastCalledWith('/academics/sections/sec/students/stu?schoolId=sch', undefined)
  })

  it('making a policy the default is a single PATCH of isDefault', async () => {
    ;(apiPatch as ReturnType<typeof vi.fn>).mockResolvedValue({})
    await updateGradingPolicy('p1', 'sch', { isDefault: true })
    expect(apiPatch).toHaveBeenCalledTimes(1)
    expect((apiPatch as ReturnType<typeof vi.fn>).mock.calls[0][1]).toEqual({ isDefault: true })
  })
})
