/**
 * S3-18 (W2-E3 part 1): the leave a board shows and "Who else is off", one
 * rule for the phone and the desktop board.
 */
import { describe, expect, it } from 'vitest'
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { mergeLeaves, othersOff } from '..'

const l = (leaveId: string, over: Partial<LeaveRequestResponseDto> = {}) =>
  ({ leaveId, staffId: `s-${leaveId}`, staffName: leaveId, leaveType: 'sick', status: 'approved', startDate: '2026-12-02', endDate: '2026-12-03', durationType: 'full_day', ...over }) as LeaveRequestResponseDto

describe('mergeLeaves', () => {
  it('is the window alone when the month is inside it', () => {
    expect(mergeLeaves([l('a'), l('b')]).map((x) => x.leaveId)).toEqual(['a', 'b'])
    expect(mergeLeaves(undefined)).toEqual([])
  })

  it('adds the month read once per request, the month copy winning', () => {
    const merged = mergeLeaves([l('a'), l('b', { status: 'pending' })], [l('b', { status: 'approved' }), l('c')])
    expect(merged.map((x) => x.leaveId)).toEqual(['a', 'b', 'c'])
    expect(merged.find((x) => x.leaveId === 'b')?.status).toBe('approved')
  })
})

describe('othersOff', () => {
  const ask = l('me', { staffId: 'anita', status: 'pending', startDate: '2026-12-02', endDate: '2026-12-04' })
  it('lists other people whose approved or under-way leave overlaps', () => {
    const leaves = [
      ask,
      l('over', { startDate: '2026-12-04', endDate: '2026-12-06' }),
      l('going', { status: 'in_progress', startDate: '2026-11-30', endDate: '2026-12-02' }),
      l('waiting', { status: 'pending' }),
      l('declined', { status: 'rejected' }),
      l('before', { startDate: '2026-11-28', endDate: '2026-12-01' }),
      l('same-person', { staffId: 'anita' }),
    ]
    expect(othersOff(leaves, ask).map((x) => x.leaveId)).toEqual(['over', 'going'])
  })
})
