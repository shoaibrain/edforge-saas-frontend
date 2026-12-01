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
  audit: vi.fn(),
  lead: true,
  admin: true,
}))

vi.mock('@tanstack/react-router', async () => (await import('./phone')).routerMock(h.navigate, () => ({})))
vi.mock('@edforge/abac', async () => ({ ...(await vi.importActual<object>('@edforge/abac')), useIsSchoolLead: () => h.lead, useIsTenantAdmin: () => h.admin }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../hooks/useSchools', () => ({ useSchools: () => ({ schoolMap: new Map([['school-1', 'Hillside School']]) }) }))
vi.mock('../../../hooks/usePeopleData', () => ({
  usePeopleRoster: () => h.roster(),
  useSchoolConfig: () => h.config(),
  useStaffAttendance: (...args: unknown[]) => h.attendance(...args),
  usePeopleAudit: (...args: unknown[]) => h.audit(...args),
  useSchoolDays: () => [0, 1, 2, 3, 4, 5],
}))

const people = [
  staff({ staffId: 'anita', firstName: 'Anita', lastSurname: 'Gurung' }),
  staff({ staffId: 'bimala', firstName: 'Bimala', lastSurname: 'Karki', accessStatus: 'invited' }),
  staff({ staffId: 'chandra', firstName: 'Chandra', lastSurname: 'Thapa', employmentStatus: 'resigned', accessStatus: 'active' }),
]

describe('People on a phone (P1)', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  afterEach(() => resetViewport())
  beforeEach(() => {
    vi.clearAllMocks()
    h.lead = true
    h.admin = true
    setPhone()
    h.roster.mockReturnValue(roster(people, [leave({ leaveId: 'l1', staffId: 'anita', staffName: 'Anita Gurung' }), leave({ leaveId: 'l2', staffId: 'bimala', status: 'pending', startDate: '2026-12-05', endDate: '2026-12-05' })]))
    h.config.mockReturnValue({ data: { schoolId: 'school-1', features: {} }, isSuccess: true })
    h.attendance.mockReturnValue({ data: undefined, isSuccess: false })
    h.audit.mockReturnValue({ data: [] })
  })

  it('renders the phone screen, not the desktop band, and counts in vs away from the roster', () => {
    render(<Overview />)
    expect(screen.queryByRole('region', { name: 'Staff room' })).not.toBeInTheDocument()
    expect(screen.getByText('1 of 2 staff')).toBeInTheDocument()
    expect(screen.getByText('1 on leave')).toBeInTheDocument()
    expect(screen.getByText('Anita Gurung (sick leave)')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('reads staff attendance only when the school has it on', () => {
    render(<Overview />)
    expect(h.attendance).toHaveBeenCalledWith('school-1', TODAY, TODAY, false)
    expect(h.audit).not.toHaveBeenCalled()
    h.config.mockReturnValue({ data: { schoolId: 'school-1', features: { staffAttendance: true } }, isSuccess: true })
    h.attendance.mockReturnValue({ isSuccess: true, data: { enabled: true, days: [{ date: TODAY, version: 1, entries: [{ staffId: 'anita', status: 'on_leave' }, { staffId: 'bimala', status: 'late' }] }] } })
    render(<Overview />)
    expect(h.attendance).toHaveBeenLastCalledWith('school-1', TODAY, TODAY, true)
    expect(screen.getByText('1 late · 1 on leave')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Staff attendance/ })).toHaveTextContent('Marked')
  })

  it('lists what needs the operator, most urgent first', () => {
    render(<Overview />)
    const needs = within(screen.getByRole('region', { name: 'Needs you' })).getAllByRole('link')
    expect(needs[0]).toHaveTextContent('Left, but can still sign in')
    expect(needs[0]).toHaveAttribute('href', '/people/staff?flag=leftlogin')
    expect(needs[1]).toHaveTextContent('Leave requests')
  })

  it('shows the error with a retry', async () => {
    const user = userEvent.setup()
    const r = { ...roster(people), ready: false, error: new Error('down') }
    h.roster.mockReturnValue(r)
    render(<Overview />)
    await user.click(screen.getByRole('button', { name: /Try again/ }))
    expect(r.refetch).toHaveBeenCalled()
  })

  it('offers adding staff to admins on an empty school', async () => {
    const user = userEvent.setup()
    h.roster.mockReturnValue(roster([]))
    render(<Overview />)
    await user.click(screen.getAllByRole('button', { name: 'Add staff' })[0])
    expect(h.navigate).toHaveBeenCalledWith({ to: '/staff/new' })
  })
})
