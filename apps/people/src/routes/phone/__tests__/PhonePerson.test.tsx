/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setPhone } from '../../../../../../test-utils/phone'
import StaffDetailPage from '../../staff/detail'
import { leave, roster, staff } from './phone'

const h = vi.hoisted(() => ({
  navigate: vi.fn(),
  search: {} as Record<string, unknown>,
  detail: vi.fn(),
  roles: vi.fn(),
  security: vi.fn(),
  invite: vi.fn(),
  admin: true,
  lead: true,
  scheduled: null as null | { employmentStatus: string; effectiveDate: string; reason?: string },
}))

vi.mock('@edforge/api-client/photos', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useApiImage: (path: string | null | undefined) => (path ? `blob:${path}` : null),
}))
vi.mock('@tanstack/react-router', async () => (await import('./phone')).routerMock(h.navigate, () => h.search, { staffId: 'anita' }))
vi.mock('@edforge/abac', async () => ({ ...(await vi.importActual<object>('@edforge/abac')), useIsSchoolLead: () => h.lead || h.admin, useIsTenantAdmin: () => h.admin, usePermission: (action: string) => action === 'view' || h.admin }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../hooks/useSchools', () => ({ useSchools: () => ({ schoolMap: new Map([['school-1', 'Hillside School']]) }) }))
vi.mock('../../../hooks/usePeopleData', async () => ({
  ...(await vi.importActual<object>('../../../hooks/usePeopleData')),
  usePeopleRoster: () => (globalThis as { __roster?: unknown }).__roster,
  useSchoolDays: () => [0, 1, 2, 3, 4, 5],
}))
vi.mock('../../../hooks', async () => ({
  ...(await vi.importActual<object>('../../../hooks')),
  useStaffDetail: () => h.detail(),
  useStaffLeaveRequests: () => ({ data: [] }),
  useUserRoles: () => h.roles(),
}))
vi.mock('../../../hooks/useStaff', async () => ({
  ...(await vi.importActual<object>('../../../hooks/useStaff')),
  useScheduledEmploymentChange: (_id: string, enabled: boolean) => ({ data: enabled ? h.scheduled : null }),
}))
vi.mock('../../../services/people.service', async () => ({
  ...(await vi.importActual<object>('../../../services/people.service')),
  peopleService: { getUserSecurity: () => h.security() },
}))
vi.mock('../../../services/staff.service', async () => ({
  ...(await vi.importActual<object>('../../../services/staff.service')),
  staffService: { sendInvitation: (id: string) => h.invite(id) },
}))

const anita = staff({ staffId: 'anita', firstName: 'Anita', lastSurname: 'Gurung', accessStatus: 'invited', hireDate: '2022-04-14' })
const renderPage = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><StaffDetailPage /></QueryClientProvider>)

const photoImg = (src: string) => Array.from(document.querySelectorAll('img')).find((img) => img.getAttribute('src') === src)

describe('One person on a phone (P3, P4)', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  afterEach(() => resetViewport())
  beforeEach(() => {
    vi.clearAllMocks()
    h.search = {}
    h.admin = true
    h.lead = true
    h.scheduled = null
    setPhone()
    ;(globalThis as { __roster?: unknown }).__roster = roster([anita], [leave({ leaveId: 'l1', staffId: 'anita', endDate: '2026-12-03' })])
    h.detail.mockReturnValue({ data: anita, isLoading: false, isError: false, refetch: vi.fn() })
    h.roles.mockReturnValue({ isSuccess: true, data: { userId: 'user-anita', globalRole: 'TenantUser', schoolRoles: [{ schoolId: 'school-1', role: 'Teacher', roles: ['Teacher', 'Parent'], grants: [{ role: 'Teacher', source: 'staff' }, { role: 'Parent', source: 'guardian' }] }] } })
    h.security.mockResolvedValue({ mfaEnabled: false, lastLoginAt: null })
    h.invite.mockResolvedValue({})
  })

  it('shows the person with a back to Staff, actions, set up and records, and no tab strip', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'Anita Gurung' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Staff/ })).toHaveAttribute('href', '/people/staff')
    expect(screen.getByText(/On sick leave until/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Call' })).toHaveAttribute('href', 'tel:9851000000')
    expect(screen.getByRole('link', { name: 'Record leave' })).toHaveAttribute('href', '/people/leave?rec=true&who=anita')
    expect(screen.getByRole('region', { name: /Set up · 2 of 4/ })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Records' })).getByRole('link', { name: /Sign-in and roles/ })).toHaveAttribute('href', '/people/staff/anita?tab=access')
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
  })

  it('shows the person’s own photo in its 96px copy (A-1, FS-10)', () => {
    const withPhoto = { ...anita, photoUrl: '/staff/anita/photo?v=5' }
    ;(globalThis as { __roster?: unknown }).__roster = roster([withPhoto])
    h.detail.mockReturnValue({ data: withPhoto, isLoading: false, isError: false, refetch: vi.fn() })
    renderPage()
    expect(photoImg('blob:/staff/anita/photo?v=5&size=96')).toBeTruthy()
  })

  it('shows a status change dated ahead, as the wider profile does (#921)', async () => {
    h.scheduled = { employmentStatus: 'on_leave', effectiveDate: '2026-12-20', reason: 'Study leave' }
    renderPage()
    expect(await screen.findByText(/Study leave/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancel change' })).toBeInTheDocument()
  })

  it('shows no scheduled change to someone who is not an organization admin', () => {
    h.scheduled = { employmentStatus: 'on_leave', effectiveDate: '2026-12-20', reason: 'Study leave' }
    h.admin = false
    renderPage()
    expect(screen.queryByText(/Study leave/)).not.toBeInTheDocument()
  })

  it('shows a teacher on a colleague no call, and Work as the only record; typed record and sign-in addresses say who sees them (16 Dec)', () => {
    h.admin = false
    h.lead = false
    const view = renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'Anita Gurung' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Call' })).not.toBeInTheDocument()
    const records = screen.getByRole('region', { name: 'Records' })
    expect(within(records).getAllByRole('link')).toHaveLength(1)
    expect(within(records).queryByRole('link', { name: /Sign-in and roles/ })).not.toBeInTheDocument()
    view.unmount()
    for (const tab of ['access', 'leave', 'records', 'history']) {
      h.search = { tab }
      const page = renderPage()
      expect(screen.getByText("Only the school's leaders, an organization admin and Anita see this.")).toBeInTheDocument()
      page.unmount()
    }
  })

  it('keeps Record leave for those who can open the form', () => {
    h.admin = false
    renderPage()
    expect(screen.queryByRole('link', { name: 'Record leave' })).not.toBeInTheDocument()
  })

  it('leaves two-step sign-in out when the sign-in service could not say (R4B-6)', async () => {
    h.security.mockResolvedValue({ mfaEnabled: null, lastLoginAt: null })
    h.search = { tab: 'access' }
    renderPage()
    expect(await screen.findByRole('heading', { level: 1, name: 'Sign-in and roles' })).toBeInTheDocument()
    await act(() => new Promise((r) => setTimeout(r, 30)))
    expect(screen.queryByText('Two-step sign-in')).not.toBeInTheDocument()
  })

  it('separates the job from the sign-in roles and sends the invite again', async () => {
    const user = userEvent.setup()
    h.search = { tab: 'access' }
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'Sign-in and roles' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Anita Gurung/ })).toHaveAttribute('href', '/people/staff/anita')
    const roles = screen.getByRole('region', { name: 'What they can open in EdForge' })
    expect(within(roles).getByText('Teacher · from the job')).toBeInTheDocument()
    expect(within(roles).getByText('Parent · from a guardian link')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'What they do at school' })).getByText('Job')).toBeInTheDocument()
    expect(await screen.findByText('Two-step sign-in')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Send again' }))
    expect(h.invite).toHaveBeenCalledWith('user-anita')
  })
})
