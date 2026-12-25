import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const ready = (data: unknown) => ({ state: 'ready', data })
const away = ready({ items: [{ staffId: 't1', staffName: 'Jasmine Garcia', leaveType: 'personal', durationType: 'half_day_am', startDate: '2027-02-10', endDate: '2027-02-10', returnTime: '13:00' }] })
const marks = ready({ enabled: true, days: [] })
const staff = { state: 'ready', rows: [], refetch: () => {} }
const summary = ready({ total: 48, notSignedInToday: 4 })
vi.mock('@edforge/api-client/hooks', () => ({
  useLeaveForToday: () => ({ away }),
  useStaffAttendance: () => marks,
  useStaffList: () => staff,
  useStaffSummary: () => summary,
}))
const switches = new Set<string>()
vi.mock('@edforge/api-client/features', () => ({ useFeature: (key: string) => switches.has(key) }))
vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: undefined }) }))
vi.mock('@/services/calendar.service', () => ({ getCalendarDates: vi.fn() }))

import { useStaffAway } from '../useStaffAway'

const said = () => JSON.stringify(renderHook(() => useStaffAway('s', '2027-02-10', { canRead: true })).result.current)

describe('a half day’s return time (edforge #2546)', () => {
  it('is said only with the switch on', () => {
    expect(said()).not.toContain('in at')
    switches.add('acadLeaveReturnTime')
    expect(said()).toContain('in at 1:00 PM')
  })
})
