/**
 * People › Add staff: who may add; nothing is sent until the name, job and
 * email are there; the create goes to the active school with the login by
 * default; an email that already signs in to the workspace is linked instead,
 * with no second login and no invite; Cancel asks before it throws work away.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'

const navigate = vi.hoisted(() => vi.fn())
const staffService = vi.hoisted(() => ({ createStaff: vi.fn(), createStaffWithUser: vi.fn(), getStaffByEmail: vi.fn(), findLoginByEmail: vi.fn(), giveLogin: vi.fn() }))
const api = vi.hoisted(() => ({ apiGet: vi.fn(), apiPatch: vi.fn() }))
const roster = vi.hoisted(() => ({
  rows: [
    { id: 'old-sabina', name: 'Sabina Thapa', staff: { staffId: 'old-sabina', firstName: 'Sabina', lastSurname: 'Thapa', role: 'teacher', staffUniqueId: 'ST3092', gender: 'female' }, today: { kind: 'left', status: 'resigned', on: '2026-03-20' } },
    { id: '11e3bdca-7051-4c1e-9d2a-7f0b5c3e2a10', name: 'Bibhuti Mukhiya', staff: { staffId: '11e3bdca-7051-4c1e-9d2a-7f0b5c3e2a10', firstName: 'Bibhuti', lastSurname: 'Mukhiya', role: 'principal', staffUniqueId: '11e3bdca-7051-4c1e-9d2a-7f0b5c3e2a10' }, today: { kind: 'left', status: 'resigned' } },
  ],
  sections: [],
  refetchSections: vi.fn(),
}))
const departments = vi.hoisted(() => ({ value: [] as Array<{ id: string; name: string; code: string }> }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('../../services/staff.service', () => ({ staffService }))
vi.mock('../../lib/api', () => api)
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-hill' }))
vi.mock('../../hooks/usePeopleData', () => ({ usePeopleRoster: () => roster }))
vi.mock('../../hooks/useSchools', () => ({ useSchools: () => ({ schoolMap: new Map([['school-hill', 'Hill School']]) }) }))
vi.mock('../../hooks/useDepartments', () => ({ useDepartments: () => ({ data: departments.value }) }))
vi.mock('../../components/staff', () => ({ EmploymentStatusDialog: ({ staff }: { staff: { firstName: string } }) => <div role="dialog" aria-label={`Rehire ${staff.firstName}`} /> }))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: null }) }))

import StaffNewPage from '../staff/new'
import { AsPersona, type Persona } from '../../__tests__/as-persona'

let persona: Persona = 'TenantAdmin'

const EMAIL = 'sunita.rai@school.example'
const LOGIN = { userId: 'user-9', email: EMAIL, firstName: 'Sunita', lastName: 'Rai', globalRole: 'TenantAdmin', status: 'active', accountStatus: 'active' }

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

const commit = () => document.querySelector<HTMLButtonElement>('[data-task-commit]')!
const cancel = () => screen.getAllByRole('button', { name: 'Cancel' })[0]!

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/Full name/), 'Sunita Rai')
  await user.click(screen.getByRole('radio', { name: 'Teacher' }))
  await user.type(screen.getByLabelText(/Work email/), EMAIL)
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.resetAllMocks()
  persona = 'TenantAdmin'
  departments.value = []
  api.apiGet.mockResolvedValue({ name: 'Hill School' })
  staffService.getStaffByEmail.mockRejectedValue({ response: { status: 404, data: {} } })
  staffService.findLoginByEmail.mockResolvedValue(undefined)
  staffService.createStaff.mockResolvedValue({ staffId: 'new-1' })
  staffService.createStaffWithUser.mockResolvedValue({ staff: { staffId: 'new-2' }, user: { userId: 'u' } })
})

describe('who may add staff: the ABAC matrix, create:staff (16 Dec)', () => {
  it('opens the form for the Principal', () => {
    persona = 'Principal'
    renderPage()
    expect(screen.getByLabelText(/Full name/)).toBeInTheDocument()
    expect(screen.queryByText(/can add staff/)).not.toBeInTheDocument()
  })

  it('offers the Principal no sign-in, and their save makes none', async () => {
    persona = 'Principal'
    const user = userEvent.setup()
    renderPage()
    expect(screen.queryByRole('heading', { name: /Sign-in/ })).not.toBeInTheDocument()
    await fill(user)
    await user.click(commit())
    expect(staffService.createStaff).toHaveBeenCalledWith(expect.not.objectContaining({ userId: expect.anything() }))
    expect(staffService.createStaffWithUser).not.toHaveBeenCalled()
    expect(staffService.findLoginByEmail).not.toHaveBeenCalled()
  })

  it.each(['VicePrincipal', 'Teacher', 'Accountant'] as const)('refuses a %s, naming who can', (who) => {
    persona = who
    renderPage()
    expect(screen.getByText('Only the principal or an organization admin can add staff.')).toBeInTheDocument()
    expect(screen.queryByLabelText(/Full name/)).not.toBeInTheDocument()
  })
})

describe('Add staff', () => {
  it('sends nothing until the name, job and email are there', async () => {
    const user = userEvent.setup()
    renderPage()
    expect(commit()).toBeDisabled()
    await user.type(screen.getByLabelText(/Full name/), 'Sunita Rai')
    expect(commit()).toBeDisabled()
    await user.click(screen.getByRole('radio', { name: 'Teacher' }))
    await user.click(commit())
    expect(screen.getByLabelText(/Work email/)).toHaveAttribute('aria-invalid', 'true')
    expect(staffService.createStaff).not.toHaveBeenCalled()
    expect(staffService.createStaffWithUser).not.toHaveBeenCalled()
  })

  it('creates the staff member at the active school with their login, and the next press opens the profile', async () => {
    const user = userEvent.setup()
    renderPage()
    await fill(user)
    await user.type(screen.getByLabelText(/Subject/), 'English')
    expect(screen.getByRole('radio', { name: 'Yes' })).toBeChecked()
    await user.click(commit())
    expect(staffService.createStaffWithUser).toHaveBeenCalledWith(
      expect.objectContaining({ firstName: 'Sunita', lastSurname: 'Rai', role: 'teacher', title: 'English', primarySchoolId: 'school-hill', createUserAccount: true, globalRole: 'TenantUser', staffUniqueId: expect.stringMatching(/^SR\d{4}$/) }),
    )
    await user.click(commit())
    expect(navigate).toHaveBeenCalledWith({ to: '/staff/$staffId', params: { staffId: 'new-2' } })
    expect(staffService.createStaffWithUser).toHaveBeenCalledTimes(1)
  })

  it('adds a placeholder email without a login, and never promises the invite', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.type(screen.getByLabelText(/Full name/), 'Sunita Rai')
    await user.click(screen.getByRole('radio', { name: 'Teacher' }))
    await user.type(screen.getByLabelText(/Work email/), 'sunita@pending.edforge.invalid')
    expect(screen.getByText(/This email is a placeholder, so no invite can be sent/)).toBeInTheDocument()
    await user.click(commit())
    expect(staffService.createStaffWithUser).not.toHaveBeenCalled()
    expect(staffService.createStaff.mock.calls[0]![0]).not.toHaveProperty('createUserAccount')
  })

  it('warns when the email already belongs to someone', async () => {
    const user = userEvent.setup()
    staffService.getStaffByEmail.mockResolvedValue({ staffId: 'old', firstName: 'Sunita', lastSurname: 'Rai' })
    renderPage()
    await fill(user)
    await user.tab()
    expect(await screen.findByText('Sunita Rai already uses this email.')).toBeInTheDocument()
  })

  it('links a login that already signs in with the email: one create with its userId, no second login, no invite', async () => {
    const user = userEvent.setup()
    staffService.findLoginByEmail.mockResolvedValue(LOGIN)
    renderPage()
    await fill(user)
    await user.tab()
    expect(await screen.findByText('Sunita Rai already has a login with this email.')).toBeInTheDocument()
    expect(staffService.findLoginByEmail).toHaveBeenCalledWith(EMAIL)
    expect(screen.getByRole('radio', { name: 'Link it now' })).toBeChecked()
    expect(screen.queryByRole('radio', { name: 'Yes' })).not.toBeInTheDocument()
    expect(screen.getByText(/No new login is made and no invite email is sent\. The Teacher role from this job is added/)).toBeInTheDocument()

    await user.click(commit())
    expect(staffService.createStaff).toHaveBeenCalledTimes(1)
    expect(staffService.createStaff).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user-9', email: EMAIL, role: 'teacher', primarySchoolId: 'school-hill' }))
    expect(staffService.createStaff.mock.calls[0]![0]).not.toHaveProperty('createUserAccount')
    expect(staffService.createStaffWithUser).not.toHaveBeenCalled()
  })

  it('shows the offer before anything is made when the button is pressed ahead of the lookup', async () => {
    const user = userEvent.setup()
    staffService.findLoginByEmail.mockResolvedValue(LOGIN)
    renderPage()
    await fill(user)
    await user.click(commit())
    expect(await screen.findByText('Sunita Rai already has a login with this email.')).toBeInTheDocument()
    expect(staffService.createStaff).not.toHaveBeenCalled()
    expect(staffService.createStaffWithUser).not.toHaveBeenCalled()
    expect(staffService.findLoginByEmail).toHaveBeenCalledTimes(1)

    await user.click(commit())
    expect(staffService.createStaff).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user-9' }))
  })

  it('adds the record without the login when Not now is picked', async () => {
    const user = userEvent.setup()
    staffService.findLoginByEmail.mockResolvedValue(LOGIN)
    renderPage()
    await fill(user)
    await user.tab()
    await user.click(await screen.findByRole('radio', { name: 'Not now' }))
    expect(screen.getByText(/Link the existing one later with Give login/)).toBeInTheDocument()
    await user.click(commit())
    expect(staffService.createStaff.mock.calls[0]![0]).not.toHaveProperty('userId')
  })

  it('never offers a login that backs another staff record', async () => {
    const user = userEvent.setup()
    staffService.findLoginByEmail.mockResolvedValue({ ...LOGIN, staffId: '0b6f4f0e-7a8b-4c1d-9e2f-3a4b5c6d7e8f' })
    renderPage()
    await fill(user)
    await user.tab()
    expect(await screen.findByRole('radio', { name: 'Yes' })).toBeChecked()
    expect(screen.queryByText(/already has a login with this email/)).not.toBeInTheDocument()
  })

  it('says so and drops the offer when the login was linked elsewhere in the meantime', async () => {
    const user = userEvent.setup()
    staffService.findLoginByEmail.mockResolvedValue(LOGIN)
    staffService.createStaff.mockRejectedValue({ response: { status: 400, data: { code: 'USER_ALREADY_LINKED', message: 'This user already backs another staff record' } } })
    renderPage()
    await fill(user)
    await user.tab()
    await screen.findByRole('radio', { name: 'Link it now' })
    await user.click(commit())
    expect(await screen.findByText(/That login was linked to another staff record in the meantime/)).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: 'Link it now' })).not.toBeInTheDocument()
    expect(navigate).not.toHaveBeenCalled()
  })

  it('leaves an empty form at once, and asks before Cancel throws away one that has been typed in (F-26)', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(cancel())
    expect(navigate).toHaveBeenCalledWith({ to: '/staff' })
    navigate.mockClear()
    await user.type(screen.getByLabelText(/Full name/), 'Sunita')
    await user.click(cancel())
    expect(await screen.findByText('Discard your changes?')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Keep editing' }))
    expect(navigate).not.toHaveBeenCalled()
    expect(screen.getByLabelText(/Full name/)).toHaveValue('Sunita')
  })

  it('shows what the server refused, and keeps the form', async () => {
    const user = userEvent.setup()
    staffService.createStaffWithUser.mockRejectedValue({ isAxiosError: true, config: { method: 'post' }, response: { status: 500, data: { message: 'The server is down' } } })
    renderPage()
    await fill(user)
    await user.click(commit())
    expect(await screen.findByText('Something went wrong on our end. Please try again.')).toBeInTheDocument()
    expect(screen.getByLabelText(/Work email/)).toHaveValue(EMAIL)
    expect(navigate).not.toHaveBeenCalled()
  })

  it('says a save with no answer may have gone through', async () => {
    const user = userEvent.setup()
    staffService.createStaffWithUser.mockRejectedValue({ isAxiosError: true, config: { method: 'post' }, message: 'Network Error' })
    renderPage()
    await fill(user)
    await user.click(commit())
    expect(await screen.findByText('No answer came back, so this may have been saved. Check before trying again.')).toBeInTheDocument()
  })

  it('finds someone of the same name who left and offers to rehire them', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.type(screen.getByLabelText(/Full name/), 'sabina thapa')
    expect(await screen.findByText('Sabina Thapa might already be here.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Rehire instead' }))
    expect(screen.getByRole('dialog', { name: 'Rehire Sabina' })).toBeInTheDocument()
  })

  it('shows the staff ID, never the record UUID, and no date when none is known', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.type(screen.getByLabelText(/Full name/), 'sabina thapa')
    expect(await screen.findByRole('note')).toHaveTextContent('(Teacher · ST3092)')
    await user.clear(screen.getByLabelText(/Full name/))
    await user.type(screen.getByLabelText(/Full name/), 'bibhuti mukhiya')
    const note = await screen.findByRole('note')
    expect(note).toHaveTextContent('A Bibhuti Mukhiya left (Principal).')
    expect(note).not.toHaveTextContent('11e3bdca')
    expect(note).not.toHaveTextContent(' on ')
  })

  it('offers the school departments once a job is picked, when the school has any', async () => {
    const user = userEvent.setup()
    const first = renderPage()
    await user.click(screen.getByRole('radio', { name: 'Teacher' }))
    expect(document.querySelector('#add-department')).not.toBeInTheDocument()
    first.unmount()
    departments.value = [{ id: 'dept-sci', name: 'Science', code: 'SCI' }]
    renderPage()
    await user.click(screen.getByRole('radio', { name: 'Teacher' }))
    expect(document.querySelector('#add-department')).toBeInTheDocument()
  })
})
