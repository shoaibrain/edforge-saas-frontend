import { describe, it, expect } from 'vitest'
import { summarizeByBucket } from '../attendanceStatus'

describe('summarizeByBucket', () => {
  it('buckets attending statuses into present, absent into absent, excused into excused', () => {
    const result = summarizeByBucket([
      'present', 'present', 'late', 'remote', // 4 attending → present bucket
      'absent', 'absent', // 2 absent
      'excused', // 1 excused
      null, undefined, // ignored
    ])
    expect(result).toEqual({ present: 4, absent: 2, excused: 1, total: 7 })
  })

  it('ignores unmarked entries', () => {
    expect(summarizeByBucket([null, undefined, undefined])).toEqual({
      present: 0,
      absent: 0,
      excused: 0,
      total: 0,
    })
  })
})
