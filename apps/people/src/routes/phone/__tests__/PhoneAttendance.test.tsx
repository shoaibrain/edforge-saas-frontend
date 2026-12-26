/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within, waitFor, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
import { getPhoneChrome } from '@edforge/config/phone-chrome'
import { resetViewport, setLandscapePhone, setPhone } from '../../../../../../test-utils/phone'
import type * as DateUtils from '@edforge/date-utils'
import type * as PeopleData from '../../../hooks/usePeopleData'
import AttendancePage from '../../attendance'
import { TODAY, leave, roster, staff } from './phone'

const h = vi.hoisted(() => ({
  navigate: vi.fn(),
  config: vi.fn(),
  mark: vi.fn(),
  attendance: vi.fn(),
  search: {} as Record<string, unknown>,
  lead: true,
  leave: { isPending: false, isError: false, data: { items: [] as unknown[], truncated: false }, refetch: () => undefined },
  schoolLeave: vi.fn(),
}))

// These cover the pages the school sees where the v2 frame is off.
vi.mock('@edforge/api-client/features', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useFeature: () => false }))
vi.mock('@tanstack/react-router', async () => (await import('./phone')).routerMock(h.navigate, () => h.search))
vi.mock('@edforge/abac', async () => ({ ...(await vi.importActual<object>('@edforge/abac')), useIsSchoolLead: () => h.lead, useIsTenantAdmin: () => true }))
vi.mock('@edforge/date-utils', async () => {
  const real = await vi.importActual<typeof DateUtils>('@edforge/date-utils')
  return { ...real, useSchoolDate: () => ({ ...real.useSchoolDate(), today: '2026-12-01', calendar: 'gregorian' }) }
})
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../hooks/usePeopleData', async () => ({
  rosterLeaveWindow: (await vi.importActual<typeof PeopleData>('../../../hooks/usePeopleData')).rosterLeaveWindow,
  usePeopleRoster: () => (globalThis as { __roster?: unknown }).__roster,
  useSchoolConfig: () => h.config(),
  useSchoolDays: () => [0, 1, 2, 3, 4, 5],
  useSchoolLeave: (...a: unknown[]) => {
    h.schoolLeave(...a)
    return h.leave
  },
  useStaffAttendance: (...a: unknown[]) => h.attendance(...a),
  useMarkStaffAttendance: () => ({ mutateAsync: h.mark, isPending: false }),
}))

const people = [staff({ staffId: 'anita', firstName: 'Anita', lastSurname: 'Gurung' }), staff({ staffId: 'rajan', firstName: 'Rajan', lastSurname: 'Thapa' })]
const sick = leave({ leaveId: 'l1', staffId: 'anita' })

describe('Staff attendance on a phone (P7): marking, the task screen', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  afterEach(() => resetViewport())
  beforeEach(() => {
    vi.clearAllMocks()
    h.search = { mode: 'mark' }
    h.lead = true
    setPhone()
    ;(globalThis as { __roster?: unknown }).__roster = roster(people, [sick])
    h.leave = { isPending: false, isError: false, data: { items: [sick], truncated: false }, refetch: () => undefined }
    h.config.mockReturnValue({ isSuccess: true, data: { schoolId: 'school-1', features: { staffAttendance: true } } })
    const att = { isPending: false, isError: false, data: { enabled: true, days: [] }, refetch: vi.fn() }
    h.attendance.mockReturnValue(att)
    h.mark.mockResolvedValue({})
  })

  it('starts everyone present, locks full-day leave, and saves the day', async () => {
    const user = userEvent.setup()
    render(<AttendancePage />)
    expect(screen.queryByText(/Days of the month/)).not.toBeInTheDocument()
    expect(screen.getByText('On sick leave')).toBeInTheDocument()
    const rajan = screen.getByRole('radiogroup', { name: /Rajan Thapa/ })
    expect(within(rajan).getByRole('radio', { name: 'Present' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.queryByRole('radiogroup', { name: /Anita Gurung/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save staff attendance' }))
    expect(h.mark).toHaveBeenCalledWith({ date: TODAY, entries: [{ staffId: 'anita', status: 'on_leave' }, { staffId: 'rajan', status: 'present' }], expectedVersion: 0 })
  })

  it('asks the time only for Late, and a note for absent without leave', async () => {
    const user = userEvent.setup()
    render(<AttendancePage />)
    await user.click(within(screen.getByRole('radiogroup', { name: /Rajan Thapa/ })).getByRole('radio', { name: 'Late' }))
    const sheet = await screen.findByRole('dialog', { name: 'When did Rajan Thapa come in?' })
    await user.type(within(sheet).getByLabelText(/Came at/), '10:25')
    await user.click(within(sheet).getByRole('button', { name: 'Done' }))
    expect(await screen.findByText('Late · came at 10:25')).toBeInTheDocument()
    await user.click(within(screen.getByRole('radiogroup', { name: /Rajan Thapa/ })).getByRole('radio', { name: 'Absent' }))
    await user.click(screen.getByRole('button', { name: 'Save staff attendance' }))
    const notes = await screen.findByRole('dialog', { name: '1 person is absent without leave' })
    expect(h.mark).not.toHaveBeenCalled()
    await user.type(within(notes).getByLabelText(/Rajan Thapa/), 'Phoned in unwell')
    await user.click(within(notes).getByRole('button', { name: 'Save staff attendance' }))
    expect(h.mark).toHaveBeenCalledWith(expect.objectContaining({ entries: expect.arrayContaining([{ staffId: 'rajan', status: 'absent', note: 'Phoned in unwell' }]) }))
  })

  it('on a version conflict says someone else saved the day, reads it again and stays on the register (S3-17)', async () => {
    h.search = { mode: 'mark', date: '2026-11-30' }
    const refetch = vi.fn()
    h.attendance.mockReturnValue({ isPending: false, isError: false, data: { enabled: true, days: [] }, refetch })
    h.mark.mockRejectedValue({ response: { status: 409, data: { code: 'STAFF_ATTENDANCE_VERSION_CONFLICT', message: 'Version conflict' } } })
    const user = userEvent.setup()
    render(<AttendancePage />)
    await user.click(screen.getByRole('button', { name: 'Save staff attendance' }))
    await waitFor(() => expect(refetch).toHaveBeenCalled())
    expect(h.navigate).not.toHaveBeenCalledWith({ to: '/attendance', search: { date: '2026-11-30' } })
  })

  it('offers no Save while the day’s saved marks cannot be read, and reads again on Try again', async () => {
    const refetch = vi.fn()
    h.attendance.mockReturnValue({ isPending: false, isError: true, data: undefined, refetch })
    const user = userEvent.setup()
    render(<AttendancePage />)
    expect(screen.queryByRole('button', { name: 'Save staff attendance' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalled()
  })

  it('keeps the person’s marks when the day is read again after a conflict', async () => {
    let att = { isPending: false, isError: false, data: { enabled: true, days: [] as unknown[] }, refetch: vi.fn() }
    h.attendance.mockImplementation(() => att)
    h.mark.mockImplementationOnce(async () => {
      att = { ...att, data: { enabled: true, days: [{ date: TODAY, version: 4, entries: [{ staffId: 'rajan', status: 'present' }] }] } }
      throw { response: { status: 409, data: { code: 'STAFF_ATTENDANCE_VERSION_CONFLICT', message: 'Version conflict' } } }
    })
    const user = userEvent.setup()
    const { rerender } = render(<AttendancePage />)
    const rajan = () => screen.getByRole('radiogroup', { name: /Rajan Thapa/ })
    await user.click(within(rajan()).getByRole('radio', { name: 'Half day' }))
    await user.click(screen.getByRole('button', { name: 'Save staff attendance' }))
    rerender(<AttendancePage />) // the reread day arrives
    expect(within(rajan()).getByRole('radio', { name: 'Half day' })).toHaveAttribute('aria-checked', 'true')
    await user.click(screen.getByRole('button', { name: 'Save staff attendance' }))
    expect(h.mark).toHaveBeenLastCalledWith(expect.objectContaining({ expectedVersion: 4, entries: expect.arrayContaining([{ staffId: 'rajan', status: 'half_day' }]) }))
  })

  it('says so when the school has staff attendance off', () => {
    h.config.mockReturnValue({ isSuccess: true, data: { schoolId: 'school-1', features: {} } })
    render(<AttendancePage />)
    expect(screen.getByRole('link', { name: /Turn/ })).toBeInTheDocument()
    expect(h.attendance).toHaveBeenCalledWith('school-1', expect.any(String), expect.any(String), false)
  })

  it('upright, is Take attendance: it hides the dock, goes back to the day list, and returns there once saved (D6)', async () => {
    h.search = { mode: 'mark', date: '2026-11-30' }
    const user = userEvent.setup()
    render(<AttendancePage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Take attendance' })).toBeInTheDocument()
    expect(getPhoneChrome()).toMatchObject({ chrome: 'pushed', hideTabBar: true })
    expect(screen.getByRole('link', { name: /Staff attendance/ })).toHaveAttribute('href', '/people/attendance?date=2026-11-30')
    await user.click(screen.getByRole('button', { name: 'Save staff attendance' }))
    expect(h.mark).toHaveBeenCalledWith(expect.objectContaining({ date: '2026-11-30' }))
    expect(h.navigate).toHaveBeenCalledWith({ to: '/attendance', search: { date: '2026-11-30' } })
  })

  it('offers a retry, not a spinner for ever, when the school’s configuration cannot be read, and retries it', async () => {
    const config = { isSuccess: false, isError: true, isPending: false, data: undefined, refetch: vi.fn() }
    h.config.mockReturnValue(config)
    // Upright marking, and the page on its side.
    for (const [view, search] of [[setPhone, { mode: 'mark' }], [setLandscapePhone, {}]] as const) {
      view()
      h.search = search
      config.refetch.mockClear()
      const user = userEvent.setup()
      const { unmount } = render(<AttendancePage />)
      await user.click(screen.getByRole('button', { name: 'Try again' }))
      expect(config.refetch).toHaveBeenCalledTimes(1)
      unmount()
    }
  })

  it('on its side, the address is the day list too: a root page with the dock, marking is the task screen', () => {
    h.search = {}
    setLandscapePhone()
    render(<AttendancePage />)
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()
    expect(getPhoneChrome()).toMatchObject({ chrome: 'root', hideTabBar: false })
  })
})

describe('Staff attendance: the day list, a People place (D6)', () => {
  // Neutral names only: Staff 01 to Staff 05.
  const team = [
    staff({ staffId: 's1', firstName: 'Staff', lastSurname: '01' }),
    staff({ staffId: 's2', firstName: 'Staff', lastSurname: '02' }),
    staff({ staffId: 's3', firstName: 'Staff', lastSurname: '03', role: 'admin_staff' }),
    staff({ staffId: 's4', firstName: 'Staff', lastSurname: '04' }),
    staff({ staffId: 's5', firstName: 'Staff', lastSurname: '05' }),
  ]
  const onLeave = leave({ leaveId: 'l5', staffId: 's5', staffName: 'Staff 05' })
  const savedDay = (entries: Array<{ staffId: string; status: string; checkIn?: string }>) => ({ isPending: false, isError: false, isSuccess: true, data: { enabled: true, days: [{ date: TODAY, version: 1, entries }] }, refetch: vi.fn() })
  const saved = savedDay([
    { staffId: 's1', status: 'present', checkIn: '09:52' },
    { staffId: 's2', status: 'present', checkIn: '09:41' },
    { staffId: 's3', status: 'late', checkIn: '10:20' },
    { staffId: 's4', status: 'absent' },
    { staffId: 's5', status: 'on_leave' },
  ])
  const names = () => screen.getAllByRole('link').map((r) => r.textContent?.match(/Staff \d\d/)?.[0])

  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  afterEach(() => resetViewport())
  beforeEach(() => {
    vi.clearAllMocks()
    h.search = {}
    h.lead = true
    setPhone()
    ;(globalThis as { __roster?: unknown }).__roster = roster(team, [onLeave])
    h.leave = { isPending: false, isError: false, data: { items: [], truncated: false }, refetch: () => undefined }
    h.config.mockReturnValue({ isSuccess: true, data: { schoolId: 'school-1', features: { staffAttendance: true } } })
    h.attendance.mockReturnValue(saved)
  })

  it('heads the day “Today · N of M in” and lists who is in by the time they came, then who is not, then who is on leave; the dock stays', () => {
    render(<AttendancePage />)
    // A root page: the shell draws the title.
    expect(getPhoneChrome()).toMatchObject({ chrome: 'root', title: 'Staff attendance', hideTabBar: false })
    expect(screen.getByPlaceholderText('Search staff attendance')).toBeInTheDocument()
    const day = screen.getByRole('region', { name: 'Today · 3 of 5 in' })
    expect(names()).toEqual(['Staff 02', 'Staff 01', 'Staff 03', 'Staff 04', 'Staff 05'])
    const rows = within(day).getAllByRole('link')
    expect(rows[0]).toHaveTextContent('In at 09:41')
    expect(rows[2]).toHaveTextContent('Late · came at 10:20')
    expect(rows[3]).toHaveTextContent('No check-in yet')
    expect(within(rows[3]).getByText('Absent')).toHaveClass('bg-[rgb(var(--state-danger-bg))]')
    expect(rows[4]).toHaveTextContent('On leave')
    expect(within(rows[4]).getByText('Leave')).toHaveClass('bg-[rgb(var(--state-warning-bg))]')
    expect(rows[0]!.querySelector('[data-initials="S0"]')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Take attendance' })).not.toBeInTheDocument()
    expect(h.attendance).toHaveBeenCalledWith('school-1', TODAY, TODAY, true)
  })

  it('opens marking, the task screen, from a row', () => {
    render(<AttendancePage />)
    expect(screen.getAllByRole('link')[0]).toHaveAttribute('href', '/people/attendance?mode=mark')
  })

  it('says “not taken” before the day is saved, calls no one in or not in, and offers Take attendance', async () => {
    h.attendance.mockReturnValue({ isPending: false, isError: false, isSuccess: true, data: { enabled: true, days: [] }, refetch: vi.fn() })
    const user = userEvent.setup()
    render(<AttendancePage />)
    expect(screen.getByRole('region', { name: 'Today · not marked yet' })).toBeInTheDocument()
    expect(screen.queryByText(/In at|Absent|No check-in/)).not.toBeInTheDocument()
    expect(screen.getAllByRole('link').at(-1)).toHaveTextContent('Staff 05')
    expect(screen.getAllByRole('link').at(-1)).toHaveTextContent('On leave')
    expect(screen.getAllByRole('link')[0]).toHaveTextContent('Teacher')
    await user.click(screen.getByRole('button', { name: 'Take attendance' }))
    expect(h.navigate).toHaveBeenCalledWith({ to: '/attendance', search: { mode: 'mark' } })
    await user.click(screen.getByRole('button', { name: 'Filters' }))
    const sheet = await screen.findByRole('dialog', { name: 'Filters' })
    expect(within(within(sheet).getByRole('group', { name: 'Status' })).getAllByRole('checkbox').map((c) => c.textContent)).toEqual(['On leave'])
  })

  it('filters by Status in the sheet, counting the rows it then shows, and opens a link’s filters as chips', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<AttendancePage />)
    await user.click(screen.getByRole('button', { name: 'Filters' }))
    const sheet = await screen.findByRole('dialog', { name: 'Filters' })
    expect(within(within(sheet).getByRole('group', { name: 'Status' })).getAllByRole('checkbox').map((c) => c.textContent)).toEqual(['In', 'Absent', 'On leave'])
    await user.click(within(sheet).getByRole('checkbox', { name: 'Absent' }))
    await user.click(within(sheet).getByRole('checkbox', { name: 'On leave' }))
    await user.click(within(sheet).getByRole('button', { name: 'Show 2 results' }))
    expect(h.navigate.mock.calls.at(-1)?.[0].search({})).toEqual({ filters: 'status:notIn,leave' })
    unmount()
    h.search = { filters: 'status:notIn' }
    render(<AttendancePage />)
    expect(names()).toEqual(['Staff 04'])
    expect(screen.getByRole('button', { name: 'Remove filter Absent' })).toBeInTheDocument()
  })

  it('says when nothing matches, and clears', async () => {
    h.search = { q: 'zzz' }
    const user = userEvent.setup()
    render(<AttendancePage />)
    expect(screen.getByText('No staff attendance match these filters')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(h.navigate.mock.calls.at(-1)?.[0].search({ q: 'zzz' })).toEqual({ q: undefined, filters: undefined })
  })

  it('keeps the dock for who may not keep staff attendance, and where it is off', () => {
    h.lead = false
    const { unmount } = render(<AttendancePage />)
    expect(screen.getByText(/kept by the school/)).toBeInTheDocument()
    expect(getPhoneChrome()?.hideTabBar).toBe(false)
    unmount()
    h.lead = true
    h.config.mockReturnValue({ isSuccess: true, data: { schoolId: 'school-1', features: {} } })
    render(<AttendancePage />)
    expect(screen.getByText('Staff attendance is off')).toBeInTheDocument()
    expect(getPhoneChrome()?.hideTabBar).toBe(false)
    expect(h.attendance).toHaveBeenCalledWith('school-1', TODAY, TODAY, false)
  })

  it('reads the leave of a day before the roster’s window as the register does, on its key: no new read for today', () => {
    // 40 days back: outside the roster's leave (today − 31 to today + 62).
    const old = leave({ leaveId: 'l9', staffId: 's2', staffName: 'Staff 02', startDate: '2026-10-22', endDate: '2026-10-22' })
    h.leave = { isPending: false, isError: false, data: { items: [old], truncated: false }, refetch: () => undefined }
    h.attendance.mockReturnValue({ isPending: false, isError: false, isSuccess: true, data: { enabled: true, days: [] }, refetch: vi.fn() })
    const { unmount } = render(<AttendancePage />)
    // Today: the roster's leave is enough.
    expect(h.schoolLeave).not.toHaveBeenCalledWith('school-1', expect.any(String), expect.any(String), true)
    unmount()
    h.search = { date: '2026-10-22' }
    render(<AttendancePage />)
    expect(h.schoolLeave).toHaveBeenCalledWith('school-1', '2026-10-01', '2026-10-31', true)
    const row = screen.getByRole('link', { name: /Staff 02/ })
    expect(row).toHaveTextContent('On leave')
    expect(within(row).getByText('Leave')).toBeInTheDocument()
  })

  it('offers a retry, not a spinner for ever, when the school’s configuration cannot be read, and retries it', async () => {
    const config = { isSuccess: false, isError: true, isPending: false, data: undefined, refetch: vi.fn() }
    h.config.mockReturnValue(config)
    const user = userEvent.setup()
    render(<AttendancePage />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(config.refetch).toHaveBeenCalledTimes(1)
  })

  it('heads the day in Nepali, with Devanagari digits', async () => {
    await initI18n().changeLanguage('ne')
    try {
      render(<AttendancePage />)
      expect(screen.getByRole('region', { name: 'आज · ५ मध्ये ३ आए' })).toBeInTheDocument()
    } finally {
      cleanup()
      await initI18n().changeLanguage('en')
    }
  })
})
