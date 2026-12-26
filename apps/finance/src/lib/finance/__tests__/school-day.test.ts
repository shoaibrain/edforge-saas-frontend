import { afterEach, describe, expect, it } from 'vitest'
import { schoolDayOf } from '@edforge/date-utils'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { adShort, dayLabel, monthOf } from '../calendar'

// Either side of the school's midnight, on the last day of a month, so a UTC cut also shows the wrong month.
const SCHOOLS = [
  { zone: 'Asia/Kathmandu', before: '2026-11-30T18:14:00.000Z', after: '2026-11-30T18:16:00.000Z' },
  { zone: 'America/Chicago', before: '2026-12-01T05:59:00.000Z', after: '2026-12-01T06:01:00.000Z' },
]

afterEach(() => resetSchoolContext())

describe.each(SCHOOLS)('a stored moment at a school in $zone', ({ zone, before, after }) => {
  const open = () => broadcastSchoolChange('school-1', 'active', { timezone: zone } as never)

  it('is the day it was at the school', () => {
    open()
    expect([dayLabel(before, 'ad'), dayLabel(after, 'ad')]).toEqual(['November 30, 2026', 'December 1, 2026'])
    expect([adShort(before), adShort(after)]).toEqual(['Nov 30', 'Dec 1'])
    expect([monthOf(before, 'ad').month, monthOf(after, 'ad').month]).toEqual([11, 12])
    expect(dayLabel(before, 'bs')).toBe(dayLabel('2026-11-30', 'bs'))
    expect(dayLabel(after, 'bs')).toBe(dayLabel('2026-12-01', 'bs'))
    expect([schoolDayOf(before), schoolDayOf(after)]).toEqual(['2026-11-30', '2026-12-01'])
  })

  it('never moves a plain date', () => {
    open()
    for (const due of ['2026-11-30', '2026-12-01T00:00:00.000Z']) {
      expect(dayLabel(due, 'ad')).toBe(dayLabel(due.slice(0, 10), 'ad'))
    }
    expect(dayLabel('2026-11-30', 'ad')).toBe('November 30, 2026')
  })
})
