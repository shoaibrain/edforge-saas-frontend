/**
 * A person's role at one school, from the Users & Access drawer, mocked at the
 * apiGet/apiPatch boundary with the real error envelope.
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { UserIdentity } from '@edforge/types'
import { ABACContext } from '@edforge/abac'
import { initI18n, i18n } from '@edforge/i18n'

vi.mock('@/lib/api', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
}))

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }))

vi.mock('@/stores/auth.store', () => ({
  useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: { id: 'u-admin' } }),
}))

vi.mock('@/lib/shell-context', () => ({
  useSettings: () => ({ calendarSystem: 'gregorian' }),
  useTenant: () => ({ archetype: 'GENERIC', country: 'USA' }),
}))

import { toast } from 'sonner'
import { apiGet, apiPatch } from '@/lib/api'
import { SchoolRoleDetailDialog } from '../SchoolRoleDetailDialog'

const SCHOOL = 'school-hill'
const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>
const quiet = { meta: { gracefulDegradation: true } }
const t = (key: string, values?: Record<string, unknown>) => String(i18n.t(`settings:${key}`, values))

const ADMIN: UserIdentity = { id: 'u-admin', email: 'admin@school.example', name: 'Admin', globalRole: 'TenantAdmin', tenantId: 't1', assignments: {} }
const PRINCIPAL: UserIdentity = { id: 'u-principal', email: 'p@school.example', name: 'Principal', globalRole: 'StandardUser', tenantId: 't1', assignments: { [SCHOOL]: 'Principal' } }
const PERSON = { userId: 'user-a', firstName: 'Avery', lastName: 'Example', email: 'avery@school.example' }

const ROLE = {
  userId: 'user-a', schoolId: SCHOOL, role: 'Teacher', roles: ['Teacher', 'Counselor'], isActive: true,
  assignedAt: '2026-11-16T06:00:00.000Z', assignedBy: 'u-admin',
  grants: [
    { role: 'Teacher', source: 'staff', grantedBy: 'u-admin', grantedAt: '2026-11-16T06:00:00.000Z' },
    { role: 'Counselor', source: 'admin', grantedBy: 'u-admin', grantedAt: '2026-11-17T06:00:00.000Z' },
  ],
}

const CATALOG = {
  permissions: [
    { resource: 'students', actions: ['view', 'edit', 'export'], description: 'Students', category: 'student-management' },
    { resource: 'iemis', actions: ['import'], description: 'Reporting', category: 'administration' },
  ],
}

function envelope(status: number, data: Record<string, unknown>) {
  return Object.assign(new Error('refused'), { response: { status, data: { statusCode: status, ...data } } })
}

function serve(roleRead: () => Promise<unknown> = () => Promise.resolve(ROLE)) {
  mock(apiGet).mockImplementation((url: string) => {
    if (url === `/users/user-a/roles/${SCHOOL}`) return roleRead()
    if (url === `/schools/${SCHOOL}/departments`) return Promise.resolve({ items: [{ departmentId: 'dept-sci', name: 'Science', code: 'SCI' }], hasMore: false })
    if (url === '/users/u-admin/roles/permissions/catalog') return Promise.resolve(CATALOG)
    return Promise.reject(new Error(`unexpected GET ${url}`))
  })
}

function open(user: UserIdentity = ADMIN) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const onClose = vi.fn()
  render(
    <QueryClientProvider client={queryClient}>
      <ABACContext.Provider value={{ user, activeSchoolId: SCHOOL }}>
        <SchoolRoleDetailDialog person={PERSON} schoolId={SCHOOL} schoolName={() => 'Hillside School'} t={t} language="en" onClose={onClose} />
      </ABACContext.Provider>
    </QueryClientProvider>,
  )
  return onClose
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
})

describe('SchoolRoleDetailDialog', () => {
  it('asks before writing over an end date someone else saved, and writes nothing', async () => {
    let reads = 0
    serve(() => Promise.resolve(reads++ === 0 ? ROLE : { ...ROLE, expiresAt: '2027-03-01T23:59:59.000Z' }))
    open()

    const dialog = await screen.findByRole('dialog')
    await within(dialog).findByText(/From the staff record/)
    const resource = within(dialog).getByRole('combobox', { name: /^Resource/ })
    await within(resource).findByRole('option', { name: 'Students' })
    fireEvent.change(within(dialog).getByRole('combobox', { name: new RegExp('^' + t('usersAccess.drawer.roleDetail.department')) }), { target: { value: '' } })
    fireEvent.change(document.querySelector('input[type="date"]') as HTMLInputElement, { target: { value: '2027-06-30' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))

    expect(await screen.findByRole('button', { name: 'Save mine' })).toBeInTheDocument()
    expect(apiPatch).not.toHaveBeenCalled()
  })

  it('shows each role at the school and where it comes from', async () => {
    serve()
    open()

    const dialog = await screen.findByRole('dialog', { name: 'Role at Hillside School' })
    expect(await within(dialog).findByText(/From the staff record/)).toBeInTheDocument()
    expect(within(dialog).getByText(/Added by an admin/)).toBeInTheDocument()
    expect(within(dialog).getByText('Counselor')).toBeInTheDocument()
  })

  it('lists a role granted from two sources once, with both sources', async () => {
    serve(() => Promise.resolve({
      ...ROLE,
      roles: ['Teacher'],
      grants: [
        { role: 'Teacher', source: 'admin', grantedBy: 'u-admin', grantedAt: '2026-11-10T06:00:00.000Z' },
        { role: 'Teacher', source: 'staff', grantedBy: 'u-admin', grantedAt: '2026-11-16T06:00:00.000Z' },
      ],
    }))
    open()

    const dialog = await screen.findByRole('dialog', { name: 'Role at Hillside School' })
    await within(dialog).findByText(/From the staff record/)
    expect(within(dialog).getAllByText('Teacher')).toHaveLength(1)
    const row = within(dialog).getByText('Teacher').closest('li') as HTMLElement
    expect(within(row).getByText(/Added by an admin/)).toBeInTheDocument()
    expect(within(row).getByText(/From the staff record/)).toBeInTheDocument()
  })

  it('saves the department and the day access ends, and nothing else', async () => {
    serve()
    mock(apiPatch).mockResolvedValue(ROLE)
    const onClose = open()

    const dialog = await screen.findByRole('dialog')
    await within(dialog).findByText(/From the staff record/)
    fireEvent.change(dialog.querySelector('input[type="date"]') as HTMLInputElement, { target: { value: '2027-04-13' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith(`/users/user-a/roles/${SCHOOL}`, { expiresAt: '2027-04-13T23:59:59.000Z' }, quiet))
    expect(toast.success).toHaveBeenCalledWith('Role details saved.')
    expect(onClose).toHaveBeenCalled()
  })

  it('lets an organization admin add a permission exception, without archetype-only resources', async () => {
    serve()
    mock(apiPatch).mockResolvedValue(ROLE)
    open()

    const dialog = await screen.findByRole('dialog')
    await within(dialog).findByText(/From the staff record/)
    const resource = within(dialog).getByRole('combobox', { name: /^Resource/ })
    await within(resource).findByRole('option', { name: 'Students' })
    expect(within(resource).queryByRole('option', { name: 'IEMIS' })).not.toBeInTheDocument()
    fireEvent.change(resource, { target: { value: 'students' } })
    fireEvent.change(within(dialog).getByRole('combobox', { name: /^Action/ }), { target: { value: 'export' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }))
    expect(within(dialog).getByText('Allowed: Export Students')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith(
      `/users/user-a/roles/${SCHOOL}`,
      { permissionOverrides: [{ resource: 'students', action: 'export', effect: 'allow' }] },
      quiet,
    ))
  })

  it('shows exceptions read-only to anyone but an organization admin', async () => {
    serve(() => Promise.resolve({ ...ROLE, permissionOverrides: [{ resource: 'students', action: 'export', effect: 'deny' }] }))
    open(PRINCIPAL)

    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText('Not allowed: Export Students')).toBeInTheDocument()
    expect(within(dialog).getByText('Only an organization admin can change exceptions.')).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: /Remove/ })).not.toBeInTheDocument()
  })

  it('explains a plain refusal in place', async () => {
    serve()
    mock(apiPatch).mockRejectedValue(envelope(403, { errorCode: 'FORBIDDEN', message: 'Only TenantAdmin or School Principal can update roles' }))
    open(PRINCIPAL)

    const dialog = await screen.findByRole('dialog')
    await within(dialog).findByText(/From the staff record/)
    fireEvent.change(dialog.querySelector('input[type="date"]') as HTMLInputElement, { target: { value: '2027-04-13' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))

    expect(await within(dialog).findByText("Only an organization admin or this school's principal can change these details.")).toBeInTheDocument()
  })

  it('names the delegation rule the server applied', async () => {
    serve()
    mock(apiPatch).mockRejectedValue(envelope(403, { errorCode: 'FORBIDDEN', code: 'DELEGATION_DENIED', reason: 'TARGET_NOT_JUNIOR', message: 'Role update not allowed' }))
    open(PRINCIPAL)

    const dialog = await screen.findByRole('dialog')
    await within(dialog).findByText(/From the staff record/)
    fireEvent.change(dialog.querySelector('input[type="date"]') as HTMLInputElement, { target: { value: '2027-04-13' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))

    expect(await within(dialog).findByText(/only an organization admin can change it/)).toBeInTheDocument()
  })

  it('says so when the role read is refused', async () => {
    serve(() => Promise.reject(envelope(403, { errorCode: 'FORBIDDEN', code: 'ROLE_READ_FORBIDDEN', message: "Cannot read another user's roles" })))
    open(PRINCIPAL)

    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText(t('usersAccess.drawer.refusal.roleReadForbidden'))).toBeInTheDocument()
  })
})
