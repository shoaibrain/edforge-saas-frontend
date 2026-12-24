/**
 * People › a person › Edit (/people/staff/:id/edit): the Add staff form in
 * edit mode. It is filled from GET /staff/:id, shows the staff ID without
 * making one, keeps the job locked to the school assignment, keeps the email
 * read-only once there is a login, and sends PATCH /staff/:id with only what
 * changed before going back to the profile tab it came from.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'

const navigate = vi.hoisted(() => vi.fn())
const route = vi.hoisted(() => ({ search: {} as Record<string, unknown> }))
const tenant = vi.hoisted(() => ({ archetype: 'PABSON' as string | null }))
const staffService = vi.hoisted(() => ({ getStaff: vi.fn(), updateStaff: vi.fn(), getStaffByEmail: vi.fn(), sendInvitation: vi.fn(), getEmploymentHistory: vi.fn() }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useParams: () => ({ staffId: 'staff-1' }),
  useSearch: () => route.search,
  Link: ({ children }: { children: ReactNode }) => <a href="/people/staff">{children}</a>,
}))
vi.mock('../../services/staff.service', () => ({ staffService }))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-hill' }))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: tenant.archetype }) }))
vi.mock('../../hooks/usePeopleData', () => ({ usePeopleRoster: () => ({ rows: [], counts: { onStaff: 12 } }) }))
vi.mock('../../hooks/useSchools', () => ({ useSchools: () => ({ schoolMap: new Map([['school-hill', 'Hill School']]) }) }))
vi.mock('../../hooks/useDepartments', () => ({ useDepartments: () => ({ data: [{ id: 'dept-sci', name: 'Science', code: 'SCI' }] }) }))
vi.mock('../../components/staff', () => ({
  EmploymentStatusDialog: ({ staff }: { staff: { firstName: string } }) => <div role="dialog" aria-label={`Change status of ${staff.firstName}`} />,
  GiveLoginDialog: ({ staff }: { staff: { firstName: string } }) => <div role="dialog" aria-label={`Give ${staff.firstName} a login`} />,
  resendFailed: vi.fn(),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import { toast } from 'sonner'
import StaffEditPage from '../staff/edit'
import { AsPersona, type Persona } from '../../__tests__/as-persona'

let persona: Persona = 'TenantAdmin'

const STAFF = {
  staffId: 'staff-1',
  staffUniqueId: 'SR2047',
  tenantId: 't',
  firstName: 'Sunita',
  lastSurname: 'Rai',
  gender: 'female',
  birthDate: '1990-04-12',
  email: 'sunita.rai@school.example',
  phone: '+977 9800001047',
  role: 'teacher',
  title: 'English · Head of English',
  employmentType: 'full_time',
  employmentStatus: 'active',
  hireDate: '2024-04-14',
  primarySchoolId: 'school-hill',
  status: 'active',
  accessStatus: 'none',
  addresses: [{ addressTypeDescriptor: 'home', province: 'Bagmati', municipality: 'Lalitpur', streetNumberName: 'Pulchowk', country: 'NPL' }],
  emergencyContacts: [{ name: 'Bikram Rai', relationship: 'husband', phone: '98510 33021' }],
  createdAt: '2024-04-14',
  updatedAt: '2024-04-14',
}

function renderPage(over: Record<string, unknown> = {}) {
  staffService.getStaff.mockResolvedValue({ ...STAFF, ...over })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <AsPersona persona={persona}>
      <QueryClientProvider client={client}>
        <StaffEditPage />
      </QueryClientProvider>
    </AsPersona>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  persona = 'TenantAdmin'
  route.search = {}
  tenant.archetype = 'PABSON'
  staffService.updateStaff.mockResolvedValue(STAFF)
  staffService.getStaffByEmail.mockRejectedValue(new Error('404'))
  // A resignation and a rehire: the start date anchors that history, so it is locked.
  staffService.getEmploymentHistory.mockResolvedValue([
    { historyId: 'h1', staffId: 'staff-1', previousStatus: 'active', newStatus: 'resigned', effectiveDate: '2025-03-31', createdAt: '2025-03-31' },
    { historyId: 'h2', staffId: 'staff-1', previousStatus: 'resigned', newStatus: 'active', effectiveDate: '2025-06-01', createdAt: '2025-06-01' },
  ])
})

describe('who may edit staff: the ABAC matrix, edit:staff at their school (16 Dec)', () => {
  it('opens the form for the Principal', async () => {
    persona = 'Principal'
    renderPage()
    expect(await screen.findByRole('heading', { level: 1, name: 'Edit Sunita Rai' })).toBeInTheDocument()
  })

  it('refuses the Vice Principal, naming who can', async () => {
    persona = 'VicePrincipal'
    renderPage()
    expect(await screen.findByText('Only the principal or an organization admin can edit staff details.')).toBeInTheDocument()
    expect(screen.queryByLabelText(/First name/)).not.toBeInTheDocument()
  })
})

describe('Edit staff', () => {
  it('fills the Add staff form from the record and shows the staff ID without making one', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { level: 1, name: 'Edit Sunita Rai' })).toBeInTheDocument()
    expect(screen.getByLabelText(/First name/)).toHaveValue('Sunita')
    expect(screen.getByLabelText(/Last name/)).toHaveValue('Rai')
    expect(screen.getByLabelText(/Job title/)).toHaveValue('Head of English')
    expect(screen.getByRole('checkbox', { name: /English/ })).toBeChecked()
    expect(screen.getByLabelText(/Mobile/)).toHaveValue('9800001047')
    expect(screen.getByLabelText(/^Email/)).toHaveValue('sunita.rai@school.example')
    expect(screen.getByLabelText(/Municipality/)).toHaveValue('Lalitpur')
    expect(screen.getByLabelText(/Ward and tole/)).toHaveValue('Pulchowk')
    expect(screen.getByLabelText(/Emergency contact/)).toHaveValue('Bikram Rai, husband, 98510 33021')
    const id = screen.getByLabelText(/Staff ID/)
    expect(id).toHaveValue('SR2047')
    expect(id).toHaveAttribute('readonly')
    expect(within(screen.getByRole('complementary', { name: 'Their staff card' })).getByText('SR2047')).toBeInTheDocument()
    // Same structure as Add staff: numbered sections, Ready on day one, the dock.
    for (const h of ['Who', 'Job', 'Contact', 'Government register', 'Login']) expect(screen.getByRole('heading', { level: 2, name: h })).toBeInTheDocument()
    expect(screen.getByText('Ready on day one')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeInTheDocument()
    expect(screen.queryByText('Add another after this')).not.toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: 'Send now' })).not.toBeInTheDocument()
  })

  it('keeps the job locked to the school assignment, with the way to the Work tab', async () => {
    const user = userEvent.setup()
    renderPage()
    const teacher = await screen.findByRole('radio', { name: /Teacher/ })
    expect(teacher).toBeChecked()
    expect(teacher).toBeDisabled()
    expect(screen.getByRole('radio', { name: 'Principal' })).toBeDisabled()
    expect(screen.getByText('The job belongs to their school assignment, so it is changed on the Work tab.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Open the Work tab' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/staff/$staffId', params: { staffId: 'staff-1' }, search: { tab: 'work' } })
  })

  it('opens the status change instead of editing the employment status', async () => {
    const user = userEvent.setup()
    renderPage()
    expect(await screen.findByText(/Employment status: Active\./)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Change status' }))
    expect(screen.getByRole('dialog', { name: 'Change status of Sunita' })).toBeInTheDocument()
  })

  it('keeps the email read-only once there is a login, and says where the login is managed', async () => {
    renderPage({ accessStatus: 'active', userId: 'user-1' })
    const email = await screen.findByLabelText(/^Email/)
    expect(email).toHaveAttribute('readonly')
    expect(screen.getByText("This is their login's email. They've signed in with it, so it can't be changed yet.")).toBeInTheDocument()
    const login = screen.getByRole('region', { name: 'Login' })
    expect(within(login).getByText('Signs in')).toBeInTheDocument()
    expect(within(login).getByRole('button', { name: 'Manage on the Access tab' })).toBeInTheDocument()
  })

  it('lets the email be edited, and offers Give login, when there is no login', async () => {
    const user = userEvent.setup()
    renderPage()
    const email = await screen.findByLabelText(/^Email/)
    expect(email).not.toHaveAttribute('readonly')
    const login = screen.getByRole('region', { name: 'Login' })
    expect(within(login).getByText('No login')).toBeInTheDocument()
    await user.click(within(login).getByRole('button', { name: 'Give login' }))
    expect(screen.getByRole('dialog', { name: 'Give Sunita a login' })).toBeInTheDocument()
  })

  it('offers Send again when the login was sent but not used', async () => {
    const user = userEvent.setup()
    staffService.sendInvitation.mockResolvedValue({})
    renderPage({ accessStatus: 'invited', userId: 'user-1' })
    await user.click(await screen.findByRole('button', { name: 'Send again' }))
    expect(staffService.sendInvitation).toHaveBeenCalledWith('user-1')
  })

  it('links an unused login to Change login email on the Access tab', async () => {
    const user = userEvent.setup()
    renderPage({ accessStatus: 'invited', userId: 'user-1' })
    expect(await screen.findByText(/so it can't be edited here\./)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Change it on the Access tab' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/staff/$staffId', params: { staffId: 'staff-1' }, search: { tab: 'access' } })
  })

  it('sends only what changed, says Saved, and goes back to the tab it came from', async () => {
    const user = userEvent.setup()
    route.search = { from: 'records' }
    renderPage()
    const first = await screen.findByLabelText(/First name/)
    await user.clear(first)
    await user.type(first, 'Sunitaa')
    await user.clear(screen.getByLabelText(/Mobile/))
    await user.type(screen.getByLabelText(/Mobile/), '9761234567')
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(staffService.updateStaff).toHaveBeenCalledTimes(1))
    expect(staffService.updateStaff).toHaveBeenCalledWith('staff-1', { firstName: 'Sunitaa', phone: '9761234567' })
    expect(toast.success).toHaveBeenCalledWith('Saved')
    expect(navigate).toHaveBeenCalledWith({ to: '/staff/$staffId', params: { staffId: 'staff-1' }, search: { tab: 'records' } })
  })

  it('checks the form the way Add staff does and sends nothing until it passes', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.clear(await screen.findByLabelText(/Mobile/))
    await user.type(screen.getByLabelText(/Mobile/), '12345')
    await user.clear(screen.getByLabelText(/Last name/))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Fix 2 things above')).toBeInTheDocument()
    expect(screen.getByText('Enter 10 digits, starting 97 or 98')).toBeInTheDocument()
    expect(staffService.updateStaff).not.toHaveBeenCalled()
  })

  it('never looks for a same-name duplicate', async () => {
    renderPage()
    await screen.findByLabelText(/First name/)
    expect(screen.queryByRole('note')).not.toBeInTheDocument()
  })

  it('shows a refused save in place', async () => {
    const user = userEvent.setup()
    staffService.updateStaff.mockRejectedValue(Object.assign(new Error('Bad'), { isAxiosError: true, response: { status: 400, data: { message: 'The phone is already used' } } }))
    renderPage()
    const first = await screen.findByLabelText(/First name/)
    await user.type(first, 'a')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('The phone is already used')).toBeInTheDocument()
    expect(navigate).not.toHaveBeenCalled()
  })

  it('lets the start date be corrected when they have never left or been rehired', async () => {
    staffService.getEmploymentHistory.mockResolvedValue([])
    renderPage()
    await waitFor(() => expect(screen.getByLabelText(/Starts/)).not.toHaveAttribute('readonly'))
    expect(screen.queryByText('Set when they were added. A rehire is a status change.')).not.toBeInTheDocument()
  })

  it('keeps the start date read-only once they have left', async () => {
    staffService.getEmploymentHistory.mockResolvedValue([])
    renderPage({ employmentStatus: 'terminated', terminationDate: '2026-06-01' })
    expect(await screen.findByLabelText(/Starts/)).toHaveAttribute('readonly')
    expect(screen.getByText('Set when they were added. A rehire is a status change.')).toBeInTheDocument()
  })

  it('shows the start date read-only after a rehire, and names the fields the server would not change', async () => {
    const user = userEvent.setup()
    staffService.updateStaff.mockRejectedValue(
      Object.assign(new Error('Request failed with status code 400'), {
        isAxiosError: true,
        response: { status: 400, data: { code: 'STAFF_FIELD_NOT_EDITABLE', message: 'PATCH /staff/:staffId does not change email', fields: [{ field: 'email', use: 'the login' }] } },
      }),
    )
    renderPage()
    const starts = await screen.findByLabelText(/Starts/)
    expect(starts).toHaveAttribute('readonly')
    expect(screen.getByText('Set when they were added. A rehire is a status change.')).toBeInTheDocument()
    await user.type(screen.getByLabelText(/^Email/), 'x')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText("These can't be changed here:")).toBeInTheDocument()
    expect(screen.getByText("Email: it is their sign-in, so it isn't changed from the staff record.")).toBeInTheDocument()
    expect(screen.queryByText(/PATCH \/staff/)).not.toBeInTheDocument()
  })

  it('asks before Cancel drops unsaved changes', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.type(await screen.findByLabelText(/First name/), 'a')
    await user.click(screen.getAllByRole('button', { name: 'Cancel' })[0])
    await user.click(within(await screen.findByRole('alertdialog', { name: 'Discard your changes?' })).getByRole('button', { name: 'Keep editing' }))
    expect(navigate).not.toHaveBeenCalled()
    await user.click(screen.getAllByRole('button', { name: 'Cancel' })[0])
    await user.click(within(await screen.findByRole('alertdialog', { name: 'Discard your changes?' })).getByRole('button', { name: 'Discard' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/staff/$staffId', params: { staffId: 'staff-1' }, search: {} })
  })

  it('shows the government register only where the school is PABSON', async () => {
    tenant.archetype = 'GENERIC'
    renderPage()
    await screen.findByLabelText(/First name/)
    expect(screen.queryByRole('heading', { name: 'Government register' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Government staff ID/)).not.toBeInTheDocument()
  })

  it('checks the government staff ID and sends it when it changes', async () => {
    const user = userEvent.setup()
    renderPage()
    const emis = await screen.findByLabelText(/Government staff ID/)
    await user.type(emis, '1234')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Enter the 16 digits, numbers only')).toBeInTheDocument()
    await user.type(emis, '567890123456')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(staffService.updateStaff).toHaveBeenCalledWith('staff-1', { emisStaffId: '1234567890123456' }))
  })
})
