/**
 * Service-URL guard for the flag-gated student writes: classroom roll numbers
 * and test records. Pins the exact URL and body each call sends
 * (sections.controller setRollNumbers, students.controller setTestRecord).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const apiPut = vi.hoisted(() => vi.fn().mockResolvedValue({}))
vi.mock('../../lib/api', () => ({ api: {}, apiGet: vi.fn(), apiPost: vi.fn(), apiPut, apiPatch: vi.fn(), apiDelete: vi.fn() }))

import { setSectionRollNumbers, setStudentTestRecord } from '../academics.service'

describe('flag-gated student write URLs', () => {
  beforeEach(() => vi.clearAllMocks())

  it('setSectionRollNumbers → PUT /academics/sections/:id/roll-numbers?schoolId= with { items }', async () => {
    await setSectionRollNumbers('sec-1', 'sch-1', [
      { studentId: 'stu-1', rollNumber: '1' },
      { studentId: 'stu-2', rollNumber: null },
    ])
    expect(apiPut).toHaveBeenCalledWith('/academics/sections/sec-1/roll-numbers?schoolId=sch-1', {
      items: [
        { studentId: 'stu-1', rollNumber: '1' },
        { studentId: 'stu-2', rollNumber: null },
      ],
    })
  })

  it('setStudentTestRecord → PUT /academics/students/:id/test-record with the school in the body', async () => {
    await setStudentTestRecord('stu-1', { schoolId: 'sch-1', isTestRecord: true, reason: 'Sample data' })
    expect(apiPut).toHaveBeenLastCalledWith('/academics/students/stu-1/test-record', { schoolId: 'sch-1', isTestRecord: true, reason: 'Sample data' })
    await setStudentTestRecord('stu-1', { schoolId: 'sch-1', isTestRecord: false })
    expect(apiPut).toHaveBeenLastCalledWith('/academics/students/stu-1/test-record', { schoolId: 'sch-1', isTestRecord: false })
  })
})
