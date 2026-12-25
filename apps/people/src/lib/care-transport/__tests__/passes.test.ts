import { describe, expect, it } from 'vitest'
import { groupPasses, nightsAway } from '../passes'

const pass = (leaveId: string, status: string, extra: Record<string, unknown> = {}) =>
  ({ leaveId, status, residenceId: 'r1', expectedOut: '2027-02-10T10:00:00Z', overdue: false, ...extra }) as never

describe('weekend passes', () => {
  it('splits one residence into asking, leaving and out, in the order the server gave them', () => {
    const groups = groupPasses(
      [pass('a', 'requested'), pass('b', 'approved'), pass('c', 'out'), pass('d', 'out', { overdue: true }), pass('e', 'returned'), pass('f', 'requested', { residenceId: 'r2' })],
      'r1',
    )
    expect(groups.asking.map((p) => p.leaveId)).toEqual(['a'])
    expect(groups.leaving.map((p) => p.leaveId)).toEqual(['b'])
    expect(groups.out.map((p) => p.leaveId)).toEqual(['c', 'd'])
  })

  it('counts nights by the calendar days', () => {
    expect(nightsAway('2027-02-12T14:00:00Z', '2027-02-16T16:00:00Z')).toBe(4)
    expect(nightsAway('2027-02-11T10:00:00Z', '2027-02-11T13:00:00Z')).toBe(0)
  })
})
