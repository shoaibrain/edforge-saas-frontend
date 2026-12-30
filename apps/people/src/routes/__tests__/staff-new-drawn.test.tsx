/**
 * People › Add staff as drawn (peopleAddStaffDrawn): the first step folds,
 * classes are offered from the first day on and move after the record exists.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'

const navigate = vi.hoisted(() => vi.fn())
const apiPatch = vi.hoisted(() => vi.fn())
const staffService = vi.hoisted(() => ({ createStaff: vi.fn(), createStaffWithUser: vi.fn(), getStaffByEmail: vi.fn(), findLoginByEmail: vi.fn() }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('@edforge/abac', async (orig) => ({ ...(await orig<object>()), useAcadFlag: () => true }))
vi.mock('../../lib/api', async (orig) => ({ ...(await orig<object>()), apiGet: vi.fn().mockResolvedValue({ name: 'Hill School' }), apiPatch }))
vi.mock('../../services/staff.service', () => ({ staffService }))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-hill' }))
const roster = vi.hoisted(() => ({
  rows: [{ id: 'ryan', name: 'Ryan Doyle', staff: { staffId: 'ryan', firstName: 'Ryan', lastSurname: 'Doyle', role: 'teacher' }, today: { kind: 'in' } }],
  counts: { onStaff: 1 },
  sections: [
    { sectionId: 'b', gradeLevel: '11', sectionIdentifier: 'B', primaryTeacherId: 'ryan', version: 3 },
    { sectionId: 'a', gradeLevel: '10', sectionIdentifier: 'A', primaryTeacherId: 'ryan' },
  ],
}))
vi.mock('../../hooks/usePeopleData', () => ({ usePeopleRoster: () => roster }))
vi.mock('../../hooks/useSchools', () => ({ useSchools: () => ({ schoolMap: new Map([['school-hill', 'Hill School']]) }) }))
vi.mock('../../hooks/useDepartments', () => ({ useDepartments: () => ({ data: [] }) }))
vi.mock('../../components/staff', () => ({ EmploymentStatusDialog: () => null, resendFailed: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } }))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: null }) }))

import { toast } from 'sonner'
import StaffNewPage from '../staff/new'
import { AsPersona } from '../../__tests__/as-persona'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  staffService.getStaffByEmail.mockRejectedValue(new Error('404'))
  staffService.findLoginByEmail.mockResolvedValue(undefined)
  staffService.createStaffWithUser.mockResolvedValue({ staff: { staffId: 'new-2' } })
  apiPatch.mockResolvedValue({})
})

async function fill(user: ReturnType<typeof userEvent.setup>) {
  render(
    <AsPersona persona="TenantAdmin">
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <StaffNewPage />
      </QueryClientProvider>
    </AsPersona>,
  )
  await user.type(screen.getByLabelText(/First name/), 'Joanna')
  await user.type(screen.getByLabelText(/Last name/), 'Bailey')
  await user.click(screen.getByRole('radio', { name: 'Teacher' }))
  await user.type(screen.getByLabelText(/^Work email/), 'joanna.bailey@school.example')
}

async function pickClass(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Add a class' }))
  await user.selectOptions(screen.getByRole('combobox', { name: /Add a class/ }), '11 B')
}

describe('Add staff as drawn', () => {
  it('folds the first step once the job is picked, and opens it again on Change', async () => {
    const user = userEvent.setup()
    await fill(user)
    expect(screen.queryByLabelText(/First name/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Change who is joining' }))
    expect(screen.getByLabelText(/First name/)).toHaveValue('Joanna')
  })

  it('never folds under someone still typing, and keeps the same-name warning in view', async () => {
    const user = userEvent.setup()
    render(
      <AsPersona persona="TenantAdmin">
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <StaffNewPage />
        </QueryClientProvider>
      </AsPersona>,
    )
    await user.click(screen.getByRole('radio', { name: 'Teacher' }))
    await user.type(screen.getByLabelText(/First name/), 'Ryan')
    await user.type(screen.getByLabelText(/Last name/), 'Doyle')
    expect(screen.getByLabelText(/Last name/)).toHaveValue('Doyle')
    await user.click(screen.getByRole('radio', { name: 'Teacher' }))
    expect(screen.getByRole('button', { name: 'This is someone else' })).toBeInTheDocument()
    expect(screen.getByLabelText(/First name/)).toHaveValue('Ryan')
    // Correcting the name after the job is picked takes the warning away, not the box being typed in.
    await user.type(screen.getByLabelText(/Last name/), '{Backspace}')
    expect(screen.getByLabelText(/Last name/)).toHaveValue('Doyl')
    await user.type(screen.getByLabelText(/Last name/), 'e')
    await user.click(screen.getByRole('button', { name: 'This is someone else' }))
    await user.click(screen.getByRole('radio', { name: 'Teacher' }))
    expect(screen.queryByLabelText(/First name/)).not.toBeInTheDocument()
  })

  it('creates the person, then moves the picked class to them, and sends the invite', async () => {
    const user = userEvent.setup()
    await fill(user)
    await pickClass(user)
    expect(screen.getByText('Ryan Doyle keeps 10 A. 11 B moves to Joanna when you save.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add Joanna as a teacher' }))
    expect(staffService.createStaffWithUser).toHaveBeenCalled()
    expect(apiPatch).toHaveBeenCalledWith('/academics/sections/b?schoolId=school-hill', { primaryTeacherId: 'new-2', expectedVersion: 3 })
  })

  it('names the class that did not move', async () => {
    apiPatch.mockRejectedValue(new Error('409'))
    const user = userEvent.setup()
    await fill(user)
    await pickClass(user)
    await user.click(screen.getByRole('button', { name: 'Add Joanna as a teacher' }))
    expect(toast.warning).toHaveBeenCalledWith("Joanna Bailey was added, but these classes didn't move: 11 B. Set the teacher from the class.")
  })
})
