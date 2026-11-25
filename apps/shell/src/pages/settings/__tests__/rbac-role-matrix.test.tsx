/**
 * Settings → Security policies → Roles & Permissions: the matrix is the
 * server's role defaults read against its permission catalog, mocked at the
 * apiGet boundary.
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Outlet, RouterProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { ABACContext } from '@edforge/abac'
import type { UserIdentity } from '@edforge/types'
import { initI18n } from '@edforge/i18n'

vi.mock('../../../lib/api', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
}))

const ADMIN: UserIdentity = { id: 'u-admin', email: 'admin@school.example', name: 'Admin', globalRole: 'TenantAdmin', tenantId: 't1', assignments: {} }

vi.mock('../../../stores/auth.store', () => ({
  useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: ADMIN }),
}))
vi.mock('../../../stores/app.store', () => ({
  useAppStore: Object.assign((selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-hill' }), {
    getState: () => ({ activeSchoolId: 'school-hill' }),
  }),
}))
vi.mock('../../../lib/shell-context', () => ({
  useTenant: () => ({ archetype: 'GENERIC', country: 'USA' }),
  useShell: () => ({ availableSchools: [] }),
}))

import { apiGet } from '../../../lib/api'
import RBACSecurityPage from '../rbac-security'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>

const DEFAULTS = {
  roles: [
    { role: 'Teacher', permissions: ['students:view', 'grades:view,edit'] },
    { role: 'Principal', permissions: ['students:*', 'grades:*', 'branding:configure'] },
  ],
}
const CATALOG = {
  permissions: [
    { resource: 'students', actions: ['view', 'create', 'edit', 'delete', 'manage', 'export'], description: 'Students', category: 'student-management' },
    { resource: 'grades', actions: ['view', 'create', 'edit', 'delete', 'export'], description: 'Grades', category: 'academic' },
    { resource: 'branding', actions: ['view', 'configure'], description: 'Branding', category: 'administration' },
    { resource: 'iemis', actions: ['import', 'export'], description: 'Reporting', category: 'administration' },
  ],
}

function serve({ refused = false } = {}) {
  mock(apiGet).mockImplementation((url: string) => {
    if (url === '/roles/defaults') {
      return refused
        ? Promise.reject(Object.assign(new Error('Forbidden'), { response: { status: 403, data: { statusCode: 403, errorCode: 'FORBIDDEN', message: 'Forbidden' } } }))
        : Promise.resolve(DEFAULTS)
    }
    if (url === '/users/u-admin/roles/permissions/catalog') return Promise.resolve(CATALOG)
    return Promise.reject(new Error(`unexpected GET ${url}`))
  })
}

function renderPage() {
  const rootRoute = createRootRoute({ component: Outlet })
  const page = createRoute({ getParentRoute: () => rootRoute, path: '/settings/security-policies', component: RBACSecurityPage })
  const router = createRouter({ routeTree: rootRoute.addChildren([page]), history: createMemoryHistory({ initialEntries: ['/settings/security-policies'] }) })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <ABACContext.Provider value={{ user: ADMIN, activeSchoolId: 'school-hill' }}>
        <RouterProvider router={router as never} />
      </ABACContext.Provider>
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
})

describe('RBAC role matrix', () => {
  it('reads each role from the server defaults against the catalog', async () => {
    serve()
    renderPage()

    expect(await screen.findByRole('img', { name: 'Delete Students: allowed' })).toBeInTheDocument()
    expect(screen.getByText('Configure')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /^Teacher/ }))
    expect(await screen.findByRole('img', { name: 'View Students: allowed' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Edit Students: not allowed' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Edit Grades: allowed' })).toBeInTheDocument()
  })

  it('leaves out resources that belong to another archetype', async () => {
    serve()
    renderPage()

    expect(await screen.findByRole('img', { name: 'View Students: allowed' })).toBeInTheDocument()
    expect(screen.queryByText('IEMIS')).not.toBeInTheDocument()
  })

  it('shows a role message when the server refuses the defaults', async () => {
    serve({ refused: true })
    renderPage()

    expect(await screen.findByText("Your role can't view the role matrix.")).toBeInTheDocument()
  })
})
