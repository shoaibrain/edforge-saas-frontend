import { describe, it, expect, beforeAll, beforeEach, afterEach, afterAll } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Outlet, RouterProvider, createMemoryHistory, createRootRoute, createRoute, createRouter, redirect } from '@tanstack/react-router'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { initI18n } from '@edforge/i18n'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { vi } from 'vitest'
import { ABACContext } from '@edforge/abac'
import { I18N_RESOURCES } from '@edforge/i18n/resources'

const admin = { id: 'user-admin', email: 'admin@school.example', globalRole: 'TenantAdmin', assignments: {} }
vi.mock('../../../stores/auth.store', () => ({
  useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: admin }),
}))
vi.mock('../../../stores/app.store', () => ({
  useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-hill' }),
}))
vi.mock('../../../lib/shell-context', () => ({
  useShell: () => ({ availableSchools: [{ id: 'school-hill', name: 'Hillside School' }], activeSchoolId: 'school-hill', tenantName: 'Hillside' }),
  useTenant: () => ({ tenant: null, tenantId: 't-hill', tenantName: 'Hillside', tenantTier: 'BASIC', archetype: 'GENERIC', country: 'USA', createdAt: null }),
}))

import UsersAccessPage from '../access'
import { validateAccessSearch } from '../../../lib/users-access'
import { resetViewport, setDesktop } from '../../../../../../test-utils/phone'

const nowIso = new Date().toISOString()

const server = setupServer(
  http.get('*/users', () =>
    HttpResponse.json({
      items: [
        {
          userId: 'u-online',
          email: 'sita@school.example',
          firstName: 'Sita',
          lastName: 'Rai',
          globalRole: 'TenantUser',
          status: 'active',
          accountStatus: 'active',
          schoolRoles: [{ schoolId: 'school-hill', roles: ['Teacher'] }],
          lastSeenAt: nowIso,
          createdAt: '2026-11-01T06:00:00.000Z',
          updatedAt: '2026-11-01T06:00:00.000Z',
        },
        {
          userId: 'u-never',
          email: 'ram@school.example',
          firstName: 'Ram',
          lastName: 'Thapa',
          globalRole: 'TenantUser',
          status: 'active',
          accountStatus: 'active',
          schoolRoles: [{ schoolId: 'school-hill', roles: ['Teacher'] }],
          createdAt: '2026-11-01T06:00:00.000Z',
          updatedAt: '2026-11-01T06:00:00.000Z',
        },
      ],
      hasMore: false,
    }),
  ),
  http.get('*/users/summary', () =>
    HttpResponse.json({
      items: [
        { userId: 'u-online', lastSeenAt: nowIso, band: 'today', coarse: false },
        { userId: 'u-never', band: 'never', coarse: false },
      ],
    }),
  ),
  http.get('*/roles/defaults', () => HttpResponse.json({ roles: [{ role: 'Teacher', permissions: [] }] })),
  http.get('*/permissions/catalog', () => HttpResponse.json({ permissions: [] })),
)

function buildRouter(initialUrl: string) {
  const rootRoute = createRootRoute({ component: Outlet })
  const accessRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/settings/organization/access',
    component: UsersAccessPage,
    validateSearch: validateAccessSearch,
  })
  const rolesRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/settings/organization/roles',
    beforeLoad: () => {
      throw redirect({ to: '/settings/organization/access', search: { tab: 'roles' } as never, replace: true })
    },
    component: () => null,
  })
  const auditRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/settings/audit',
    beforeLoad: () => {
      throw redirect({ to: '/settings/organization/access', search: { tab: 'activity' } as never, replace: true })
    },
    component: () => null,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([accessRoute, rolesRoute, auditRoute]),
    history: createMemoryHistory({ initialEntries: [initialUrl] }),
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <ABACContext.Provider value={{ user: admin as never, activeSchoolId: 'school-hill' }}>
        <RouterProvider router={router as never} />
      </ABACContext.Provider>
    </QueryClientProvider>,
  )
  return router
}

beforeAll(async () => {
  server.listen({ onUnhandledRequest: 'bypass' })
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  broadcastSchoolChange('school-hill', 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' })
})

afterEach(() => {
  server.resetHandlers()
  resetSchoolContext()
  resetViewport()
})

afterAll(() => server.close())

describe('People & access unified tabs & presence (#1156)', () => {
  it('shows Online now count, Last seen column, and never Signed in for an active account that has not opened EdForge', async () => {
    setDesktop()
    buildRouter('/settings/organization/access')
    const pulse = await screen.findByRole('region', { name: 'Accounts at a glance' })
    await within(pulse).findByText('Online now')
    await waitFor(() => expect(pulse).toHaveTextContent(/Online now.*1\s*person/i))

    const sitaRow = (await screen.findByText('Sita Rai')).closest('tr')!
    expect(within(sitaRow).getByText('Online now')).toBeInTheDocument()
    const ramRow = (await screen.findByText('Ram Thapa')).closest('tr')!
    expect(within(ramRow).getAllByText("Hasn't opened EdForge yet").length).toBeGreaterThanOrEqual(1)
    expect(within(ramRow).queryByText('Signed in')).not.toBeInTheDocument()
  })

  it('redirects /settings/organization/roles to ?tab=roles and /settings/audit to ?tab=activity', async () => {
    const rolesRouter = buildRouter('/settings/organization/roles')
    await waitFor(() => expect(rolesRouter.state.location.pathname).toBe('/settings/organization/access'))
    expect((rolesRouter.state.location.search as Record<string, unknown>).tab).toBe('roles')
    const cards = await screen.findByRole('list', { name: I18N_RESOURCES.en.settings.rolesPage.cardsLabel })
    expect(within(cards).getAllByRole('listitem')).toHaveLength(1)

    const auditRouter = buildRouter('/settings/audit')
    await waitFor(() => expect(auditRouter.state.location.pathname).toBe('/settings/organization/access'))
    expect((auditRouter.state.location.search as Record<string, unknown>).tab).toBe('activity')
  })
})
