import { describe, expect, it, vi } from 'vitest'
import { getAllSchoolStaff } from '../staff.service'

const get = vi.hoisted(() => vi.fn())
vi.mock('../../lib/api', () => ({ apiGet: get, apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn(), api: {} }))

describe('getAllSchoolStaff', () => {
  it('reads every page', async () => {
    get.mockResolvedValueOnce({ items: [{ staffId: 'a' }], hasMore: true, lastEvaluatedKey: 'next' }).mockResolvedValueOnce({ items: [{ staffId: 'b' }], hasMore: false })
    expect(await getAllSchoolStaff('school-1')).toEqual([{ staffId: 'a' }, { staffId: 'b' }])
    expect(get.mock.calls).toEqual([
      ['/schools/school-1/staff', { limit: 100 }],
      ['/schools/school-1/staff', { limit: 100, cursor: 'next' }],
    ])
  })
})
