/**
 * Profile › Access › Roles at this school, mocked at the apiGet/apiPost
 * boundary: every role at the school with its source; a note when one person
 * is both Principal and Accountant; Add role appends through
 * POST /users/:id/roles; a refusal shows in place; before a login the card
 * says what the job will give.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'

vi.mock('../../../lib/api', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() } }))

import { toast } from 'sonner'
import { apiGet, apiPost } from '../../../lib/api'
import { SchoolRolesCard } from '../SchoolRolesCard'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>
const STAFF = { staffId: 'staff-1', userId: 'user-1', firstName: 'Asha', lastSurname: 'Rai', role: 'principal' } as never
const grant = (role: string, source: string) => ({ role, source, grantedBy: 'admin-1', grantedAt: '2026-11-01T00:00:00.000Z' })
const row = (roles: string[], grants: ReturnType<typeof grant>[], schoolId = 'school-hill') => ({ userId: 'user-1', schoolId, role: roles[0], roles, grants, isActive: true, assignedAt: '2026-11-01T00:00:00.000Z', assignedBy: 'admin-1' })

let schoolRoles: ReturnType<typeof row>[]

function renderCard(props: Partial<Parameters<typeof SchoolRolesCard>[0]> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <SchoolRolesCard staff={STAFF} schoolId="school-hill" schoolName="Hillside School" canAdd {...props} />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  schoolRoles = [row(['Principal', 'Teacher'], [grant('Principal', 'staff'), grant('Teacher', 'admin')]), row(['Nurse'], [grant('Nurse', 'admin')], 'school-other')]
  mock(apiGet).mockImplementation(async (url: string) => (url === '/users/user-1/roles' ? { userId: 'user-1', globalRole: 'TenantUser', schoolRoles } : {}))
  mock(apiPost).mockResolvedValue({})
})

describe('Roles at this school', () => {
  it('lists every role held at this school with where it comes from, and none from another school', async () => {
    renderCard()
    const card = screen.getByRole('region', { name: 'Roles at this school' })
    const items = await within(card).findAllByRole('listitem')
    expect(items.map((li) => li.textContent)).toEqual(['PrincipalFrom the job', 'TeacherAdded by an admin'])
    expect(within(card).queryByText('Nurse')).not.toBeInTheDocument()
    expect(within(card).queryByRole('note')).not.toBeInTheDocument()
  })

  it('notes when one person is both Principal and Accountant, without blocking anything', async () => {
    schoolRoles = [row(['Principal', 'Teacher', 'Accountant'], [grant('Principal', 'staff'), grant('Teacher', 'admin'), grant('Accountant', 'admin')])]
    renderCard()
    const note = await screen.findByRole('note')
    expect(note).toHaveTextContent('Asha is both Principal and Accountant here.')
    expect(note).toHaveTextContent('nothing is blocked')
    expect(screen.getByRole('button', { name: 'Add role' })).toBeEnabled()
  })

  it('adds a role to the ones already held and shows it', async () => {
    const user = userEvent.setup()
    mock(apiPost).mockImplementation(async () => {
      schoolRoles = [row(['Principal', 'Teacher', 'Accountant'], [grant('Principal', 'staff'), grant('Teacher', 'admin'), grant('Accountant', 'admin')])]
      return {}
    })
    renderCard()
    await user.click(await screen.findByRole('button', { name: 'Add role' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add a role for Asha Rai' })
    const options = within(dialog).getAllByRole('radio').map((r) => r.textContent)
    expect(options).toEqual(['Vice principal', 'Accountant', 'Staff', 'Counselor', 'Nurse'])
    expect(within(dialog).getByRole('button', { name: 'Add role' })).toBeDisabled()
    await user.click(within(dialog).getByRole('radio', { name: 'Accountant' }))
    await user.click(within(dialog).getByRole('button', { name: 'Add role' }))

    await waitFor(() => expect(apiPost).toHaveBeenCalledWith('/users/user-1/roles', { schoolId: 'school-hill', role: 'Accountant' }))
    expect(toast.success).toHaveBeenCalledWith('Accountant added for Asha Rai')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await screen.findByRole('note')).toHaveTextContent('Asha is both Principal and Accountant here.')
  })

  it('shows a refusal in place and keeps the dialog open', async () => {
    const user = userEvent.setup()
    mock(apiPost).mockRejectedValue({ response: { status: 409, data: { message: "User already has role 'Teacher' at this school" } } })
    renderCard()
    await user.click(await screen.findByRole('button', { name: 'Add role' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add a role for Asha Rai' })
    await user.click(within(dialog).getByRole('radio', { name: 'Nurse' }))
    await user.click(within(dialog).getByRole('button', { name: 'Add role' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Asha already has the Nurse role here.')
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('offers Add role only to someone who may add one', async () => {
    renderCard({ canAdd: false })
    await screen.findAllByRole('listitem')
    expect(screen.queryByRole('button', { name: 'Add role' })).not.toBeInTheDocument()
  })

  it('says what the job will give before there is a login, and reads nothing', () => {
    renderCard({ staff: { ...(STAFF as object), userId: undefined } as never })
    expect(screen.getByText('Roles start with a login. Asha will sign in as Principal, from the job; other roles can be added after.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add role' })).not.toBeInTheDocument()
    expect(apiGet).not.toHaveBeenCalled()
  })
})
