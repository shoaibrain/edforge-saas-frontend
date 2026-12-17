/**
 * Users & Access bulk actions (/settings/organization/access) on the table kit,
 * mocked at the apiGet/apiPatch boundary with the real wire envelope: tick
 * rows, then Change role or Disable from the bulk bar. The single-account
 * dialogs are in components/users-access/__tests__/account-dialogs.test.tsx.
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

describe('bulk actions', { timeout: 15_000 }, () => {
  async function select(user: ReturnType<typeof userEvent.setup>, names: string[]) {
    for (const name of names) await user.click(await screen.findByRole('checkbox', { name: `Select ${name}` }))
    return screen.getByRole('group', { name: `${names.length} selected` })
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
