/**
 * Staff profile (/people/staff/:id?tab=), the approved screen (P4): one
 * profile at every width, shaped by who is looking (D-19). A colleague sees
 * Overview and Work only, with no leave, mobile, confidential details or
 * today's word; a lead and the person see them all; actions follow the rights
 * that allow them. The lifecycle (login, status, primary assignment, roles)
 * still works from the head's ⋯ and the Sign-in tab.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { routerMock } from '../phone/__tests__/phone'

vi.mock('../../lib/api', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() } }))
const route = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))
vi.mock('@tanstack/react-router', () => routerMock(route.navigate, () => route.search, { staffId: 'staff-1' }))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-hill', useAppStore: () => ({}) }))
const admin = vi.hoisted(() => ({ value: true }))
const lead = vi.hoisted(() => ({ value: true }))
const size = vi.hoisted(() => ({ phone: false }))
// The matrix for these personas: a TenantAdmin holds every pair; a lead or a teacher holds staff:view.
vi.mock('@edforge/abac', async () => {
  const { createContext } = await import('react')
  return { ABACContext: createContext(null), usePermission: (action: string) => action === 'view' || admin.value, useIsTenantAdmin: () => admin.value, useIsSchoolLead: () => lead.value || admin.value }
})
vi.mock('@edforge/ui', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useIsPhone: () => size.phone }))

import { toast } from 'sonner'
import { apiGet, apiPatch, apiPost } from '../../lib/api'
import { ABACContext, type ABACContextValue } from '@edforge/abac'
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
const PRIVATE = {
  ...STAFF,
  userId: 'user-1',
  accessStatus: 'active',
  birthDate: '1990-04-12',
  phone: '+977 9851020470',
  addresses: [{ streetNumberName: 'Ward 4, Nilkantha', city: 'Dhading' }],
  emergencyContacts: [{ name: 'Bikram Rai', relationship: 'Husband', phone: '9851033021' }],
}
const PRIMARY = { assignmentId: 'assign-1', staffId: 'staff-1', schoolId: 'school-hill', role: 'teacher', isPrimary: true, beginDate: '2026-04-14', assignmentStatus: 'active' }
const LEAVE = [
  { leaveId: 'lv-1', staffId: 'staff-1', leaveType: 'personal', startDate: '2026-10-05', endDate: '2026-10-06', durationType: 'full_day', totalDays: 2, status: 'approved' },
  { leaveId: 'lv-2', staffId: 'staff-1', leaveType: 'sick', startDate: '2026-09-01', endDate: '2026-09-01', durationType: 'full_day', totalDays: 1, status: 'approved' },
]

let staff: Record<string, unknown>
let assignments: Array<Record<string, unknown>>
let attendanceOn: boolean

function renderPage(signedInAs?: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <ABACContext.Provider value={(signedInAs ? { user: { id: signedInAs } } : null) as ABACContextValue}>
      <QueryClientProvider client={client}>
        <StaffDetailPage />
      </QueryClientProvider>
    </ABACContext.Provider>,
  )
}

const head = async () => screen.findByRole('banner')
const tabNames = async () => (await screen.findAllByRole('tab')).map((x) => x.textContent?.trim())
const calls = () => mock(apiGet).mock.calls.map(([url]) => url as string)

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  admin.value = true
  lead.value = true
  size.phone = false
  attendanceOn = false
  route.search = {}
  staff = { ...STAFF }
  assignments = [PRIMARY]
  broadcastSchoolChange('school-hill', 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat', dateFormat: 'DD/MM/YYYY' })
  mock(apiGet).mockImplementation(async (url: string, params?: Record<string, string>) => {
    if (url === '/staff/staff-1') return staff
    if (url === '/staff/staff-1/employment-history') return { items: [] }
    if (url === '/staff/staff-1/assignments') return { items: assignments }
    if (url === '/staff/staff-1/leave') return { items: LEAVE }
    if (url === '/schools') return { items: [{ schoolId: 'school-hill', name: 'Hillside School', schoolCode: 'HS' }] }
    if (url === '/schools/school-hill/academic-years/current') return { yearId: '2083-academic-year', schoolId: 'school-hill', name: '2083-academic-year', startDate: '2026-04-14', endDate: '2027-04-13', isCurrent: true, status: 'active' }
    if (url === '/schools/school-hill/configuration') return { schoolId: 'school-hill', schoolDays: [0, 1, 2, 3, 4, 5], features: { staffAttendance: attendanceOn } }
    if (url === '/schools/school-hill/staff-attendance') return { enabled: attendanceOn, days: [{ date: params?.from, version: 1, entries: [{ staffId: 'staff-1', status: 'present' }] }] }
    if (url === '/users/user-1/security') return { mfaEnabled: false, activeSessions: 1, failedLoginAttempts: 0, recommendations: [] }
    if (url === '/users/user-1/security/sessions') return { sessions: [] }
    return { items: [] }
  })
})

afterEach(() => resetSchoolContext())

describe('who sees what on a profile (D-19)', () => {
  it('shows a colleague only Overview and Work: no mobile, home, emergency contact, leave, ID card or today, and no actions but Message', async () => {
    admin.value = false
    lead.value = false
    attendanceOn = true
    staff = PRIVATE
    renderPage('user-teacher')
    expect(await tabNames()).toEqual(['Overview', 'Work'])
    expect(screen.getByText('asha@school.example')).toBeInTheDocument()
    for (const hidden of ['Mobile', 'Home', 'In an emergency', 'Leave this year', 'ID card', 'In', 'Bikram Rai · 985•• ••• 021']) expect(screen.queryByText(hidden)).not.toBeInTheDocument()
    expect(screen.queryByText(/Only the school's leaders/)).not.toBeInTheDocument()
    const banner = await head()
    expect(within(banner).getByRole('link', { name: 'Message' })).toHaveAttribute('href', 'mailto:asha@school.example')
    expect(within(banner).queryByRole('button', { name: 'Edit details' })).not.toBeInTheDocument()
    expect(within(banner).queryByRole('button', { name: 'Record leave' })).not.toBeInTheDocument()
    expect(within(banner).queryByRole('button', { name: 'More actions' })).not.toBeInTheDocument()
    expect(calls()).not.toContain('/staff/staff-1/leave')
    expect(calls()).not.toContain('/schools/school-hill/staff-attendance')
  })

  it('opens the Overview, not a private tab, when a colleague types one, and reads nothing private', async () => {
    admin.value = false
    lead.value = false
    staff = PRIVATE
    for (const tab of ['leave', 'records', 'access', 'history']) {
      route.search = { tab }
      const view = renderPage('user-teacher')
      expect(await screen.findByRole('tab', { name: 'Overview', selected: true })).toBeInTheDocument()
      expect(screen.queryByText('Personal record')).not.toBeInTheDocument()
      expect(screen.queryByText('Security Status')).not.toBeInTheDocument()
      view.unmount()
    }
    expect(calls()).not.toContain('/users/user-1/security')
  })

  it('shows the person their own profile in full, with no actions on themselves', async () => {
    admin.value = false
    lead.value = false
    staff = PRIVATE
    renderPage('user-1')
    expect(await tabNames()).toEqual(['Overview', 'Work', 'Leave', 'Records', 'Sign-in'])
    expect(screen.getByText('Mobile')).toBeInTheDocument()
    expect(screen.getByText('985•• ••• 470')).toBeInTheDocument()
    expect(screen.getByText('Ward 4, Nilkantha, Dhading')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'In an emergency' })).toBeInTheDocument()
    expect(await screen.findByText('Leave this year')).toBeInTheDocument()
    expect(screen.getAllByText(/Only the school's leaders, an organization admin and Asha see this/).length).toBeGreaterThan(0)
    const banner = await head()
    expect(within(banner).queryByRole('link', { name: 'Message' })).not.toBeInTheDocument()
    expect(within(banner).queryByRole('button', { name: 'Edit details' })).not.toBeInTheDocument()
  })

  it('shows a lead everything and today’s word, with Message but no Edit or Record leave', async () => {
    admin.value = false
    attendanceOn = true
    staff = PRIVATE
    renderPage('user-vp')
    expect(await tabNames()).toEqual(['Overview', 'Work', 'Leave', 'Records', 'Sign-in'])
    const banner = await head()
    expect(await within(banner).findByText('In')).toBeInTheDocument()
    expect(within(banner).getByRole('link', { name: 'Message' })).toBeInTheDocument()
    expect(within(banner).queryByRole('button', { name: 'Edit details' })).not.toBeInTheDocument()
    expect(within(banner).queryByRole('button', { name: 'Record leave' })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'In an emergency' })).toBeInTheDocument()
  })

  it('gives whoever edits staff Edit details as the one filled button, Record leave, Message and ⋯', async () => {
    const user = userEvent.setup()
    route.search = { tab: 'records' }
    renderPage('user-admin')
    const banner = await head()
    expect(await within(banner).findByRole('button', { name: 'Record leave' })).toBeInTheDocument()
    expect(within(banner).getByRole('link', { name: 'Message' })).toBeInTheDocument()
    await user.click(within(banner).getByRole('button', { name: 'Edit details' }))
    expect(route.navigate).toHaveBeenLastCalledWith({ to: '/staff/$staffId/edit', params: { staffId: 'staff-1' }, search: { from: 'records' } })
    await user.click(within(banner).getByRole('button', { name: 'Record leave' }))
    expect(route.navigate).toHaveBeenLastCalledWith({ to: '/leave', search: { rec: true, who: 'staff-1' } })
  })

  it('shows the leave taken this year by type in days, never an allowance or days left', async () => {
    staff = PRIVATE
    renderPage('user-admin')
    const leave = await screen.findByRole('region', { name: 'Leave this year' })
    expect(await within(leave).findByText('Personal')).toBeInTheDocument()
    expect(within(leave).getByText('2 days')).toBeInTheDocument()
    expect(within(leave).getByText('1 day')).toBeInTheDocument()
    expect(within(leave).queryByText(/left|allowance|of \d+/i)).not.toBeInTheDocument()
  })

  it('shows leaders and the person the ID card, never a colleague', async () => {
    staff = PRIVATE
    renderPage('user-admin')
    expect(await screen.findByRole('heading', { name: 'ID card' })).toBeInTheDocument()
  })
})

describe('the profile’s states', () => {
  it('says the profile could not load and tries again', async () => {
    const user = userEvent.setup()
    const base = mock(apiGet).getMockImplementation() as (url: string) => Promise<unknown>
    mock(apiGet).mockImplementation(async (url: string) => (url === '/staff/staff-1' ? Promise.reject(new Error('down')) : base(url)))
    renderPage()
    expect(await screen.findByText("Couldn't load this profile")).toBeInTheDocument()
    mock(apiGet).mockImplementation(base)
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await head()).toHaveTextContent('Asha Rai')
  })

  it('keeps a calm record for someone who left: no Edit details, leave, ID card or setup', async () => {
    staff = { ...PRIVATE, employmentStatus: 'resigned', terminationDate: '2026-11-15', hireDate: '2020-04-14' }
    renderPage('user-admin')
    const banner = await head()
    expect(within(banner).getByText('Left the school')).toBeInTheDocument()
    expect(within(banner).getByText(/^Here .* · left on /)).toBeInTheDocument()
    expect(within(banner).queryByRole('button', { name: 'Edit details' })).not.toBeInTheDocument()
    expect(within(banner).queryByRole('button', { name: 'Record leave' })).not.toBeInTheDocument()
    expect(screen.queryByText('Leave this year')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'ID card' })).not.toBeInTheDocument()
  })

  it('is one profile on a phone: the same tabs, no button row under the head, and Call in Contact', async () => {
    size.phone = true
    staff = PRIVATE
    renderPage('user-admin')
    expect(await screen.findByRole('heading', { level: 1, name: 'Asha Rai' })).toBeInTheDocument()
    expect(await tabNames()).toEqual(['Overview', 'Work', 'Leave', 'Records', 'Sign-in'])
    expect(screen.queryByRole('button', { name: 'Record leave' })).not.toBeInTheDocument()
    for (const call of screen.getAllByRole('link', { name: 'Call' })) expect(call).toHaveAttribute('href', 'tel:+9779851020470')
  })
})

describe('what the profile shows of the record (HQ QA P2)', () => {
  const UUID = '0b9f6c2e-4f1a-4c33-9d1e-5a7b2c8d9e01'

  it('never shows the internal staff UUID, on the overview or the Records tab', async () => {
    staff = { ...STAFF, staffId: UUID, staffUniqueId: UUID }
    const { unmount } = renderPage()
    await head()
    expect(screen.queryByText(new RegExp(UUID))).not.toBeInTheDocument()
    unmount()
    route.search = { tab: 'records' }
    renderPage()
    expect(await screen.findByText('Staff number')).toBeInTheDocument()
    expect(screen.queryByText(new RegExp(UUID))).not.toBeInTheDocument()
  })

  it('still shows a real staff ID on the Records tab', async () => {
    route.search = { tab: 'records' }
    renderPage()
    expect(await screen.findByText('ST-001')).toBeInTheDocument()
  })
})

describe('staff profile lifecycle', () => {
  it('gives a login from the ⋯ menu and refreshes the record', async () => {
    const user = userEvent.setup()
    mock(apiPost).mockImplementation(async () => {
      staff = { ...STAFF, userId: 'user-1', accessStatus: 'invited' }
      return { staffId: 'staff-1', userId: 'user-1', outcome: 'created', accessStatus: 'invited' }
    })
    renderPage()
    await user.click(within(await head()).getByRole('button', { name: 'More actions' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Give login' }))
    const dialog = await screen.findByRole('dialog', { name: 'Give Asha Rai a login' })
    await user.click(within(dialog).getByRole('button', { name: 'Send login' }))
    await waitFor(() => expect(apiPost).toHaveBeenCalledWith('/staff/staff-1/account', {}))
    expect(toast.success).toHaveBeenCalledWith('Login created for Asha Rai.', { description: 'An invite was emailed to asha@school.example.' })
    await waitFor(() => expect(mock(apiGet).mock.calls.filter(([u]) => u === '/staff/staff-1').length).toBeGreaterThan(1))
  })

  it('moves between tabs through the URL, and the old history link opens Sign-in', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Records' }))
    expect(route.navigate).toHaveBeenLastCalledWith(expect.objectContaining({ search: { tab: 'records' }, replace: true }))
    route.search = { tab: 'history' }
    renderPage()
    expect((await screen.findAllByRole('tab', { name: 'Sign-in', selected: true })).length).toBeGreaterThan(0)
  })

  it('offers a login only to a tenant admin, on the Sign-in tab too', async () => {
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

  it('offers no login to someone whose employment has ended', async () => {
    const user = userEvent.setup()
    staff = { ...STAFF, employmentStatus: 'retired' }
    renderPage()
    await user.click(within(await head()).getByRole('button', { name: 'More actions' }))
    expect(await screen.findByRole('menuitem', { name: 'Rehire' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Give login' })).not.toBeInTheDocument()
  })

  it('lets only who decides leave act on the Leave tab; a lead without it reads it (F-13)', async () => {
    route.search = { tab: 'leave' }
    admin.value = false
    const view = renderPage()
    expect(await screen.findByRole('tab', { name: 'Leave', selected: true })).toBeInTheDocument()
    await waitFor(() => expect(calls()).toContain('/staff/staff-1/leave'))
    expect(screen.queryByRole('button', { name: /Approve/ })).not.toBeInTheDocument()
    view.unmount()

    admin.value = true
    renderPage()
    expect(await screen.findByRole('tab', { name: 'Leave', selected: true })).toBeInTheDocument()
  })

  it('gives credentials and trainings their add buttons only to who edits staff', async () => {
    route.search = { tab: 'records' }
    admin.value = false
    const view = renderPage()
    expect(await screen.findByText('Personal record')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Add Credential/ })).not.toBeInTheDocument()
    view.unmount()
    admin.value = true
    renderPage()
    expect(await screen.findByRole('button', { name: /Add Credential/ })).toBeInTheDocument()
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

  it('opens the status change from the Sign-in tab’s history', async () => {
    const user = userEvent.setup()
    route.search = { tab: 'history' }
    renderPage()
    await user.click(await screen.findByRole('button', { name: /Update Status/ }))
    expect(await screen.findByRole('dialog', { name: "Change Asha Rai's employment status" })).toBeInTheDocument()
  })

  it('has no security score on the Sign-in tab', async () => {
    route.search = { tab: 'access' }
    staff = { ...STAFF, userId: 'user-1', accessStatus: 'active' }
    renderPage()
    expect(await screen.findByText('Security Status')).toBeInTheDocument()
    expect(screen.queryByText('Security Score')).not.toBeInTheDocument()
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

  it('shows no fix when the primary assignment is there, or to someone who is not an admin', async () => {
    const first = renderPage()
    await head()
    await waitFor(() => expect(calls()).toContain('/staff/staff-1/assignments'))
    expect(screen.queryByRole('button', { name: 'Fix' })).not.toBeInTheDocument()
    first.unmount()

    assignments = []
    admin.value = false
    renderPage()
    await head()
    expect(screen.queryByText('Asha has no primary school assignment')).not.toBeInTheDocument()
  })

  it('lists the roles at this school on the Sign-in tab, each with its source', async () => {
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
