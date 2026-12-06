/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setPhone } from '../../../../../../test-utils/phone'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Overview } from '../../overview'
import { TODAY, leave, roster, staff } from './phone'

const h = vi.hoisted(() => ({
  navigate: vi.fn(),
  roster: vi.fn(),
  config: vi.fn(),
  attendance: vi.fn(),
  cantSignIn: undefined as number | undefined,
  openSheet: vi.fn(),
  lead: true,
  admin: true,
  schoolDays: [0, 1, 2, 3, 4, 5, 6],
}))

vi.mock('@tanstack/react-router', async () => (await import('./phone')).routerMock(h.navigate, () => ({})))
vi.mock('@edforge/abac', async () => ({ ...(await vi.importActual<object>('@edforge/abac')), useIsSchoolLead: () => h.lead, useIsTenantAdmin: () => h.admin }))
vi.mock('@edforge/config/account-sheet', () => ({ openAccountSheet: () => h.openSheet() }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../hooks/usePeopleData', () => ({
  usePeopleRoster: () => h.roster(),
  useSchoolConfig: () => h.config(),
  useStaffAttendance: (...args: unknown[]) => h.attendance(...args),
  useStaffCantSignIn: (_school: string, enabled: boolean) => (enabled ? h.cantSignIn : undefined),
  usePeopleAudit: () => ({ data: [] }),
  useSchoolDays: () => h.schoolDays,
}))

// Neutral names only: Staff 01 to Staff 05.
const people = [
  staff({ staffId: 's1', firstName: 'Staff', lastSurname: '01' }),
  staff({ staffId: 's2', firstName: 'Staff', lastSurname: '02', accessStatus: 'none' }),
  staff({ staffId: 's3', firstName: 'Staff', lastSurname: '03', accessStatus: 'invited', phone: undefined }),
  staff({ staffId: 's4', firstName: 'Staff', lastSurname: '04' }),
  staff({ staffId: 's5', firstName: 'Staff', lastSurname: '05', role: 'admin_staff' }),
]
const leaves = [
  leave({ leaveId: 'l1', staffId: 's1', staffName: 'Staff 01', endDate: '2026-12-03' }),
  leave({ leaveId: 'l2', staffId: 's4', staffName: 'Staff 04', status: 'pending', startDate: '2026-12-08', endDate: '2026-12-08' }),
]
const on = { data: { schoolId: 'school-1', features: { staffAttendance: true } }, isSuccess: true, isPending: false }
const off = { data: { schoolId: 'school-1', features: {} }, isSuccess: true, isPending: false }
const saved = (entries: Array<{ staffId: string; status: string }>) => ({ isSuccess: true, isPending: false, data: { enabled: true, days: [{ date: TODAY, version: 1, entries }] } })
const notSaved = { isSuccess: true, isPending: false, data: { enabled: true, days: [] } }

const region = (name: string) => screen.getByRole('region', { name })

describe('People overview upright (board E1)', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  afterEach(() => resetViewport())
  beforeEach(() => {
    vi.clearAllMocks()
    h.lead = true
    h.schoolDays = [0, 1, 2, 3, 4, 5, 6]
    h.admin = true
    h.cantSignIn = 6
    setPhone()
    h.roster.mockReturnValue(roster(people, leaves))
    h.config.mockReturnValue(on)
    h.attendance.mockReturnValue(saved([
      { staffId: 's1', status: 'on_leave' },
      { staffId: 's2', status: 'present' },
      { staffId: 's3', status: 'late' },
      { staffId: 's4', status: 'absent' },
      { staffId: 's5', status: 'present' },
    ]))
  })

  it('leads with In today (in, of the day’s register) and Away (on leave and not in) in warning ink', () => {
    render(<Overview />)
    expect(screen.getByText('In today')).toBeInTheDocument()
    expect(screen.getByText('3 of 5')).toBeInTheDocument()
    expect(screen.getByText('staff signed in for the day')).toBeInTheDocument()
    expect(screen.getByText('Away').nextElementSibling).toHaveTextContent('2')
    expect(screen.getByText('Away').nextElementSibling).toHaveClass('text-[rgb(var(--state-warning-fg))]')
    expect(screen.getByText('1 on leave · 1 not in')).toBeInTheDocument()
    expect(h.attendance).toHaveBeenCalledWith('school-1', TODAY, TODAY, true)
  })

  it('says Not taken until today’s staff attendance is saved, and calls no one “not in”', () => {
    h.attendance.mockReturnValue(notSaved)
    render(<Overview />)
    expect(screen.getByText('Not taken')).toHaveClass('text-[rgb(var(--state-warning-fg))]')
    expect(screen.getByText('Take today’s staff attendance')).toBeInTheDocument()
    expect(screen.getByText('1 on leave')).toBeInTheDocument()
    expect(screen.queryByText(/not in/)).not.toBeInTheDocument()
  })

  it('shows who is on staff where the school keeps no staff attendance, and reads none', () => {
    h.config.mockReturnValue(off)
    render(<Overview />)
    expect(screen.queryByText('In today')).not.toBeInTheDocument()
    expect(screen.getByText('On staff').nextElementSibling).toHaveTextContent('5')
    expect(screen.getByText('4 working today')).toBeInTheDocument()
    expect(h.attendance).toHaveBeenCalledWith('school-1', TODAY, TODAY, false)
  })

  it('on a day the school is closed, says so rather than how many are working (#777 QA 7d)', () => {
    h.config.mockReturnValue(off)
    h.schoolDays = [0, 1, 2, 3, 4, 5, 6].filter((d) => d !== new Date(`${TODAY}T00:00:00Z`).getUTCDay())
    render(<Overview />)
    expect(screen.getByText('On staff').nextElementSibling).toHaveTextContent('5')
    expect(screen.getByText('No school today')).toBeInTheDocument()
    expect(screen.queryByText(/working today/)).not.toBeInTheDocument()
  })

  it('puts the staff who can’t sign in first in Needs you, counted from the roster like the Staff list, then the rest', () => {
    // The summary says 6 (it counts people who have left); the roster's people on staff are the list's figure (#777 QA 2).
    render(<Overview />)
    const rows = within(region('Needs you')).getAllByRole('link')
    expect(rows.map((r) => r.textContent)).toEqual(['2 staff can’t sign in: invite them', '1 leave request to answer', '4 teachers without a classroom', '1 phone number to add'])
    expect(rows[0]).toHaveAttribute('href', '/people/staff')
    expect(rows[1]).toHaveAttribute('href', '/people/leave')
    expect(rows[3]).toHaveAttribute('href', '/people/staff?flag=nophone')
  })

  it('sends “left, still signs in” to Staff with its chip, the same link the filter reads', () => {
    const gone = staff({ staffId: 's6', firstName: 'Staff', lastSurname: '06', employmentStatus: 'terminated', terminationDate: '2026-10-01', accessStatus: 'active' })
    h.roster.mockReturnValue(roster([...people, gone], leaves))
    render(<Overview />)
    const row = within(region('Needs you')).getByRole('link', { name: '1 person who left can still sign in' })
    expect(row).toHaveAttribute('href', '/people/staff?flag=leftlogin')
  })

  it('takes the summary’s exact figure only until the roster’s logins are read', () => {
    h.roster.mockReturnValue(roster(people.map((p) => ({ ...p, accessStatus: undefined })), leaves))
    render(<Overview />)
    expect(within(region('Needs you')).getAllByRole('link')[0]).toHaveTextContent('6 staff can’t sign in')
  })

  it('counts from the roster when the summary has no exact answer, and leaves teachers without a classroom out until classrooms are read', () => {
    h.cantSignIn = undefined
    h.roster.mockReturnValue({ ...roster(people, leaves), classroomsReady: false })
    render(<Overview />)
    const rows = within(region('Needs you')).getAllByRole('link')
    expect(rows[0]).toHaveTextContent('2 staff can’t sign in: invite them')
    expect(screen.queryByText(/without a classroom/)).not.toBeInTheDocument()
  })

  it('lists who is away today: leave with when they are back, then who is not in', () => {
    render(<Overview />)
    const away = within(region('Away today')).getAllByRole('link')
    expect(away).toHaveLength(2)
    expect(away[0]).toHaveTextContent('Staff 01')
    expect(away[0]).toHaveTextContent('Teacher · sick leave')
    expect(away[0]).toHaveTextContent(/Till/)
    expect(away[0]).toHaveAttribute('href', '/people/staff/s1')
    expect(away[1]).toHaveTextContent('Staff 04')
    expect(away[1]).toHaveTextContent('Teacher · not in yet')
    expect(within(away[0]).getByText('S0')).toHaveAttribute('aria-hidden', 'true')
  })

  it('opens the account sheet from the setup row, for admins only', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<Overview />)
    const setup = screen.getByRole('button', { name: 'Users, access and roles are set up in Settings › Organization' })
    // The shared SetupRow, as on Finance: it says it opens a sheet.
    expect(setup).toHaveAttribute('aria-haspopup', 'dialog')
    await user.click(setup)
    expect(h.openSheet).toHaveBeenCalledTimes(1)
    expect(h.navigate).not.toHaveBeenCalled()
    unmount()
    h.admin = false
    render(<Overview />)
    expect(screen.queryByText('Users, access and roles are set up in Settings › Organization')).not.toBeInTheDocument()
  })

  it('has no teaching load, nothing coming soon and no table', () => {
    render(<Overview />)
    expect(screen.queryByText(/Teaching load|periods a week|Coming soon/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('shows no Needs you and no Away figure to someone who is not a school leader', () => {
    h.lead = false
    h.admin = false
    h.roster.mockReturnValue(roster(people))
    render(<Overview />)
    expect(screen.queryByRole('region', { name: 'Needs you' })).not.toBeInTheDocument()
    expect(screen.queryByText('Away')).not.toBeInTheDocument()
    expect(screen.getByText('On staff')).toBeInTheDocument()
  })

  it('counts in Devanagari digits in Nepali', async () => {
    await initI18n().changeLanguage('ne')
    try {
      render(<Overview />)
      expect(screen.getByText('५ मध्ये ३')).toBeInTheDocument()
      expect(screen.getByText('अनुपस्थित').nextElementSibling).toHaveTextContent('२')
      expect(within(region('तपाईंको ध्यान चाहिने')).getAllByRole('link')[0]).toHaveTextContent('२ कर्मचारी')
    } finally {
      await initI18n().changeLanguage('en')
    }
  })
})
