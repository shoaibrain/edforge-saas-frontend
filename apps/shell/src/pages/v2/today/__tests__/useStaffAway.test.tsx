import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const ready = (data: unknown) => ({ state: 'ready', data, refetch: () => {} })
const away = ready({ items: [{ staffId: 't1', staffName: 'Jasmine Garcia', leaveType: 'personal', durationType: 'half_day_am', startDate: '2027-02-10', endDate: '2027-02-10', returnTime: '13:00' }] })
const marks = ready({ enabled: true, days: [] })
const person = (staffId: string, firstName: string) => ({ staffId, firstName, lastSurname: 'Lawson' })
const whole = { state: 'ready', rows: [] as object[], hasMore: false, moreFailed: false, loadingMore: false, loadMore: vi.fn(), refetch: () => {} }
let staff: typeof whole = whole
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

describe('a staff list longer than one page', () => {
  const read = () => renderHook(() => useStaffAway('s', '2027-02-10', { canRead: true })).result.current

  it('asks for the next page and draws nothing from part of the list', () => {
    staff = { ...whole, rows: [person('t1', 'Jasmine')], hasMore: true }
    expect(read()).toEqual({ state: 'loading' })
    expect(whole.loadMore).toHaveBeenCalled()
  })

  it('says it couldn’t load when the next page doesn’t come, and asks for that page again', () => {
    whole.loadMore.mockClear()
    staff = { ...whole, rows: [person('t1', 'Jasmine')], hasMore: true, moreFailed: true }
    const got = read()
    expect(got.state).toBe('failed')
    expect(whole.loadMore).not.toHaveBeenCalled()
    if (got.state === 'failed') got.retry()
    expect(whole.loadMore).toHaveBeenCalled()
    staff = whole
  })
})
