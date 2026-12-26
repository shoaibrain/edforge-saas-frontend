import { describe, expect, it } from 'vitest'
import type { AttendanceListItemDto } from '@aibrains/shared-types'
import { followUpDay } from '../follow-up'

const rec = (studentId: string, status: string, more: Partial<AttendanceListItemDto> = {}) => ({ studentId, studentName: studentId.toUpperCase(), status, ...more }) as AttendanceListItemDto

describe('followUpDay', () => {
  it('counts excused as absent, and calls only an absence nobody explained "no word"', () => {
    const day = followUpDay([
      rec('c', 'absent'),
      rec('a', 'absent', { notes: '  ' }),
      rec('b', 'absent', { excuseReason: 'Fever' }),
      rec('d', 'absent', { notes: 'Mother rang' }),
      rec('e', 'excused'),
      rec('f', 'late'),
      rec('g', 'tardy'),
      rec('h', 'present'),
    ])
    expect(day.absent).toBe(5)
    expect(day.late).toBe(2)
    expect(day.noWord.map((s) => s.name)).toEqual(['A', 'C'])
  })

  it('does not call a family that asked for leave', () => {
    const day = followUpDay([rec('a', 'absent'), rec('b', 'absent')], new Map([['b', 'asked']]))
    expect(day.absent).toBe(2)
    expect(day.noWord.map((s) => s.name)).toEqual(['A'])
  })

  it('is all zeros when nobody is out', () => {
    expect(followUpDay([])).toEqual({ absent: 0, noWord: [], late: 0 })
  })
})
