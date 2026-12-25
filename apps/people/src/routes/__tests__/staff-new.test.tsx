/**
 * People › Add staff: one page; nothing is sent until the name, job and email
 * are there; the create goes to the active school; "Send now" sends the
 * login with it; an email that already signs in to the workspace is linked
 * instead, with no second login and no invite; classrooms are never asked for.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'

const navigate = vi.hoisted(() => vi.fn())
const staffService = vi.hoisted(() => ({ createStaff: vi.fn(), createStaffWithUser: vi.fn(), getStaffByEmail: vi.fn(), findLoginByEmail: vi.fn() }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('../../services/staff.service', () => ({ staffService }))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-hill' }))
const rosterRows = vi.hoisted(() => [
  { id: 'old-sabina', name: 'Sabina Thapa', staff: { staffId: 'old-sabina', firstName: 'Sabina', lastSurname: 'Thapa', role: 'teacher', staffUniqueId: 'ST3092', gender: 'female' }, today: { kind: 'left', status: 'resigned', on: '2026-03-20' } },
  { id: '11e3bdca-7051-4c1e-9d2a-7f0b5c3e2a10', name: 'Bibhuti Mukhiya', staff: { staffId: '11e3bdca-7051-4c1e-9d2a-7f0b5c3e2a10', firstName: 'Bibhuti', lastSurname: 'Mukhiya', role: 'principal', staffUniqueId: '11e3bdca-7051-4c1e-9d2a-7f0b5c3e2a10' }, today: { kind: 'left', status: 'resigned' } },
])
vi.mock('../../hooks/usePeopleData', () => ({ usePeopleRoster: () => ({ rows: rosterRows, counts: { onStaff: 12 } }) }))
vi.mock('../../hooks/useSchools', () => ({ useSchools: () => ({ schoolMap: new Map([['school-hill', 'Hill School']]) }) }))
vi.mock('../../components/staff', () => ({ EmploymentStatusDialog: ({ staff }: { staff: { firstName: string } }) => <div role="dialog" aria-label={`Rehire ${staff.firstName}`} />, resendFailed: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } }))
const tenant = vi.hoisted(() => ({ archetype: null as string | null }))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: tenant.archetype }) }))
const departments = vi.hoisted(() => ({ value: [] as Array<{ id: string; name: string; code: string }> }))
vi.mock('../../hooks/useDepartments', () => ({ useDepartments: () => ({ data: departments.value }) }))

import { toast } from 'sonner'
import StaffNewPage from '../staff/new'
import { AsPersona, type Persona } from '../../__tests__/as-persona'

let persona: Persona = 'TenantAdmin'

const LOGIN = { userId: 'user-9', email: 'sunita.rai@school.example', firstName: 'Sunita', lastName: 'Rai', globalRole: 'TenantAdmin', status: 'active', accountStatus: 'active' }

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <AsPersona persona={persona}>
      <QueryClientProvider client={client}>
        <StaffNewPage />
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
  tenant.archetype = null
  departments.value = []
  staffService.getStaffByEmail.mockRejectedValue(new Error('404'))
  staffService.findLoginByEmail.mockResolvedValue(undefined)
  staffService.createStaff.mockResolvedValue({ staffId: 'new-1' })
  staffService.createStaffWithUser.mockResolvedValue({ staff: { staffId: 'new-2' }, user: { userId: 'u' } })
})

async function fillBasics(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/First name/), 'Sunita')
  await user.type(screen.getByLabelText(/Last name/), 'Rai')
  await user.click(screen.getByRole('radio', { name: 'Teacher' }))
  await user.type(screen.getByLabelText(/^Email/), 'sunita.rai@school.example')
}

describe('who may add staff: the ABAC matrix, create:staff (16 Dec)', () => {
  it('opens the form for the Principal', async () => {
    persona = 'Principal'
    renderPage()
    expect(screen.getByLabelText(/First name/)).toBeInTheDocument()
    expect(screen.queryByText(/can add staff/)).not.toBeInTheDocument()
  })

  it('offers the Principal no sign-in, and their save makes none', async () => {
    persona = 'Principal'
    const user = userEvent.setup()
    renderPage()
    expect(screen.queryByRole('region', { name: 'Sign-in' })).not.toBeInTheDocument()
    expect(screen.getByText('Only an organization admin can give logins')).toBeInTheDocument()
    expect(screen.queryByText(/a few days before they start/)).not.toBeInTheDocument()
    await fillBasics(user)
    await user.click(screen.getByRole('button', { name: 'Add Sunita as a teacher' }))
    expect(staffService.createStaff).toHaveBeenCalledWith(expect.not.objectContaining({ userId: expect.anything() }))
    expect(staffService.createStaffWithUser).not.toHaveBeenCalled()
  })

  it.each(['VicePrincipal', 'Teacher', 'Accountant'] as const)('refuses a %s, naming who can', (who) => {
    persona = who
    renderPage()
    expect(screen.getByText('Only the principal or an organization admin can add staff.')).toBeInTheDocument()
    expect(screen.queryByLabelText(/First name/)).not.toBeInTheDocument()
  })
})

describe('Add staff', () => {
  it('sends nothing until name, job and email are there, and says how many things to fix', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('button', { name: /^Add (staff|\S+ as )/ }))
    expect(await screen.findByText('Fix 4 things above')).toBeInTheDocument()
    expect(screen.getByText('Pick a job', { selector: '#add-job-error' })).toBeInTheDocument()
    expect(staffService.createStaff).not.toHaveBeenCalled()
  })

  it('creates the staff member at the active school and opens the profile', async () => {
    const user = userEvent.setup()
    renderPage()
    await fillBasics(user)
    expect(within(screen.getByRole('complementary', { name: 'What the ID card will look like' })).getByText(/^SR\d{4}$/)).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Later, from their profile' })).toBeChecked()
    await user.click(screen.getByRole('checkbox', { name: /English/ }))
    await user.click(screen.getByRole('button', { name: /^Add (staff|\S+ as )/ }))
    expect(staffService.createStaff).toHaveBeenCalledWith(expect.objectContaining({ firstName: 'Sunita', role: 'teacher', title: 'English', primarySchoolId: 'school-hill', staffUniqueId: expect.stringMatching(/^SR\d{4}$/) }))
    expect(navigate).toHaveBeenCalledWith({ to: '/staff/$staffId', params: { staffId: 'new-1' }, search: {} })
  })

  it('sends the login with the create when Send now is picked, and says so on the button', async () => {
    const user = userEvent.setup()
    renderPage()
    await fillBasics(user)
    await user.click(screen.getByRole('radio', { name: 'Send now' }))
    const rail = screen.getByRole('complementary', { name: 'What the ID card will look like' })
    expect(within(rail).getByText('Sent when they are added')).toBeInTheDocument()
    expect(screen.getByText(/Signs in as Teacher, from the job/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add and send login' }))
    expect(staffService.createStaffWithUser).toHaveBeenCalledWith(expect.objectContaining({ createUserAccount: true, globalRole: 'TenantUser' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/staff/$staffId', params: { staffId: 'new-2' }, search: {} })
  })

  it('adds a placeholder email without a login, and never promises the invite', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.type(screen.getByLabelText(/First name/), 'Sunita')
    await user.type(screen.getByLabelText(/Last name/), 'Rai')
    await user.click(screen.getByRole('radio', { name: 'Teacher' }))
    await user.type(screen.getByLabelText(/^Email/), 'sunita@pending.edforge.invalid')
    await user.click(screen.getByRole('radio', { name: 'Send now' }))
    expect(screen.getByText(/This email is a placeholder, so no invite can be sent/)).toBeInTheDocument()
    expect(screen.queryByText(/The invite goes to/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add and send login' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Add (staff|\S+ as )/ }))
    expect(staffService.createStaffWithUser).not.toHaveBeenCalled()
    expect(staffService.createStaff).toHaveBeenCalledWith(expect.objectContaining({ firstName: 'Sunita' }))
    expect(staffService.createStaff.mock.calls[0][0]).not.toHaveProperty('createUserAccount')
  })

  it('warns when the email already belongs to someone', async () => {
    const user = userEvent.setup()
    staffService.getStaffByEmail.mockResolvedValue({ staffId: 'old', firstName: 'Sunita', lastSurname: 'Rai' })
    renderPage()
    await user.type(screen.getByLabelText(/^Email/), 'sunita.rai@school.example')
    await user.tab()
    expect(await screen.findByText('Sunita Rai already uses this email.')).toBeInTheDocument()
  })

  it('links a login that already signs in with the email: one create with its userId, no second login, no invite', async () => {
    const user = userEvent.setup()
    staffService.findLoginByEmail.mockResolvedValue(LOGIN)
    renderPage()
    await fillBasics(user)
    await user.tab()
    expect(await screen.findByText('Sunita Rai already has a login with this email.')).toBeInTheDocument()
    expect(staffService.findLoginByEmail).toHaveBeenCalledWith('sunita.rai@school.example')
    expect(screen.getByRole('radio', { name: 'Link it now' })).toBeChecked()
    expect(screen.queryByRole('radio', { name: 'Send now' })).not.toBeInTheDocument()
    expect(screen.getByText(/No new login is made and no invite email is sent\. The Teacher role from this job is added/)).toBeInTheDocument()
    expect(within(screen.getByRole('complementary', { name: 'What the ID card will look like' })).getByText('The existing login is linked')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add and link login' }))
    expect(staffService.createStaff).toHaveBeenCalledTimes(1)
    expect(staffService.createStaff).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user-9', email: 'sunita.rai@school.example', role: 'teacher', primarySchoolId: 'school-hill' }))
    expect(staffService.createStaff.mock.calls[0][0]).not.toHaveProperty('createUserAccount')
    expect(staffService.createStaffWithUser).not.toHaveBeenCalled()
    expect(toast.success).toHaveBeenCalledWith('Sunita Rai added and linked to their existing login.')
    expect(navigate).toHaveBeenCalledWith({ to: '/staff/$staffId', params: { staffId: 'new-1' }, search: {} })
  })

  it('shows the offer before anything is made when Add staff is pressed ahead of the lookup', async () => {
    const user = userEvent.setup()
    staffService.findLoginByEmail.mockResolvedValue(LOGIN)
    renderPage()
    await fillBasics(user)
    await user.click(screen.getByRole('button', { name: /^Add (staff|\S+ as )/ }))
    expect(await screen.findByText('Sunita Rai already has a login with this email.')).toBeInTheDocument()
    expect(staffService.createStaff).not.toHaveBeenCalled()
    expect(staffService.createStaffWithUser).not.toHaveBeenCalled()
    expect(staffService.findLoginByEmail).toHaveBeenCalledTimes(1)

    await user.click(await screen.findByRole('button', { name: 'Add and link login' }))
    expect(staffService.createStaff).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user-9' }))
  })

  it('adds the record without the login when Not now is picked, and never offers a login that backs another staff record', async () => {
    const user = userEvent.setup()
    staffService.findLoginByEmail.mockResolvedValue(LOGIN)
    const first = renderPage()
    await fillBasics(user)
    await user.tab()
    await user.click(await screen.findByRole('radio', { name: 'Not now' }))
    expect(screen.getByText(/Link the existing one later with Give login/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Add (staff|\S+ as )/ }))
    expect(staffService.createStaff.mock.calls[0][0]).not.toHaveProperty('userId')
    first.unmount()

    staffService.findLoginByEmail.mockResolvedValue({ ...LOGIN, staffId: '0b6f4f0e-7a8b-4c1d-9e2f-3a4b5c6d7e8f' })
    renderPage()
    await fillBasics(user)
    await user.tab()
    expect(await screen.findByRole('radio', { name: 'Send now' })).toBeInTheDocument()
    expect(screen.queryByText(/already has a login with this email/)).not.toBeInTheDocument()
  })

  it('leaves an empty form at once, and asks before Cancel throws away one that has been typed in (F-26)', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/staff' })
    navigate.mockClear()
    await user.type(screen.getByLabelText(/First name/), 'Sunita')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(await screen.findByText('Discard your changes?')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Keep editing' }))
    expect(navigate).not.toHaveBeenCalled()
    expect(screen.getByLabelText(/First name/)).toHaveValue('Sunita')
  })

  it('after Add another, clears the form and puts the cursor back in First name (F-25)', async () => {
    const user = userEvent.setup()
    renderPage()
    await fillBasics(user)
    await user.click(screen.getByRole('switch', { name: /Add another/ }))
    await user.click(screen.getByRole('button', { name: /^Add (staff|\S+ as )/ }))
    await waitFor(() => expect(screen.getByLabelText(/First name/)).toHaveFocus())
    expect(screen.getByLabelText(/First name/)).toHaveValue('')
    expect(navigate).not.toHaveBeenCalled()
  })

  it('shows a refusal as an alert and brings it into view (F-27)', async () => {
    const user = userEvent.setup()
    const scrolled = vi.fn()
    Element.prototype.scrollIntoView = scrolled
    staffService.createStaff.mockRejectedValue({ response: { status: 500, data: { message: 'The server is down' } } })
    renderPage()
    await fillBasics(user)
    await user.click(screen.getByRole('button', { name: /^Add (staff|\S+ as )/ }))
    const alert = await screen.findByRole('alert')
    expect(alert.closest('#add-error')).not.toBeNull()
    expect(scrolled).toHaveBeenCalled()
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView
  })

  it('says a save with no answer may have gone through, and keeps the form', async () => {
    const user = userEvent.setup()
    staffService.createStaff.mockRejectedValue({ isAxiosError: true, config: { method: 'post' }, message: 'Network Error' })
    renderPage()
    await fillBasics(user)
    await user.click(screen.getByRole('button', { name: /^Add (staff|\S+ as )/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No answer came back, so this may have been saved. Check before trying again.')
  })

  it('never opens the dock line on a lone "·" before a job is picked', async () => {
    const user = userEvent.setup()
    renderPage()
    // The dock's start date waits for a job, so nothing hangs off an empty name.
    expect(screen.queryByText(/^· starts /)).not.toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Teacher' }))
    expect(screen.getByText(/^· starts /)).toBeInTheDocument()
  })

  it('says so and drops the offer when the login was linked elsewhere in the meantime', async () => {
    const user = userEvent.setup()
    staffService.findLoginByEmail.mockResolvedValue(LOGIN)
    staffService.createStaff.mockRejectedValue({ response: { status: 400, data: { code: 'USER_ALREADY_LINKED', message: 'This user already backs another staff record' } } })
    renderPage()
    await fillBasics(user)
    await user.tab()
    await user.click(await screen.findByRole('button', { name: 'Add and link login' }))
    expect(await screen.findByText(/That login was linked to another staff record in the meantime/)).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: 'Link it now' })).not.toBeInTheDocument()
    expect(navigate).not.toHaveBeenCalled()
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
    await user.click(screen.getByRole('button', { name: /^Add (staff|\S+ as )/ }))
    expect(staffService.createStaff).toHaveBeenCalledWith(expect.objectContaining({ emisStaffId: '1234567890123456' }))
  })

  it('offers the school departments in the Job section, when it has any', async () => {
    const first = renderPage()
    expect(screen.queryByText('Department')).not.toBeInTheDocument()
    first.unmount()
    departments.value = [{ id: 'dept-sci', name: 'Science', code: 'SCI' }]
    renderPage()
    expect(within(screen.getByRole('region', { name: 'What they do' })).getByText('Department')).toBeInTheDocument()
  })
})
