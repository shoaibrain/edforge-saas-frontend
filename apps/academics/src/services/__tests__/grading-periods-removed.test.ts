import { beforeEach, describe, expect, it, vi } from 'vitest'

const apiGet = vi.hoisted(() => vi.fn())
vi.mock('../../lib/api', () => ({ apiGet, apiPut: vi.fn() }))

import { getGradingPeriods } from '../school.service'

beforeEach(() => apiGet.mockReset())

describe('grading periods', () => {
  it('reads the year route and leaves out removed periods', async () => {
    apiGet.mockResolvedValueOnce({ items: [{ termId: 't1' }, { termId: 't2', isActive: false }, { termId: 't3', isActive: true }] })
    const periods = await getGradingPeriods('s-1', 'y-1')
    expect(apiGet).toHaveBeenCalledWith('/schools/s-1/academic-years/y-1/grading-periods')
    expect(periods.map((p) => p.termId)).toEqual(['t1', 't3'])
  })
})
