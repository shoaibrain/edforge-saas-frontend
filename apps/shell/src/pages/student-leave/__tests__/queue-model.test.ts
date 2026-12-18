import { describe, expect, it } from 'vitest'
import type { StudentLeave } from '@edforge/api-client/school-life'
import { mayDecide, splitQueue } from '../queue-model'

const l = (over: Partial<StudentLeave>): StudentLeave => ({
  leaveId: 'a', schoolId: 's', studentId: 'x', fromDate: '2026-12-16', toDate: '2026-12-16', days: 1, category: 'sick', reason: 'r',
  status: 'pending', requestedVia: 'guardian', requestedBy: 'u', requestedAt: '2026-12-16T01:00:00Z', version: 1, ...over,
})

describe('leave queue', () => {
  it('puts waiting first by day and decided after, newest first', () => {
    const { waiting, decided } = splitQueue([
      l({ leaveId: '1', fromDate: '2026-12-20' }),
      l({ leaveId: '2', fromDate: '2026-12-17' }),
      l({ leaveId: '3', status: 'approved', fromDate: '2026-12-10' }),
      l({ leaveId: '4', status: 'rejected', fromDate: '2026-12-12' }),
      l({ leaveId: '5', status: 'cancelled' }),
    ])
    expect(waiting.map((x) => x.leaveId)).toEqual(['2', '1'])
    expect(decided.map((x) => x.leaveId)).toEqual(['4', '3'])
  })

  it('reads a missing reason as "may read, may not decide"', () => {
    expect(mayDecide(l({}))).toBe(true)
    expect(mayDecide(l({ reason: undefined }))).toBe(false)
    expect(mayDecide(l({ status: 'approved' }))).toBe(false)
  })
})
