/**
 * #701: the student fee assignment routes, and bulk selections over the
 * server's 200-student limit sent in turn with the results merged.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const apiGet = vi.fn()
const apiPost = vi.fn()
const apiDelete = vi.fn()
vi.mock('@edforge/api-client', () => ({
  apiGet: (...a: unknown[]) => apiGet(...a),
  apiPost: (...a: unknown[]) => apiPost(...a),
  apiDelete: (...a: unknown[]) => apiDelete(...a),
}))

import { bulkFeeAssignments, endFeeAssignment, getFeeAssignments, getStudentFeeAssignments } from '../services/fee-assignments.service'

beforeEach(() => {
  apiGet.mockReset()
  apiPost.mockReset()
  apiDelete.mockReset()
})

describe('fee assignment routes', () => {
  it('reads a fee’s and a student’s assignments under the school', async () => {
    apiGet.mockResolvedValue({ items: [{ studentId: 'a' }] })
    expect(await getFeeAssignments('s-1', 'bus', 'all')).toEqual([{ studentId: 'a' }])
    expect(apiGet).toHaveBeenCalledWith('/finance/schools/s-1/fee-structures/bus/assignments', { status: 'all' })
    await getStudentFeeAssignments('s-1', 'stu-1')
    expect(apiGet).toHaveBeenLastCalledWith('/finance/schools/s-1/students/stu-1/fee-assignments', { status: 'active' })
  })

  it('ends one student’s assignment with DELETE', async () => {
    apiDelete.mockResolvedValue({ status: 'ended' })
    await endFeeAssignment('s-1', 'bus', 'stu-1')
    expect(apiDelete).toHaveBeenCalledWith('/finance/schools/s-1/fee-structures/bus/assignments/stu-1')
  })

  it('sends 450 students as 200, 200 and 50, and merges what came back', async () => {
    apiPost.mockImplementation(async (_url: string, body: { studentIds: string[] }) => ({
      action: 'assign',
      changed: body.studentIds.slice(1),
      unchanged: body.studentIds.slice(0, 1),
      failed: [],
    }))
    const ids = Array.from({ length: 450 }, (_, i) => `s${i}`)
    const res = await bulkFeeAssignments('s-1', 'bus', { studentIds: ids, action: 'assign', effectiveFrom: '2026-12-01' })
    expect(apiPost.mock.calls.map((c) => (c[1] as { studentIds: string[] }).studentIds.length)).toEqual([200, 200, 50])
    expect(apiPost.mock.calls[0][0]).toBe('/finance/schools/s-1/fee-structures/bus/assignments/bulk')
    expect(apiPost.mock.calls[2][1]).toMatchObject({ action: 'assign', effectiveFrom: '2026-12-01' })
    expect(res.changed).toHaveLength(447)
    expect(res.unchanged).toEqual(['s0', 's200', 's400'])
  })
})
