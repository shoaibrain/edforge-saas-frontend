/** The server answers 20 staff unless asked, so teacher names and pickers have to take every page. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getSchoolStaff } from '../staff.service'

const apiGet = vi.hoisted(() => vi.fn())
vi.mock('../../lib/api', () => ({ api: {}, apiGet, apiPost: vi.fn(), apiPut: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))

beforeEach(() => apiGet.mockReset())

describe('getSchoolStaff', () => {
  it('follows the cursor to the last page', async () => {
    apiGet
      .mockResolvedValueOnce({ items: [{ staffId: 's1' }], hasMore: true, lastEvaluatedKey: 'next' })
      .mockResolvedValueOnce({ items: [{ staffId: 's2' }], hasMore: false })
    await expect(getSchoolStaff('school-1')).resolves.toEqual({ items: [{ staffId: 's1' }, { staffId: 's2' }], hasMore: false })
    expect(apiGet).toHaveBeenNthCalledWith(1, '/schools/school-1/staff', { limit: 100 })
    expect(apiGet).toHaveBeenNthCalledWith(2, '/schools/school-1/staff', { limit: 100, cursor: 'next' })
  })
})
