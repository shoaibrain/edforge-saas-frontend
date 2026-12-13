import { describe, expect, it } from 'vitest'
import type { BellScheduleResponseDto } from '@edforge/types/scheduling'
import { shiftsFromBells } from '../shifts'

const bell = (over: Partial<BellScheduleResponseDto>) =>
  ({ classPeriods: [], effectiveDate: '2026-01-01', isActive: true, isDefault: false, dayType: 'regular', ...over }) as BellScheduleResponseDto

const MORNING = bell({ bellScheduleId: 'm', bellScheduleName: 'Morning shift', startTime: '06:00', endTime: '10:30', gradeLevels: ['PG', 'NUR'] })
const DAY = bell({ bellScheduleId: 'd', bellScheduleName: 'Day shift', startTime: '10:00', endTime: '16:00', isDefault: true })

describe('useShiftsByGrade (shiftsFromBells)', () => {
  it('gives a listed grade its shift and every other grade the default; the earlier shift is the morning one', () => {
    const { byGrade, rest, shifts } = shiftsFromBells([DAY, MORNING], '2026-06-06')
    expect(byGrade.get('NUR')).toMatchObject({ bellScheduleId: 'm', name: 'Morning shift', start: '06:00', end: '10:30', tone: 'morning' })
    expect(byGrade.has('1')).toBe(false)
    expect(rest).toMatchObject({ bellScheduleId: 'd', tone: 'day', isDefault: true })
    expect(shifts.map((s) => s.bellScheduleId)).toEqual(['m', 'd'])
  })

  it('reads the bell list, not the day: the same on a weekend date', () => {
    expect(shiftsFromBells([DAY, MORNING], '2026-06-06').byGrade.get('PG')?.name).toBe('Morning shift')
  })

  it('leaves out other day types, ended, future and inactive bells', () => {
    const bells = [
      DAY,
      bell({ bellScheduleId: 'x', bellScheduleName: 'Exam', dayType: 'testing', gradeLevels: ['10'] }),
      bell({ bellScheduleId: 'o', bellScheduleName: 'Old', endDate: '2025-12-31', gradeLevels: ['9'] }),
      bell({ bellScheduleId: 'f', bellScheduleName: 'Later', effectiveDate: '2027-01-01', gradeLevels: ['8'] }),
      bell({ bellScheduleId: 'i', bellScheduleName: 'Off', isActive: false, gradeLevels: ['7'] }),
    ]
    expect(shiftsFromBells(bells, '2026-06-01').shifts).toEqual([])
  })

  it('takes the hours from the periods when the bell has none, and no morning tone for a tie', () => {
    const periods = [
      { classPeriodName: 'P1', startTime: '07:00', endTime: '08:00' },
      { classPeriodName: 'P2', startTime: '08:00', endTime: '12:00' },
    ]
    const a = bell({ bellScheduleId: 'a', bellScheduleName: 'A', gradeLevels: ['1'], classPeriods: periods as never })
    const b = bell({ bellScheduleId: 'b', bellScheduleName: 'B', gradeLevels: ['2'], startTime: '07:00', endTime: '12:00' })
    const { shifts } = shiftsFromBells([a, b], '2026-06-01')
    expect(shifts[0]).toMatchObject({ start: '07:00', end: '12:00' })
    expect(shifts.map((s) => s.tone)).toEqual(['day', 'day'])
  })
})
