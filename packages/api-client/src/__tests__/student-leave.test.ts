import { beforeEach, describe, expect, it, vi } from 'vitest'

const calls = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }))
vi.mock('../index', () => ({ apiGet: calls.get, apiPost: calls.post, apiPatch: calls.patch }))

import { askStudentLeave, decideStudentLeave, listLeaveQueue, listStudentLeave, studentLeaveKeys } from '../school-life/student-leave'

describe('student-leave client', () => {
  beforeEach(() => {
    calls.get.mockReset().mockResolvedValue({ items: [] })
    calls.post.mockReset().mockResolvedValue({})
    calls.patch.mockReset().mockResolvedValue({})
  })

  it('lists a child’s leave with the school and the viewer’s role', async () => {
    await listStudentLeave('sch-1', 'stu 1', 'Parent')
    expect(calls.get).toHaveBeenCalledWith('/academics/students/stu%201/leave-requests', { schoolId: 'sch-1' }, { meta: { roleContext: 'Parent' } })
  })

  it('reads the school queue as Staff', async () => {
    await listLeaveQueue({ schoolId: 'sch-1', status: 'pending' })
    expect(calls.get).toHaveBeenCalledWith('/academics/leave-requests', { schoolId: 'sch-1', status: 'pending' }, { meta: { roleContext: 'Staff' } })
  })

  it('asks and decides with the school in the query and the body untouched', async () => {
    const ask = { type: 'family', from: '2026-12-21', to: '2026-12-23' } as never
    await askStudentLeave('sch-1', 'stu-1', ask, 'Parent')
    expect(calls.post).toHaveBeenCalledWith('/academics/students/stu-1/leave-requests?schoolId=sch-1', ask, { meta: { roleContext: 'Parent' } })
    const decision = { status: 'approved', version: 1 } as never
    await decideStudentLeave('sch-1', 'stu-1', 'lv/1', decision, 'Staff')
    expect(calls.patch).toHaveBeenCalledWith('/academics/students/stu-1/leave-requests/lv%2F1?schoolId=sch-1', decision, { meta: { roleContext: 'Staff' } })
  })

  it('keys the queue by school, status and range', () => {
    expect(studentLeaveKeys.queue({ schoolId: 's', status: 'pending' })).toEqual(['student-leave', 'queue', 's', 'pending', null, null])
  })
})
