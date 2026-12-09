/**
 * Users & Access account actions (/settings/organization/access), mocked at the
 * apiGet/apiPatch/apiDelete boundary with the real wire envelope: each row's
 * "More actions" for its account state, the global-role dialog (its copy, the
 * sign-out notice and the toast from `sessionsRevoked`), Disable, Enable and
 * Delete, the refusals in place, and the bulk Change role and Disable.
 */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Outlet, RouterProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { initI18n } from '@edforge/i18n'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'

vi.mock('../../../lib/api', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
}))

vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() } }))

const admin = { id: 'user-admin', email: 'admin@school.example', globalRole: 'TenantAdmin', assignments: {} }
vi.mock('../../../stores/auth.store', () => ({
  useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: admin }),
}))
vi.mock('../../../stores/app.store', () => ({
  useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-hill' }),
}))
vi.mock('../../../lib/shell-context', () => ({
  useShell: () => ({ availableSchools: [{ id: 'school-hill', name: 'Hillside School' }] }),
}))

import { toast } from 'sonner'
import { apiDelete, apiGet, apiPatch } from '../../../lib/api'
import { validateAccessSearch } from '../../../lib/users-access'
import UsersAccessPage from '../access'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>

function row(id: string, first: string, accountStatus: string, extra: Record<string, unknown> = {}) {
  return {
    userId: id,
    email: `${first.toLowerCase()}@school.example`,
    firstName: first,
    lastName: 'Example',
    globalRole: 'TenantUser',
    status: accountStatus === 'active' ? 'active' : accountStatus === 'disabled' ? 'inactive' : 'pending',
    accountStatus,
    schoolRoles: [{ schoolId: 'school-hill', roles: ['Teacher'] }],
    createdAt: '2026-11-01T06:00:00.000Z',
    updatedAt: '2026-11-01T06:00:00.000Z',
    ...extra,
  }
}

const SIGNED_IN = { lastLoginAt: '2026-11-20T06:00:00.000Z' }
const ROWS = [
  row('user-a', 'Avery', 'active', SIGNED_IN),
  row('user-b', 'Blake', 'invited', { lastInvitedAt: '2026-11-23T06:00:00.000Z' }),
  row('user-c', 'Casey', 'expired', { lastInvitedAt: '2026-11-10T06:00:00.000Z' }),
  row('user-d', 'Drew', 'disabled', SIGNED_IN),
  row('user-e', 'Eli', 'active', { ...SIGNED_IN, globalRole: 'TenantAdmin', schoolRoles: [] }),
  row('user-admin', 'Asha', 'active', { ...SIGNED_IN, lastName: 'Admin', globalRole: 'TenantAdmin', schoolRoles: [] }),
]

function refused(status: number, code: string, path: string) {
  return Object.assign(new Error(`Request failed with status code ${status}`), {
    response: {
      status,
      data: { statusCode: status, errorCode: status === 403 ? 'FORBIDDEN' : 'CONFLICT', code, message: 'refused', timestamp: '2026-11-24T06:00:00.000Z', requestId: 'req-test', path },
    },
  })
}

function renderPage() {
  const rootRoute = createRootRoute({ component: Outlet })
  const accessRoute = createRoute({ getParentRoute: () => rootRoute, path: '/settings/organization/access', component: UsersAccessPage, validateSearch: validateAccessSearch })
  const router = createRouter({ routeTree: rootRoute.addChildren([accessRoute]), history: createMemoryHistory({ initialEntries: ['/settings/organization/access'] }) })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  )
}

const listReads = () => mock(apiGet).mock.calls.filter(([url]) => url === '/users').length

async function openMenu(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(await screen.findByRole('button', { name: `More actions for ${name}` }))
  return screen.getAllByRole('menuitem').map((item) => (item.getAttribute('aria-disabled') === 'true' ? `${item.textContent} (off)` : item.textContent))
}

async function pick(user: ReturnType<typeof userEvent.setup>, name: string, item: string) {
  await openMenu(user, name)
  await user.click(screen.getByRole('menuitem', { name: item }))
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  broadcastSchoolChange('school-hill', 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat', dateFormat: 'DD/MM/YYYY' })
  mock(apiGet).mockResolvedValue({ items: ROWS, hasMore: false })
  mock(apiPatch).mockResolvedValue({ userId: 'user-a', previousRole: 'TenantUser', newRole: 'TenantAdmin', sessionsRevoked: 2 })
  mock(apiDelete).mockResolvedValue(undefined)
})

afterEach(() => resetSchoolContext())

describe('row "More actions"', () => {
  it.each([
    ['active', 'Avery Example', ['Change role', 'Disable…']],
    ['invited, never signed in', 'Blake Example', ['Change role', 'Cancel invitation…']],
    ['expired, never signed in', 'Casey Example', ['Change role', 'Cancel invitation…']],
    ['disabled', 'Drew Example', ['Change role (off)', 'Enable']],
    ['your own', 'Asha Admin', ['Change role (off)', 'Disable… (off)']],
  ])('an %s account offers %s', async (_state, name, items) => {
    const user = userEvent.setup()
    renderPage()
    expect(await openMenu(user, name as string)).toEqual(items)
  })
})

describe('change the global role', () => {
  it('shows the two roles explained, marks the current one, warns about the sign-out and names the action', async () => {
    const user = userEvent.setup()
    renderPage()
    await pick(user, 'Avery Example', 'Change role')
    const dialog = await screen.findByRole('dialog', { name: "Change Avery Example's global role" })
    expect(within(dialog).getByText('School roles stay as they are. Only the global role changes.')).toBeInTheDocument()
    expect(within(dialog).getByRole('radio', { name: /^Standard user · now/ })).not.toBeChecked()
    expect(within(dialog).getByRole('radio', { name: /^Organization admin/ })).toBeChecked()
    expect(within(dialog).getByText('Sees only what their school roles allow.')).toBeInTheDocument()
    expect(within(dialog).getByText('Every school and every setting, including this page.')).toBeInTheDocument()
    expect(within(dialog).getByText('Avery will be signed out on every device and will sign in again with the new access. Unsaved work in an open tab is lost.')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Make organization admin' })).toBeEnabled()

    await user.click(within(dialog).getByRole('radio', { name: /^Standard user/ }))
    expect(within(dialog).getByRole('button', { name: 'Make standard user' })).toBeDisabled()
  })

  it('sends the new role and toasts how many devices were signed out', async () => {
    const user = userEvent.setup()
    renderPage()
    await pick(user, 'Avery Example', 'Change role')
    const dialog = await screen.findByRole('dialog', { name: "Change Avery Example's global role" })
    await user.click(within(dialog).getByRole('button', { name: 'Make organization admin' }))
    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith('/users/user-a/global-role', { globalRole: 'TenantAdmin' }))
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Avery is now an organization admin.', { description: 'They were signed out of 2 devices and will sign in again with the new access.' }),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(listReads()).toBeGreaterThan(1))
  })

  it('says only the new role when no session was open', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockResolvedValue({ userId: 'user-e', previousRole: 'TenantAdmin', newRole: 'TenantUser', sessionsRevoked: 0 })
    renderPage()
    await pick(user, 'Eli Example', 'Change role')
    const dialog = await screen.findByRole('dialog', { name: "Change Eli Example's global role" })
    await user.click(within(dialog).getByRole('button', { name: 'Make standard user' }))
    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith('/users/user-e/global-role', { globalRole: 'TenantUser' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Eli is now a standard user.'))
  })

  it('shows LAST_TENANT_ADMIN in place and keeps the dialog open', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockRejectedValue(refused(409, 'LAST_TENANT_ADMIN', '/users/user-e/global-role'))
    renderPage()
    await pick(user, 'Eli Example', 'Change role')
    const dialog = await screen.findByRole('dialog', { name: "Change Eli Example's global role" })
    await user.click(within(dialog).getByRole('button', { name: 'Make standard user' }))
    expect(await within(dialog).findByText('Eli is the only organization admin who can sign in. Make someone else an organization admin first.')).toBeInTheDocument()
    expect(toast.success).not.toHaveBeenCalled()
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('reloads the person on VERSION_CONFLICT instead of showing an error', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockRejectedValue(refused(409, 'VERSION_CONFLICT', '/users/user-a/global-role'))
    renderPage()
    await pick(user, 'Avery Example', 'Change role')
    const dialog = await screen.findByRole('dialog', { name: "Change Avery Example's global role" })
    await user.click(within(dialog).getByRole('button', { name: 'Make organization admin' }))
    await waitFor(() =>
      expect(toast.info).toHaveBeenCalledWith('Someone changed this person a moment ago. We reloaded their details; check and try again.', { id: 'version-conflict' }),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(listReads()).toBeGreaterThan(1))
    expect(apiPatch).toHaveBeenCalledTimes(1)
  })
})

describe('disable, enable and delete', () => {
  it('disables an account after confirming', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockResolvedValue(ROWS[0])
    renderPage()
    await pick(user, 'Avery Example', 'Disable…')
    const dialog = await screen.findByRole('dialog', { name: "Disable Avery Example's account?" })
    expect(apiPatch).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Disable account' }))
    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith('/users/user-a', { status: 'inactive' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Account disabled. Avery Example was signed out everywhere.'))
  })

  it('shows SELF_DEACTIVATION_FORBIDDEN in place', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockRejectedValue(refused(409, 'SELF_DEACTIVATION_FORBIDDEN', '/users/user-a'))
    renderPage()
    await pick(user, 'Avery Example', 'Disable…')
    const dialog = await screen.findByRole('dialog', { name: "Disable Avery Example's account?" })
    await user.click(within(dialog).getByRole('button', { name: 'Disable account' }))
    expect(await within(dialog).findByText("You can't disable or demote your own account. Ask another organization admin to do it.")).toBeInTheDocument()
  })

  it('enables a disabled account straight away', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockResolvedValue(ROWS[3])
    renderPage()
    await pick(user, 'Drew Example', 'Enable')
    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith('/users/user-d', { status: 'active' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Account enabled. Drew Example can sign in again.'))
  })

  it('deletes an account that never signed in after confirming', async () => {
    const user = userEvent.setup()
    renderPage()
    await pick(user, 'Blake Example', 'Cancel invitation…')
    const dialog = await screen.findByRole('dialog', { name: "Cancel Blake Example's invitation?" })
    expect(within(dialog).getByText('Their sign-in link stops working and any school role they hold ends. They stay in the list as disabled, so their history is kept.')).toBeInTheDocument()
    expect(apiDelete).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel invitation' }))
    await waitFor(() => expect(apiDelete).toHaveBeenCalledWith('/users/user-b'))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Blake Example's invitation was cancelled."))
  })

  it('shows a delete refusal in place', async () => {
    const user = userEvent.setup()
    mock(apiDelete).mockRejectedValue(refused(409, 'LAST_TENANT_ADMIN', '/users/user-c'))
    renderPage()
    await pick(user, 'Casey Example', 'Cancel invitation…')
    const dialog = await screen.findByRole('dialog', { name: "Cancel Casey Example's invitation?" })
    await user.click(within(dialog).getByRole('button', { name: 'Cancel invitation' }))
    expect(await within(dialog).findByText('Casey is the only organization admin who can sign in. Make someone else an organization admin first.')).toBeInTheDocument()
    expect(toast.success).not.toHaveBeenCalled()
  })
})

describe('bulk actions', () => {
  async function select(user: ReturnType<typeof userEvent.setup>, names: string[]) {
    for (const name of names) await user.click(await screen.findByRole('checkbox', { name: `Select ${name}` }))
    return screen.getByRole('toolbar')
  }

  it('disables each selected account, says who was left out, and lists a refusal by name', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockImplementation(async (url: string) => {
      if (url === '/users/user-e') throw refused(409, 'LAST_TENANT_ADMIN', url)
      return ROWS[0]
    })
    renderPage()
    const bar = await select(user, ['Avery Example', 'Eli Example', 'Drew Example', 'Asha Admin'])
    await user.click(within(bar).getByRole('button', { name: /^Disable/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Disable 2 accounts?' })
    expect(within(dialog).getByText('Not included: Drew Example (disabled), Asha Admin (your own account).')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Disable 2 accounts' }))
    await waitFor(() => expect(apiPatch).toHaveBeenCalledTimes(2))
    expect(apiPatch).toHaveBeenCalledWith('/users/user-a', { status: 'inactive' })
    expect(apiPatch).toHaveBeenCalledWith('/users/user-e', { status: 'inactive' })
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('1 account disabled.'))
    expect(await within(dialog).findByText("1 person wasn't changed")).toBeInTheDocument()
    expect(within(dialog).getByText(/Eli is the only organization admin who can sign in\./)).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: /Disable/ })).not.toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Close' })).toBeInTheDocument()
  })

  it('changes the global role of each selected person and toasts the devices signed out', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockImplementation(async (url: string) => ({ userId: url.split('/')[2], previousRole: 'TenantUser', newRole: 'TenantAdmin', sessionsRevoked: url.includes('user-a') ? 1 : 0 }))
    renderPage()
    const bar = await select(user, ['Avery Example', 'Blake Example', 'Eli Example'])
    await user.click(within(bar).getByRole('button', { name: /^Change role/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Change the global role of 1 person' })
    await user.click(within(dialog).getByRole('radio', { name: /^Organization admin/ }))
    expect(within(dialog).getByRole('heading', { name: 'Change the global role of 2 people' })).toBeInTheDocument()
    expect(within(dialog).getByText('Not included: Eli Example (already has this role).')).toBeInTheDocument()
    expect(within(dialog).getByText('Each of them will be signed out on every device and will sign in again with the new access. Unsaved work in an open tab is lost.')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Make organization admin' }))
    await waitFor(() => expect(apiPatch).toHaveBeenCalledTimes(2))
    expect(apiPatch).toHaveBeenCalledWith('/users/user-a/global-role', { globalRole: 'TenantAdmin' })
    expect(apiPatch).toHaveBeenCalledWith('/users/user-b/global-role', { globalRole: 'TenantAdmin' })
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Changed the global role of 2 people.', { description: 'They were signed out of 1 device and will sign in again with the new access.' }),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})
