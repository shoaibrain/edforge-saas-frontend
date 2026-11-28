/**
 * People › Add staff: one page; nothing is sent until the name, job and email
 * are there; the create goes to the active school; "Send now" sends the
 * login with it; classrooms are never asked for.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'

const navigate = vi.hoisted(() => vi.fn())
const staffService = vi.hoisted(() => ({ createStaff: vi.fn(), createStaffWithUser: vi.fn(), getStaffByEmail: vi.fn() }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('../../services/staff.service', () => ({ staffService }))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-hill' }))
vi.mock('@edforge/abac', () => ({ useIsTenantAdmin: () => true, useIsSchoolLead: () => true }))
const rosterRows = vi.hoisted(() => [
  { id: 'old-sabina', name: 'Sabina Thapa', staff: { staffId: 'old-sabina', firstName: 'Sabina', lastSurname: 'Thapa', role: 'teacher', staffUniqueId: 'ST3092', gender: 'female' }, today: { kind: 'left', status: 'resigned', on: '2026-03-20' } },
  { id: '11e3bdca-7051-4c1e-9d2a-7f0b5c3e2a10', name: 'Bibhuti Mukhiya', staff: { staffId: '11e3bdca-7051-4c1e-9d2a-7f0b5c3e2a10', firstName: 'Bibhuti', lastSurname: 'Mukhiya', role: 'principal', staffUniqueId: '11e3bdca-7051-4c1e-9d2a-7f0b5c3e2a10' }, today: { kind: 'left', status: 'resigned' } },
])
vi.mock('../../hooks/usePeopleData', () => ({ usePeopleRoster: () => ({ rows: rosterRows, counts: { onStaff: 12 } }) }))
vi.mock('../../hooks/useSchools', () => ({ useSchools: () => ({ schoolMap: new Map([['school-hill', 'Hill School']]) }) }))
vi.mock('../../components/staff', () => ({ EmploymentStatusDialog: ({ staff }: { staff: { firstName: string } }) => <div role="dialog" aria-label={`Rehire ${staff.firstName}`} /> }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const tenant = vi.hoisted(() => ({ archetype: null as string | null }))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: tenant.archetype }) }))
const departments = vi.hoisted(() => ({ value: [] as Array<{ id: string; name: string; code: string }> }))
vi.mock('../../hooks/useDepartments', () => ({ useDepartments: () => ({ data: departments.value }) }))

import StaffNewPage from '../staff/new'

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <StaffNewPage />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  tenant.archetype = null
  departments.value = []
  staffService.getStaffByEmail.mockRejectedValue(new Error('404'))
  staffService.createStaff.mockResolvedValue({ staffId: 'new-1' })
  staffService.createStaffWithUser.mockResolvedValue({ staff: { staffId: 'new-2' }, user: { userId: 'u' } })
})

async function fillBasics(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/First name/), 'Sunita')
  await user.type(screen.getByLabelText(/Last name/), 'Rai')
  await user.click(screen.getByRole('radio', { name: 'Teacher' }))
  await user.type(screen.getByLabelText(/^Email/), 'sunita.rai@school.np')
}

describe('Add staff', () => {
  it('sends nothing until name, job and email are there, and says how many things to fix', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('button', { name: 'Add staff' }))
    expect(await screen.findByText('Fix 4 things above')).toBeInTheDocument()
    expect(screen.getByText('Pick a job', { selector: '#add-job-error' })).toBeInTheDocument()
    expect(staffService.createStaff).not.toHaveBeenCalled()
  })

  it('creates the staff member at the active school and opens the profile', async () => {
    const user = userEvent.setup()
    renderPage()
    await fillBasics(user)
    expect(within(screen.getByRole('complementary', { name: 'What gets made' })).getByText(/^SR\d{4}$/)).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Later, from their profile' })).toBeChecked()
    await user.click(screen.getByRole('checkbox', { name: /English/ }))
    await user.click(screen.getByRole('button', { name: 'Add staff' }))
    expect(staffService.createStaff).toHaveBeenCalledWith(expect.objectContaining({ firstName: 'Sunita', role: 'teacher', title: 'English', primarySchoolId: 'school-hill', staffUniqueId: expect.stringMatching(/^SR\d{4}$/) }))
    expect(navigate).toHaveBeenCalledWith({ to: '/staff/$staffId', params: { staffId: 'new-1' }, search: {} })
  })

  it('sends the login with the create when Send now is picked, and says so on the button', async () => {
    const user = userEvent.setup()
    renderPage()
    await fillBasics(user)
    await user.click(screen.getByRole('radio', { name: 'Send now' }))
    const rail = screen.getByRole('complementary', { name: 'What gets made' })
    expect(within(rail).getByText('Sent when you press Add staff')).toBeInTheDocument()
    expect(screen.getByText(/Signs in as Teacher, from the job/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add and send login' }))
    expect(staffService.createStaffWithUser).toHaveBeenCalledWith(expect.objectContaining({ createUserAccount: true, globalRole: 'TenantUser' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/staff/$staffId', params: { staffId: 'new-2' }, search: {} })
  })

  it('warns when the email already belongs to someone', async () => {
    const user = userEvent.setup()
    staffService.getStaffByEmail.mockResolvedValue({ staffId: 'old', firstName: 'Sunita', lastSurname: 'Rai' })
    renderPage()
    await user.type(screen.getByLabelText(/^Email/), 'sunita.rai@school.np')
    await user.tab()
    expect(await screen.findByText('Sunita Rai already uses this email.')).toBeInTheDocument()
  })

  it('finds someone of the same name who left and offers to rehire them', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.type(screen.getByLabelText(/First name/), 'sabina')
    await user.type(screen.getByLabelText(/Last name/), 'thapa')
    expect(await screen.findByText('Sabina Thapa might already be here.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Rehire instead' }))
    expect(screen.getByRole('dialog', { name: 'Rehire Sabina' })).toBeInTheDocument()
  })

  it('shows the staff ID, never the record UUID, and no date when none is known', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.type(screen.getByLabelText(/First name/), 'sabina')
    await user.type(screen.getByLabelText(/Last name/), 'thapa')
    const sabina = await screen.findByRole('note')
    expect(sabina).toHaveTextContent('(Teacher · ST3092)')
    await user.clear(screen.getByLabelText(/First name/))
    await user.clear(screen.getByLabelText(/Last name/))
    await user.type(screen.getByLabelText(/First name/), 'bibhuti')
    await user.type(screen.getByLabelText(/Last name/), 'mukhiya')
    const note = await screen.findByRole('note')
    expect(note).toHaveTextContent('A Bibhuti Mukhiya left (Principal).')
    expect(note).not.toHaveTextContent('11e3bdca')
    expect(note).not.toHaveTextContent(' on ')
  })

  it('asks for the government register only where the school is PABSON, and sends it with the create', async () => {
    const user = userEvent.setup()
    const first = renderPage()
    expect(screen.queryByRole('heading', { name: 'Government register' })).not.toBeInTheDocument()
    first.unmount()

    tenant.archetype = 'PABSON'
    renderPage()
    expect(screen.getByRole('heading', { level: 2, name: 'Government register' })).toBeInTheDocument()
    expect(screen.getByText(/fills government reporting exports/)).toBeInTheDocument()
    await fillBasics(user)
    await user.type(screen.getByLabelText(/Government staff ID/), '1234567890123456')
    await user.click(screen.getByRole('button', { name: 'Add staff' }))
    expect(staffService.createStaff).toHaveBeenCalledWith(expect.objectContaining({ emisStaffId: '1234567890123456' }))
  })

  it('offers the school departments in the Job section, when it has any', async () => {
    const first = renderPage()
    expect(screen.queryByText('Department')).not.toBeInTheDocument()
    first.unmount()
    departments.value = [{ id: 'dept-sci', name: 'Science', code: 'SCI' }]
    renderPage()
    expect(within(screen.getByRole('region', { name: 'Job' })).getByText('Department')).toBeInTheDocument()
  })
})
