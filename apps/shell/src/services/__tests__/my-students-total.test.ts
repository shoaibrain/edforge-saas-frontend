import { describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/api', () => ({ apiGet: vi.fn().mockResolvedValue({ total: 366 }) }))

import { apiGet } from '../../lib/api'
import { getMyStudentsTotal } from '../home.service'

describe('getMyStudentsTotal', () => {
  it('counts enrolled students only, not those who left or are waiting', async () => {
    await expect(getMyStudentsTotal('sch-1')).resolves.toBe(366)
    expect(apiGet).toHaveBeenCalledWith('/academics/students', { schoolId: 'sch-1', status: 'active', limit: 1, total: true })
  })
})
