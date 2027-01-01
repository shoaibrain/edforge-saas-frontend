import type * as DateUtils from '@edforge/date-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useAttendanceDue } from '../useAttendanceDue'

/** A school in Kathmandu. Its bells list a period ending 6:40 that no class meets in today. */
const state = vi.hoisted(() => ({ meetings: [] as { endTime: string | null }[], read: 'ready', dayStart: '10:15' }))

vi.mock('@edforge/date-utils', async (actual) => ({ ...(await actual<typeof DateUtils>()), useSchoolToday: () => '2027-02-10', useSchoolSettings: () => ({ timezone: 'Asia/Kathmandu' }) }))
vi.mock('@edforge/api-client/hooks', () => ({
  useSchoolTimetable: (_school: string, date: string, { canRead }: { canRead: boolean }) =>
    canRead && state.read === 'ready' && date === '2027-02-10' ? { state: 'ready', data: { periods: state.meetings } } : { state: canRead ? state.read : 'refused', data: undefined },
}))
vi.mock('../useScheduleResources', () => ({ useSchoolClassPeriods: () => ({ data: { items: [{ endTime: '06:40', isAcademic: true }, { endTime: '11:40', isAcademic: true }] }, isLoading: false, isError: false }) }))
vi.mock('../useSchoolDays', () => ({ useSchoolDays: (_school: string, enabled: boolean) => ({ hours: enabled ? { startTime: state.dayStart, endTime: '16:00' } : null }) }))

/** The hook's answer when the clock on the school's wall reads `time`. */
const at = (time: string, enabled = true) => {
  vi.setSystemTime(new Date(`2027-02-10T${time}:00+05:45`))
  return renderHook(() => useAttendanceDue('school-1', enabled)).result.current
}

describe('useAttendanceDue', () => {
  beforeEach(() => {
    state.meetings = [{ endTime: '12:20' }, { endTime: '11:40' }, { endTime: null }]
    state.read = 'ready'
    vi.useFakeTimers({ toFake: ['Date'] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('waits for the first class that meets today, not the earliest bell period the school has saved', () => {
    expect(at('07:00').due).toBe(false)
    expect(at('11:39').due).toBe(false)
    expect(at('11:40').due).toBe(true)
  })

  it('goes by the start of the school day when no class has a time today', () => {
    state.meetings = [{ endTime: null }]
    expect(at('10:14').due).toBe(false)
    expect(at('10:15').due).toBe(true)
  })

  it('claims nothing while the timetable is unread, and asks nothing when there is no class to call', () => {
    state.read = 'loading'
    expect(at('15:00')).toEqual({ due: false, isLoading: true, isError: false })
    state.read = 'failed'
    expect(at('15:00')).toEqual({ due: false, isLoading: false, isError: true })
    expect(at('15:00', false)).toEqual({ due: false, isLoading: false, isError: false })
  })
})
