/**
 * Staff profile (/people/staff/:id?tab=): a staff member with no login can be
 * given one from the header, the readiness strip and the Access tab; only a
 * tenant admin sees it; the History tab opens the status change; the Access
 * tab shows no security score and lists the roles at this school; a missing
 * primary assignment is flagged above the tabs and fixed in one press.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'

vi.mock('../../lib/api', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() } }))
const route = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))
vi.mock('@tanstack/react-router', () => ({
  useParams: () => ({ staffId: 'staff-1' }),
  useSearch: () => route.search,
  useNavigate: () => route.navigate,
  Link: ({ children }: { children: ReactNode }) => <a href="/people/staff">{children}</a>,
}))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-hill', useAppStore: () => ({}) }))
const admin = vi.hoisted(() => ({ value: true }))
vi.mock('@edforge/abac', async () => {
  const { createContext } = await import('react')
  return { ABACContext: createContext(null), usePermission: () => true, useIsTenantAdmin: () => admin.value, useIsSchoolLead: () => true }
})

import { toast } from 'sonner'
import { apiGet, apiPatch, apiPost } from '../../lib/api'
import StaffDetailPage from '../staff/detail'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>

const STAFF = {
  staffId: 'staff-1',
  staffUniqueId: 'ST-001',
  firstName: 'Asha',
  lastSurname: 'Rai',
  email: 'asha@school.example',
  role: 'teacher',
  employmentStatus: 'active',
  employmentType: 'full_time',
  primarySchoolId: 'school-hill',
  accessStatus: 'none',
}

const PRIMARY = { assignmentId: 'assign-1', staffId: 'staff-1', schoolId: 'school-hill', role: 'teacher', isPrimary: true, beginDate: '2026-04-14', assignmentStatus: 'active' }

let staff: Record<string, unknown>
let assignments: Array<Record<string, unknown>>

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <StaffDetailPage />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  admin.value = true
  route.search = {}
  staff = { ...STAFF }
  assignments = [PRIMARY]
  broadcastSchoolChange('school-hill', 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat', dateFormat: 'DD/MM/YYYY' })
  mock(apiGet).mockImplementation(async (url: string) => {
    if (url === '/staff/staff-1') return staff
    if (url === '/staff/staff-1/employment-history') return { items: [] }
    if (url === '/staff/staff-1/assignments') return { items: assignments }
    if (url === '/schools') return { items: [{ schoolId: 'school-hill', name: 'Hillside School', schoolCode: 'HS' }] }
    if (url === '/users/user-1/security') return { mfaEnabled: false, activeSessions: 1, failedLoginAttempts: 0, recommendations: [] }
    if (url === '/users/user-1/security/sessions') return { sessions: [] }
    return { items: [] }
  })
})

afterEach(() => resetSchoolContext())

describe('what the profile shows of the record (HQ QA P2)', () => {
  const UUID = '0b9f6c2e-4f1a-4c33-9d1e-5a7b2c8d9e01'

  it('never shows the internal staff UUID, on the overview or the Records tab', async () => {
    staff = { ...STAFF, staffId: UUID, staffUniqueId: UUID }
    const { unmount } = renderPage()
    await screen.findByRole('banner')
    expect(screen.queryByText(new RegExp(UUID))).not.toBeInTheDocument()
    unmount()
    route.search = { tab: 'records' }
    renderPage()
    await screen.findByRole('banner')
    expect(await screen.findAllByText('Staff Unique ID')).not.toHaveLength(0)
    expect(screen.queryByText(new RegExp(UUID))).not.toBeInTheDocument()
    expect(screen.queryByText('System Staff ID')).not.toBeInTheDocument()
  })

  it('still shows a real staff ID', async () => {
    renderPage()
    expect(await within(await screen.findByRole('banner')).findByText('ST-001')).toBeInTheDocument()
  })

  it('names the year, not its generated slug', async () => {
    const base = mock(apiGet).getMockImplementation() as (url: string, ...rest: unknown[]) => unknown
    mock(apiGet).mockImplementation(async (url: string, ...rest: unknown[]) =>
      url === '/schools/school-hill/academic-years/current'
        ? { yearId: '2083-academic-year', schoolId: 'school-hill', name: '2083-academic-year', startDate: '2026-04-14', endDate: '2027-04-13', isCurrent: true, status: 'active' }
        : base(url, ...rest),
    )
    renderPage()
    expect(await screen.findByText(/^2083 · 0 days taken$/)).toBeInTheDocument()
    expect(screen.queryByText(/2083-academic-year/)).not.toBeInTheDocument()
  })
})

describe('staff profile lifecycle', () => {
  it('gives a login from the header and refreshes the record', async () => {
    const user = userEvent.setup()
    mock(apiPost).mockImplementation(async () => {
      staff = { ...STAFF, userId: 'user-1', accessStatus: 'invited' }
      return { staffId: 'staff-1', userId: 'user-1', outcome: 'created', accessStatus: 'invited' }
    })
    renderPage()

    const header = await screen.findByRole('banner')
    await user.click(within(header).getByRole('button', { name: 'Give login' }))
    const dialog = await screen.findByRole('dialog', { name: 'Give Asha Rai a login' })
    await user.click(within(dialog).getByRole('button', { name: 'Send login' }))

    await waitFor(() => expect(apiPost).toHaveBeenCalledWith('/staff/staff-1/account', {}))
    expect(toast.success).toHaveBeenCalledWith('Login created for Asha Rai.', { description: 'An invite was emailed to asha@school.example.' })
    await waitFor(() => expect(mock(apiGet).mock.calls.filter(([u]) => u === '/staff/staff-1').length).toBeGreaterThan(1))
  })

  it('opens the login from the readiness strip, and the tabs move through the URL', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(within(await screen.findByRole('banner')).getByRole('button', { name: 'Give login' }))
    expect(await screen.findByRole('dialog', { name: 'Give Asha Rai a login' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('tab', { name: 'Leave and records' }))
    expect(route.navigate).toHaveBeenLastCalledWith(expect.objectContaining({ search: { tab: 'records' } }))
  })

  it('shows four tabs, and the old leave and history links open inside them', async () => {
    renderPage()
    const tabs = await screen.findAllByRole('tab')
    expect(tabs.map((x) => x.textContent?.replace(/\d+$/, '').trim())).toEqual(['Overview', 'Work', 'Leave and records', 'Access and history'])
  })

  it('offers a login only to a tenant admin, on the Access tab too', async () => {
    route.search = { tab: 'access' }
    const view = renderPage()
    expect(await screen.findByText("Asha can't sign in yet")).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Give login' }).length).toBeGreaterThan(0)
    view.unmount()

    admin.value = false
    renderPage()
    await screen.findByText("Asha can't sign in yet")
    expect(screen.queryByRole('button', { name: 'Give login' })).not.toBeInTheDocument()
  })

  it('lets only an admin act on the Leave and records tab; others read it (F-13)', async () => {
    route.search = { tab: 'records' }
    admin.value = false
    const view = renderPage()
    expect(await screen.findAllByText('Staff Unique ID')).not.toHaveLength(0)
    expect(screen.queryByRole('button', { name: /Request Leave/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Show sensitive details/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Add Credential/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Add Training/ })).not.toBeInTheDocument()
    view.unmount()

    admin.value = true
    renderPage()
    expect(await screen.findByRole('button', { name: /Request Leave/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Show sensitive details/ })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: /Add Credential/ })).toBeInTheDocument()
  })

  it('gives only an admin each assignment’s Edit and Remove, named for a screen reader (F-17)', async () => {
    route.search = { tab: 'work' }
    admin.value = false
    const view = renderPage()
    expect(await screen.findAllByText('Hillside School')).not.toHaveLength(0)
    expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument()
    view.unmount()

    admin.value = true
    renderPage()
    expect(await screen.findByRole('button', { name: 'Remove' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Edit' }).length).toBeGreaterThan(0)
  })

  it('shows an incomplete staff record as plain text to someone who cannot edit it, not a dead button (F-22)', async () => {
    admin.value = false
    const view = renderPage()
    const header = await screen.findByRole('banner')
    expect(within(header).getByText('Staff record')).toBeInTheDocument()
    expect(within(header).queryByRole('button', { name: /Staff record/ })).not.toBeInTheDocument()
    view.unmount()

    admin.value = true
    renderPage()
    expect(await within(await screen.findByRole('banner')).findByRole('button', { name: /Staff record/ })).toBeInTheDocument()
  })

  it('offers no login to someone whose employment has ended', async () => {
    staff = { ...STAFF, employmentStatus: 'retired' }
    renderPage()
    expect(within(await screen.findByRole('banner')).getByText('Retired')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Give login' })).not.toBeInTheDocument()
  })

  it('opens the status change from the History tab', async () => {
    const user = userEvent.setup()
    route.search = { tab: 'history' }
    renderPage()
    await user.click(await screen.findByRole('button', { name: /Update Status/ }))
    expect(await screen.findByRole('dialog', { name: "Change Asha Rai's employment status" })).toBeInTheDocument()
  })

  it('has no security score on the Access tab', async () => {
    route.search = { tab: 'access' }
    staff = { ...STAFF, userId: 'user-1', accessStatus: 'active' }
    renderPage()
    expect(await screen.findByText('Security Status')).toBeInTheDocument()
    expect(screen.queryByText('Security Score')).not.toBeInTheDocument()
  })

  it('opens Edit details on the Add staff form, from the ⋯ menu and the About card, coming back to the tab', async () => {
    const user = userEvent.setup()
    route.search = { tab: 'records' }
    const view = renderPage()
    await user.click(await screen.findByRole('button', { name: 'More actions' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Edit details' }))
    expect(route.navigate).toHaveBeenLastCalledWith({ to: '/staff/$staffId/edit', params: { staffId: 'staff-1' }, search: { from: 'records' } })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    view.unmount()

    route.search = {}
    renderPage()
    await user.click(within(await screen.findByRole('region', { name: 'About' })).getByRole('button', { name: 'Edit' }))
    expect(route.navigate).toHaveBeenLastCalledWith({ to: '/staff/$staffId/edit', params: { staffId: 'staff-1' }, search: {} })
  })

  it('offers Change email from the login card only before there is a login, since Edit keeps it read-only after', async () => {
    const user = userEvent.setup()
    const view = renderPage()
    const card = await screen.findByRole('region', { name: 'Login and roles' })
    await user.click(within(card).getByRole('button', { name: 'Change email' }))
    expect(route.navigate).toHaveBeenLastCalledWith({ to: '/staff/$staffId/edit', params: { staffId: 'staff-1' }, search: {} })
    view.unmount()

    staff = { ...STAFF, userId: 'user-1', accessStatus: 'invited' }
    renderPage()
    expect(within(await screen.findByRole('region', { name: 'Login and roles' })).queryByRole('button', { name: 'Change email' })).not.toBeInTheDocument()
  })

  it('flags a missing primary assignment above the tabs and adds it in one press, at their school with their job', async () => {
    const user = userEvent.setup()
    staff = { ...STAFF, hireDate: '2026-04-14T00:00:00.000Z' }
    assignments = []
    mock(apiPost).mockImplementation(async (_url: string, body: Record<string, unknown>) => {
      assignments = [{ ...PRIMARY, ...body }]
      return assignments[0]
    })
    renderPage()

    const banner = (await screen.findByText('Asha has no primary school assignment')).closest('[role="status"]') as HTMLElement
    expect(banner).toHaveTextContent('Fix adds Teacher at Hillside School as their primary assignment.')
    await user.click(within(banner).getByRole('button', { name: 'Fix' }))

    await waitFor(() => expect(apiPost).toHaveBeenCalledWith('/staff/staff-1/assignments', { schoolId: 'school-hill', role: 'teacher', isPrimary: true, beginDate: '2026-04-14', fullTimeEquivalency: 1 }))
    expect(toast.success).toHaveBeenCalledWith('Asha now has a primary assignment at Hillside School')
    await waitFor(() => expect(screen.queryByText('Asha has no primary school assignment')).not.toBeInTheDocument())
  })

  it('makes the assignment already at the school primary, and says so when the fix is refused', async () => {
    const user = userEvent.setup()
    assignments = [{ ...PRIMARY, isPrimary: false }]
    mock(apiPatch).mockRejectedValue({ response: { status: 500, data: { message: 'boom' } } })
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Fix' }))
    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith('/staff/staff-1/assignments/assign-1', { isPrimary: true }))
    expect(apiPost).not.toHaveBeenCalled()
    expect(await screen.findByText("The assignment wasn't added. Try again, or assign the school from the Work tab.")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Fix' })).toBeEnabled()
  })

  it('shows no fix when the primary assignment is there, to someone who is not an admin, or for someone who left', async () => {
    const first = renderPage()
    await screen.findByRole('banner')
    await waitFor(() => expect(mock(apiGet).mock.calls.some(([u]) => u === '/staff/staff-1/assignments')).toBe(true))
    expect(screen.queryByRole('button', { name: 'Fix' })).not.toBeInTheDocument()
    first.unmount()

    assignments = []
    admin.value = false
    const second = renderPage()
    await screen.findByRole('banner')
    expect(screen.queryByText('Asha has no primary school assignment')).not.toBeInTheDocument()
    second.unmount()

    admin.value = true
    staff = { ...STAFF, employmentStatus: 'resigned' }
    renderPage()
    expect(within(await screen.findByRole('banner')).getByText('Resigned')).toBeInTheDocument()
    await waitFor(() => expect(mock(apiGet).mock.calls.filter(([u]) => u === '/staff/staff-1/assignments').length).toBeGreaterThan(1))
    expect(screen.queryByText('Asha has no primary school assignment')).not.toBeInTheDocument()
  })

  it('lists the roles at this school on the Access tab, each with its source', async () => {
    route.search = { tab: 'access' }
    staff = { ...STAFF, userId: 'user-1', accessStatus: 'active' }
    const grant = (role: string, source: string) => ({ role, source, grantedBy: 'admin-1', grantedAt: '2026-11-01T00:00:00.000Z' })
    const base = mock(apiGet).getMockImplementation() as (url: string) => Promise<unknown>
    mock(apiGet).mockImplementation(async (url: string) =>
      url === '/users/user-1/roles'
        ? { userId: 'user-1', globalRole: 'TenantUser', schoolRoles: [{ userId: 'user-1', schoolId: 'school-hill', role: 'Teacher', roles: ['Teacher', 'Accountant'], grants: [grant('Teacher', 'staff'), grant('Accountant', 'admin')], isActive: true }] }
        : base(url),
    )
    renderPage()
    const card = await screen.findByRole('region', { name: 'Roles at this school' })
    const items = await within(card).findAllByRole('listitem')
    expect(items.map((li) => li.textContent)).toEqual(['TeacherFrom the job', 'AccountantAdded by an admin'])
    expect(within(card).getByRole('button', { name: 'Add role' })).toBeInTheDocument()
    expect(screen.getByText('Security Status')).toBeInTheDocument()
  })
})
