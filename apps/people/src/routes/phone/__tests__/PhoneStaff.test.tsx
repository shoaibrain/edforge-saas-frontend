/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setPhone } from '../../../../../../test-utils/phone'
import StaffPage from '../../staff'
import { leave, roster, staff } from './phone'

const h = vi.hoisted(() => ({ navigate: vi.fn(), roster: vi.fn(), search: {} as Record<string, unknown> }))

vi.mock('@tanstack/react-router', async () => (await import('./phone')).routerMock(h.navigate, () => h.search))
vi.mock('@edforge/abac', async () => ({ ...(await vi.importActual<object>('@edforge/abac')), useIsSchoolLead: () => true, useIsTenantAdmin: () => true }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../hooks/usePeopleData', () => ({ usePeopleRoster: () => h.roster() }))

const people = [
  staff({ staffId: 'anita', firstName: 'Anita', lastSurname: 'Gurung', title: 'class teacher of 5 A' }),
  staff({ staffId: 'bimala', firstName: 'Bimala', lastSurname: 'Karki', accessStatus: 'invited', phone: '9841 22 33 44' }),
  staff({ staffId: 'dipesh', firstName: 'Dipesh', lastSurname: 'Maharjan', role: 'admin_staff' }),
]

describe('Staff on a phone (P2)', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  afterEach(() => resetViewport())
  beforeEach(() => {
    vi.clearAllMocks()
    h.search = {}
    setPhone()
    h.roster.mockReturnValue(roster(people, [leave({ leaveId: 'l1', staffId: 'anita' })]))
  })

  it('groups rows by job family, one exception badge each, and pushes the person', () => {
    render(<StaffPage />)
    expect(screen.getByText('3 on staff · 2 working today')).toBeInTheDocument()
    const teachers = screen.getByRole('region', { name: 'Teachers · 2' })
    expect(within(teachers).getByRole('link', { name: /Anita Gurung/ })).toHaveAttribute('href', '/people/staff/anita')
    expect(within(teachers).getByRole('link', { name: /Anita Gurung/ })).toHaveTextContent('On leave')
    expect(within(teachers).getByRole('link', { name: /Bimala Karki/ })).toHaveTextContent('No sign-in')
    expect(screen.getByRole('region', { name: 'Office · 1' })).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  })

  it('applies a Needs attention row as the flag filter', async () => {
    const user = userEvent.setup()
    render(<StaffPage />)
    await user.click(within(screen.getByRole('region', { name: 'Needs attention' })).getByRole('button', { name: /Invited, not signed in yet/ }))
    expect(h.navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/staff', replace: true }))
  })

  it('filters by status and job in one sheet', async () => {
    const user = userEvent.setup()
    render(<StaffPage />)
    await user.click(screen.getByRole('button', { name: /Filters/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Filters' })
    await user.click(within(sheet).getByRole('radio', { name: /On leave/ }))
    expect(h.navigate).not.toHaveBeenCalled()
    await user.click(within(sheet).getByRole('button', { name: 'Apply' }))
    expect(h.navigate).toHaveBeenCalledTimes(1)
  })

  it('finds people by phone number and says when nobody matches', () => {
    h.search = { q: '98412233' }
    const { unmount } = render(<StaffPage />)
    expect(screen.getByRole('link', { name: /Bimala Karki/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Anita Gurung/ })).not.toBeInTheDocument()
    unmount()
    h.search = { q: 'zzz' }
    render(<StaffPage />)
    expect(screen.getByText('No one on staff matches “zzz”')).toBeInTheDocument()
  })
})
