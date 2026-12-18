/**
 * The pilot list keeps its search, preset and filters in the address (FE
 * #1290): each change lands in the URL and reaches GET /users, and leaving
 * the page then pressing Back brings the same list back; Forward leaves it
 * again.
 */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen, within, fireEvent, waitFor, act } from '@testing-library/react'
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

vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } }))

vi.mock('../../../stores/auth.store', () => ({
  useAuthStore: (selector: (s: unknown) => unknown) =>
    selector({ user: { id: 'user-admin', email: 'admin@school.example', globalRole: 'TenantAdmin', assignments: {} } }),
}))
vi.mock('../../../stores/app.store', () => ({
  useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-hill' }),
}))
vi.mock('../../../lib/shell-context', () => ({
  useShell: () => ({ availableSchools: [{ id: 'school-hill', name: 'Hillside School' }] }),
}))

import { apiGet } from '../../../lib/api'
import { validateAccessSearch } from '../../../lib/users-access'
import UsersAccessPage from '../access'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>

function row(id: string, first: string, accountStatus: string) {
  return {
    userId: id,
    email: `${first.toLowerCase()}@school.example`,
    firstName: first,
    lastName: 'Example',
    globalRole: 'TenantUser',
    status: accountStatus === 'active' ? 'active' : 'pending',
    accountStatus,
    schoolRoles: [{ schoolId: 'school-hill', roles: ['Teacher'] }],
    createdAt: '2026-11-01T06:00:00.000Z',
    updatedAt: '2026-11-01T06:00:00.000Z',
  }
}

const ROWS = [row('user-a', 'Avery', 'active'), row('user-b', 'Blake', 'invited'), row('user-c', 'Casey', 'expired')]

function renderAt(url: string) {
  const rootRoute = createRootRoute({ component: Outlet })
  const accessRoute = createRoute({ getParentRoute: () => rootRoute, path: '/settings/organization/access', component: UsersAccessPage, validateSearch: validateAccessSearch })
  const elsewhere = createRoute({ getParentRoute: () => rootRoute, path: '/settings', component: () => <h1>Settings</h1> })
  const router = createRouter({ routeTree: rootRoute.addChildren([accessRoute, elsewhere]), history: createMemoryHistory({ initialEntries: [url] }) })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  )
  return router
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  broadcastSchoolChange('school-hill', 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat', dateFormat: 'DD/MM/YYYY' })
  mock(apiGet).mockImplementation((_url: string, params: Record<string, unknown>) =>
    Promise.resolve({ items: params.accountStatus ? ROWS.filter((r) => r.accountStatus === params.accountStatus) : ROWS, hasMore: false }),
  )
})

afterEach(() => resetSchoolContext())

describe('Users & Access keeps its list in the address', () => {
  it('search, preset and a filter land in the URL and reach GET /users', async () => {
    const router = renderAt('/settings/organization/access')
    await screen.findByText('Avery Example')
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search people' }), { target: { value: 'example' } })
    await waitFor(() => expect(router.state.location.search).toEqual({ q: 'example' }))
    fireEvent.click(within(screen.getByRole('group', { name: 'Show' })).getByRole('button', { name: /^Invite expired/ }))
    await waitFor(() => expect(router.state.location.search).toEqual({ q: 'example', account: 'expired' }))
    fireEvent.click(screen.getByRole('button', { name: 'Role: All' }))
    fireEvent.click(await screen.findByRole('option', { name: 'Standard user' }))
    await waitFor(() => expect(router.state.location.search).toEqual({ q: 'example', account: 'expired', role: 'StandardUser' }))
    await waitFor(() =>
      expect(apiGet).toHaveBeenCalledWith('/users', { limit: 25, search: 'example', accountStatus: 'expired', globalRole: 'TenantUser' }),
    )
    expect(await screen.findByText('Casey Example')).toBeInTheDocument()
    expect(screen.queryByText('Avery Example')).not.toBeInTheDocument()
  })

  it('Back restores the list that was left; Forward leaves it again', async () => {
    const router = renderAt('/settings/organization/access')
    await screen.findByText('Avery Example')
    fireEvent.click(within(screen.getByRole('group', { name: 'Show' })).getByRole('button', { name: /^Invite expired/ }))
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search people' }), { target: { value: 'casey' } })
    await waitFor(() => expect(router.state.location.search).toEqual({ account: 'expired', q: 'casey' }))

    await act(() => router.navigate({ to: '/settings' }))
    await screen.findByRole('heading', { name: 'Settings' })

    act(() => router.history.back())
    await screen.findByText('Casey Example')
    expect(router.state.location.search).toEqual({ account: 'expired', q: 'casey' })
    expect(screen.getByRole('searchbox', { name: 'Search people' })).toHaveValue('casey')
    expect(within(screen.getByRole('group', { name: 'Show' })).getByRole('button', { name: /^Invite expired/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByText('Avery Example')).not.toBeInTheDocument()

    act(() => router.history.forward())
    await screen.findByRole('heading', { name: 'Settings' })
    act(() => router.history.back())
    await screen.findByText('Casey Example')
    expect(router.state.location.search).toEqual({ account: 'expired', q: 'casey' })
  })
})
