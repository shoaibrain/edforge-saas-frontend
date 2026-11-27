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
vi.mock('@edforge/abac', () => ({ useIsTenantAdmin: () => true }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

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
    expect(await screen.findByText('Fix 5 things above')).toBeInTheDocument()
    expect(screen.getByText('Pick a job')).toBeInTheDocument()
    expect(staffService.createStaff).not.toHaveBeenCalled()
  })

  it('creates the staff member at the active school and opens the profile', async () => {
    const user = userEvent.setup()
    renderPage()
    await fillBasics(user)
    expect((screen.getByLabelText(/Staff ID/) as HTMLInputElement).value).toMatch(/^SR\d{4}$/)
    expect(screen.getByText(/Classrooms come later, from their profile/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add staff' }))
    expect(staffService.createStaff).toHaveBeenCalledWith(expect.objectContaining({ firstName: 'Sunita', role: 'teacher', primarySchoolId: 'school-hill' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/staff/$staffId', params: { staffId: 'new-1' } })
  })

  it('sends the login with the create when Send now is picked, and says so on the button', async () => {
    const user = userEvent.setup()
    renderPage()
    await fillBasics(user)
    await user.click(screen.getByRole('radio', { name: 'Send now' }))
    const rail = screen.getByRole('complementary', { name: 'What gets made' })
    expect(within(rail).getByText('Login sent today')).toBeInTheDocument()
    expect(screen.getByText(/Signs in as Teacher, from the job/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add and send login' }))
    expect(staffService.createStaffWithUser).toHaveBeenCalledWith(expect.objectContaining({ createUserAccount: true, globalRole: 'TenantUser' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/staff/$staffId', params: { staffId: 'new-2' } })
  })

  it('warns when the email already belongs to someone', async () => {
    const user = userEvent.setup()
    staffService.getStaffByEmail.mockResolvedValue({ staffId: 'old', firstName: 'Sunita', lastSurname: 'Rai' })
    renderPage()
    await user.type(screen.getByLabelText(/^Email/), 'sunita.rai@school.np')
    await user.tab()
    expect(await screen.findByText('Sunita Rai already uses this email.')).toBeInTheDocument()
  })
})
