import { createElement, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

vi.mock('../index', () => ({ apiGet: vi.fn() }))

import { apiGet } from '../index'
import { featureSwitchesKey } from '../features'
import { countKeys, known, LOADING, OFF, UNAVAILABLE, useApprovalsWaiting, useAttendanceToday, useBoarders, useFamiliesEnrolled, useRiders, useStaffToday, useStudentsEnrolled } from '../hooks'

const get = vi.mocked(apiGet)
const refusal = (status: number, code: string) => Object.assign(new Error(code), { response: { status, data: { code, message: code } } })

function mount<T>(use: () => T, switches: Record<string, boolean> | null = {}) {
  const client = new QueryClient()
  // A full server answer names the library switch; without one the app asks again.
  if (switches) client.setQueryData(featureSwitchesKey(), { acadLibrary: false, ...switches })
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children)
  return { client, ...renderHook(use, { wrapper }) }
}

beforeEach(() => {
  get.mockReset()
})

describe('the count reads', () => {
  it('students: loading, then the server figure', async () => {
    get.mockResolvedValue({ totalEnrolled: 438 })
    const { result } = mount(() => useStudentsEnrolled('s1', 'y1'))
    expect(result.current).toEqual(LOADING)
    await waitFor(() => expect(result.current).toEqual(known(438)))
    expect(get).toHaveBeenCalledWith('/academics/schools/s1/years/y1/enrollments/summary')
  })

  it('families: the server figure, unavailable when it is left out, off when switched off, not on the server yet or not theirs to read', async () => {
    get.mockResolvedValueOnce({ familyCount: 287 }).mockResolvedValueOnce({})
      .mockRejectedValueOnce(refusal(404, 'FAMILY_COUNT_DISABLED')).mockRejectedValueOnce(refusal(400, 'DASHBOARD_INCLUDE_INVALID'))
      .mockRejectedValueOnce(refusal(403, 'FAMILY_COUNT_NOT_ALLOWED')).mockRejectedValueOnce(refusal(400, 'SCHOOL_ID_REQUIRED'))
    for (const figure of [known(287), UNAVAILABLE, OFF, OFF, OFF, UNAVAILABLE]) {
      const { result } = mount(() => useFamiliesEnrolled('s1', 'y1'))
      await waitFor(() => expect(result.current).toEqual(figure))
    }
    expect(get).toHaveBeenCalledWith('/academics/dashboard/overview', { schoolId: 's1', academicYearId: 'y1', include: 'families' }, expect.anything())
  })

  it('a refusal is unavailable, asked once; without the right to read nothing is asked', async () => {
    get.mockRejectedValue(refusal(403, 'STAFF_SUMMARY_RESTRICTED'))
    const { result } = mount(() => useStaffToday('s1'))
    await waitFor(() => expect(result.current.onStaff).toEqual(UNAVAILABLE))
    expect(get).toHaveBeenCalledTimes(1)
    get.mockClear()
    expect(mount(() => useStaffToday('s1', { canRead: false })).result.current.in).toEqual(OFF)
    expect(get).not.toHaveBeenCalled()
  })

  it("attendance reads the day it is given, under Today's key", async () => {
    get.mockResolvedValue({ todaySummary: { totalRecorded: 436, absent: 24, excused: 0, late: 6 }, sectionCompletion: { sections: [] } })
    const { result, client } = mount(() => useAttendanceToday('s1', 'y1', '2027-02-10'))
    await waitFor(() => expect(result.current.in).toEqual(known(412)))
    expect(get).toHaveBeenCalledWith('/academics/attendance/overview', { schoolId: 's1', academicYearId: 'y1', date: '2027-02-10' })
    expect(client.getQueryData(['home', 'attendance-overview', 's1', 'y1', '2027-02-10'])).toBeDefined()
  })

  it('boarders and riders ask only when the school uses them', async () => {
    expect(mount(() => useBoarders('s1')).result.current).toEqual(OFF)
    expect(mount(() => useRiders('s1')).result.current).toEqual(OFF)
    expect(get).not.toHaveBeenCalled()
    get.mockImplementation(async (url) => (url.includes('transport') ? { items: [{ isActive: true, riderCount: 114 }] } : [{ isActive: true, occupied: 64 }]))
    const on = { acadResidential: true, acadTransport: true }
    const beds = mount(() => useBoarders('s1'), on).result
    const seats = mount(() => useRiders('s1'), on).result
    await waitFor(() => expect(beds.current).toEqual(known(64)))
    await waitFor(() => expect(seats.current).toEqual(known(114)))
  })

  it('a route that says it is off is off, whatever the cached switch said', async () => {
    get.mockRejectedValue(refusal(409, 'TRANSPORT_DISABLED'))
    const { result } = mount(() => useRiders('s1'), { acadTransport: true })
    await waitFor(() => expect(result.current).toEqual(OFF))
  })

  it('approvals: one read for principal and vice principal, two totals', async () => {
    get.mockResolvedValue({ counts: { staff_leave: 2, finance: 3 }, unavailable: [] })
    const { result } = mount(() => ({ principal: useApprovalsWaiting('s1', { money: true }), vp: useApprovalsWaiting('s1', { money: false }) }), { acadApprovalsInbox: true })
    await waitFor(() => expect(result.current.principal.total).toEqual(known(5)))
    expect(result.current.vp.total).toEqual(known(2))
    expect(get).toHaveBeenCalledTimes(1)
  })

  it('approvals: waiting for the switches is loading, off is off, a failed read is unavailable', async () => {
    get.mockReturnValueOnce(new Promise(() => {}))
    expect(mount(() => useApprovalsWaiting('s1', { money: true }), null).result.current.total).toEqual(LOADING)
    expect(mount(() => useApprovalsWaiting('s1', { money: true })).result.current.total).toEqual(OFF)
    get.mockRejectedValue(refusal(403, 'FORBIDDEN'))
    const { result } = mount(() => useApprovalsWaiting('s1', { money: true }), { acadApprovalsInbox: true })
    await waitFor(() => expect(result.current.total).toEqual(UNAVAILABLE))
  })

  it('shares the keys the app already reads under', () => {
    expect(countKeys.staffSummary('s1')).toEqual(['staff', 'summary', 's1'])
    expect(countKeys.enrollment('s1', 'y1')).toEqual(['home', 'enrollment-fallback', 's1', 'y1'])
  })
})
