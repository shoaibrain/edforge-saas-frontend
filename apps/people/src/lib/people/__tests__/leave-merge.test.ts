/**
 * S3-18 (W2-E3 part 1): the leave the Leave place shows, one rule for a phone and
 * a desktop.
 */
import { describe, expect, it } from 'vitest'
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { mergeLeaves } from '..'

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
