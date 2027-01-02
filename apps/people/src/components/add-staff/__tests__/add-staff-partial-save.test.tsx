/**
 * Add staff (drawn): a person is made once. When the record is saved and the
 * login or a class is not, the page says which part was saved and Try again
 * sends only the rest; a send that was never answered is looked up before
 * anything is sent again.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'

const navigate = vi.hoisted(() => vi.fn())
const staffService = vi.hoisted(() => ({ createStaff: vi.fn(), createStaffWithUser: vi.fn(), getStaffByEmail: vi.fn(), findLoginByEmail: vi.fn(), giveLogin: vi.fn() }))
const api = vi.hoisted(() => ({ apiGet: vi.fn(), apiPatch: vi.fn() }))
const roster = vi.hoisted(() => ({
  rows: [],
  sections: [{ sectionId: 'sec-11b', courseName: 'Science', gradeLevel: '11', sectionIdentifier: 'B', sectionNumber: 'B', version: 1 }],
  refetchSections: vi.fn(),
}))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('../../../services/staff.service', () => ({ staffService }))
vi.mock('../../../lib/api', () => api)
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-hill' }))
vi.mock('../../../hooks/usePeopleData', () => ({ usePeopleRoster: () => roster }))
vi.mock('../../../hooks/useSchools', () => ({ useSchools: () => ({ schoolMap: new Map([['school-hill', 'Hill School']]) }) }))
vi.mock('../../../hooks/useDepartments', () => ({ useDepartments: () => ({ data: [] }) }))
vi.mock('../../staff', () => ({ EmploymentStatusDialog: () => null }))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: null }) }))

import { AddStaffPage } from '../AddStaffPage'
import { JOB_CHIPS } from '../drawn-job'
import { AsPersona } from '../../../__tests__/as-persona'

const refusal = (status: number, message: string, code?: string) => ({ response: { status, data: { message, code } } })
const noAnswer = () => ({ isAxiosError: true, message: 'Network Error', config: { method: 'post' } })
const notFound = () => refusal(404, 'No staff member found')

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <AsPersona persona="TenantAdmin">
      <QueryClientProvider client={client}>
        <AddStaffPage />
      </QueryClientProvider>
    </AsPersona>,
  )
}

const commit = () => document.querySelector<HTMLButtonElement>('[data-task-commit]')!
const sentWithLogin = () => staffService.createStaffWithUser.mock.calls[0]![0] as { staffUniqueId: string }

async function fill(user: ReturnType<typeof userEvent.setup>, { takesClass = false } = {}) {
  await user.type(screen.getByLabelText(/Full name/), 'Joanna Bailey')
  await user.click(screen.getByRole('radio', { name: 'Teacher' }))
  if (takesClass) {
    await user.click(screen.getByRole('button', { name: 'Add a class' }))
    await user.selectOptions(document.querySelector<HTMLSelectElement>('#add-class')!, 'sec-11b')
  }
  await user.type(screen.getByLabelText(/Work email/), 'joanna.bailey@alderridge.example')
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.resetAllMocks()
  api.apiGet.mockResolvedValue({ name: 'Hill School' })
  api.apiPatch.mockResolvedValue({})
  roster.refetchSections.mockResolvedValue([{ ...roster.sections[0], version: 2 }])
  staffService.getStaffByEmail.mockRejectedValue(notFound())
  staffService.findLoginByEmail.mockResolvedValue(undefined)
  staffService.createStaffWithUser.mockResolvedValue({ staff: { staffId: 'new-1' }, user: { userId: 'u' } })
})

describe('Add staff: saved in part', () => {
  it('says the login was not made, and Try again gives only the login', async () => {
    const user = userEvent.setup()
    renderPage()
    await fill(user)
    // The record is written, then the send fails before the login is.
    staffService.createStaffWithUser.mockImplementation(async () => {
      staffService.getStaffByEmail.mockResolvedValue({ staffId: 'new-1', staffUniqueId: sentWithLogin().staffUniqueId })
      throw refusal(500, 'Login service failed')
    })
    staffService.giveLogin.mockRejectedValueOnce(refusal(500, 'still down')).mockResolvedValue(undefined)
    await user.click(commit())

    expect(await screen.findByText('Joanna Bailey is saved. Their login wasn’t made.')).toBeInTheDocument()
    await user.click(commit())
    await waitFor(() => expect(staffService.giveLogin).toHaveBeenCalledTimes(1))
    expect(screen.getByText('Joanna Bailey is saved. Their login wasn’t made.')).toBeInTheDocument()
    await user.click(commit())
    await waitFor(() => expect(screen.queryByText(/login wasn’t made/)).not.toBeInTheDocument())

    expect(staffService.giveLogin).toHaveBeenCalledTimes(2)
    expect(staffService.giveLogin).toHaveBeenCalledWith('new-1')
    expect(staffService.createStaffWithUser).toHaveBeenCalledTimes(1)
    expect(staffService.createStaff).not.toHaveBeenCalled()
  })

  it('names the class that did not move, and Try again moves only that, on the class as it is now', async () => {
    const user = userEvent.setup()
    api.apiPatch.mockRejectedValueOnce(refusal(409, 'Version conflict'))
    renderPage()
    await fill(user, { takesClass: true })
    await user.click(commit())

    expect(await screen.findByText('Joanna Bailey is saved. These classes didn’t move: 11 B.')).toBeInTheDocument()
    await user.click(commit())
    await waitFor(() => expect(screen.queryByText(/didn’t move/)).not.toBeInTheDocument())

    expect(api.apiPatch).toHaveBeenCalledTimes(2)
    expect(api.apiPatch.mock.calls[1]![1]).toEqual({ primaryTeacherId: 'new-1', expectedVersion: 2 })
    expect(staffService.createStaffWithUser).toHaveBeenCalledTimes(1)
    expect(staffService.giveLogin).not.toHaveBeenCalled()
  })
})

describe('Add staff: never made twice', () => {
  it('looks up a send that was never answered, and sends nothing when the record is there', async () => {
    const user = userEvent.setup()
    staffService.createStaffWithUser.mockRejectedValue(noAnswer())
    renderPage()
    await fill(user)
    await user.click(commit())
    await waitFor(() => expect(commit()).toHaveTextContent('Try again'))

    staffService.getStaffByEmail.mockResolvedValue({ staffId: 'new-1', staffUniqueId: sentWithLogin().staffUniqueId, userId: 'u' })
    await user.click(commit())
    await waitFor(() => expect(commit()).not.toHaveTextContent('Try again'))

    expect(staffService.createStaffWithUser).toHaveBeenCalledTimes(1)
  })

  it('sends nothing while it cannot tell whether the last send made them', async () => {
    const user = userEvent.setup()
    staffService.createStaffWithUser.mockRejectedValue(noAnswer())
    renderPage()
    await fill(user)
    await user.click(commit())
    await waitFor(() => expect(commit()).toHaveTextContent('Try again'))

    staffService.getStaffByEmail.mockRejectedValue(noAnswer())
    await user.click(commit())
    await waitFor(() => expect(commit()).toHaveTextContent('Try again'))

    expect(staffService.createStaffWithUser).toHaveBeenCalledTimes(1)
  })

  it('tries another staff number when the one it made up is taken', async () => {
    const user = userEvent.setup()
    staffService.createStaffWithUser.mockRejectedValueOnce(refusal(409, 'A staff member with this unique ID already exists'))
    const random = vi.spyOn(Math, 'random').mockReturnValueOnce(0.1)
    renderPage()
    await fill(user)
    random.mockReturnValue(0.5)
    await user.click(commit())
    await waitFor(() => expect(staffService.createStaffWithUser).toHaveBeenCalledTimes(2))
    const numbers = staffService.createStaffWithUser.mock.calls.map((c) => (c[0] as { staffUniqueId: string }).staffUniqueId)
    expect(numbers[0]).not.toBe(numbers[1])
    random.mockRestore()
  })

  it('takes one send at a time', async () => {
    const user = userEvent.setup()
    staffService.createStaffWithUser.mockReturnValue(new Promise(() => {}))
    renderPage()
    await fill(user)
    await user.click(commit())
    await user.click(commit())
    await waitFor(() => expect(staffService.createStaffWithUser).toHaveBeenCalledTimes(1))
  })
})

describe('Add staff: what the server asks for', () => {
  it('has a job for every job the server takes', () => {
    const server = ['teacher', 'principal', 'vice_principal', 'counselor', 'librarian', 'nurse', 'admin_staff', 'support_staff', 'it_staff', 'transport_crew', 'substitute', 'contractor']
    expect(new Set(JOB_CHIPS.map((c) => c.role))).toEqual(new Set(server))
  })

  it('adds a nurse as a nurse', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.type(screen.getByLabelText(/Full name/), 'Joanna Bailey')
    await user.click(screen.getByRole('radio', { name: 'Nurse' }))
    await user.type(screen.getByLabelText(/Work email/), 'joanna.bailey@alderridge.example')
    expect(screen.getByText('They sign in as a nurse with joanna.bailey@alderridge.example. An invite goes to their email when you add them.')).toBeInTheDocument()
    await user.click(commit())

    await waitFor(() => expect(staffService.createStaffWithUser).toHaveBeenCalledTimes(1))
    expect(sentWithLogin()).toMatchObject({ role: 'nurse', firstName: 'Joanna', lastSurname: 'Bailey' })
  })

  it('says at the name that one word is not enough, and sends nothing', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.type(screen.getByLabelText(/Full name/), 'Joanna')
    expect(screen.queryByText('Add a last name too. Both are needed.')).not.toBeInTheDocument()
    await user.tab()
    expect(screen.getByText('Add a last name too. Both are needed.')).toBeInTheDocument()
    await user.click(commit())

    expect(staffService.createStaffWithUser).not.toHaveBeenCalled()
    expect(staffService.createStaff).not.toHaveBeenCalled()
  })

  it('says no invite follows when the login is left for later', async () => {
    const user = userEvent.setup()
    renderPage()
    await fill(user)
    await user.click(screen.getByRole('radio', { name: 'Later' }))
    expect(screen.queryByText(/An invite goes to their email/)).not.toBeInTheDocument()
    expect(screen.getByText(/without a login/)).toBeInTheDocument()
  })
})
