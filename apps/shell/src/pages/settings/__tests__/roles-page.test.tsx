/**
 * Roles & permissions (/settings/roles): the matrix is the server's role
 * defaults read against its catalog, mocked at the apiGet boundary; "Held by"
 * counts a complete GET /users list and reads "—" past the cap.
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Outlet, RouterProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { ABACContext } from '@edforge/abac'
import type { UserIdentity } from '@edforge/types'
import { i18n, initI18n } from '@edforge/i18n'

vi.mock('../../../lib/api', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
}))

const ADMIN: UserIdentity = { id: 'u-admin', email: 'admin@school.example', name: 'Admin', globalRole: 'TenantAdmin', tenantId: 't1', assignments: {} }
const TEACHER: UserIdentity = { id: 'u-teach', email: 'teach@school.example', name: 'Teach', globalRole: 'StandardUser', tenantId: 't1', assignments: { 'school-hill': 'Teacher' } }
const state: { user: UserIdentity; archetype: string } = { user: ADMIN, archetype: 'GENERIC' }

vi.mock('../../../stores/auth.store', () => ({
  useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: state.user }),
}))
vi.mock('../../../stores/app.store', () => ({
  useAppStore: Object.assign((selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-hill' }), {
    getState: () => ({ activeSchoolId: 'school-hill' }),
  }),
}))
vi.mock('../../../lib/shell-context', () => ({
  useTenant: () => ({ archetype: state.archetype }),
  useShell: () => ({ availableSchools: [] }),
}))

import { apiGet } from '../../../lib/api'
import RolesPage from '../roles'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>

const DEFAULTS = {
  roles: [
    { role: 'Teacher', permissions: ['students:view', 'grades:view,edit', 'attendance:view'] },
    { role: 'Principal', permissions: ['students:*', 'grades:*', 'branding:view,configure', 'attendance:view'] },
  ],
}
const CATALOG = {
  permissions: [
    { resource: 'students', actions: ['view', 'create', 'edit', 'delete', 'manage', 'export'], description: 'Students', category: 'student-management' },
    { resource: 'grades', actions: ['view', 'create', 'edit', 'delete', 'export'], description: 'Grades', category: 'academic' },
    { resource: 'attendance', actions: ['view', 'edit'], description: 'Attendance', category: 'academic' },
    { resource: 'branding', actions: ['view', 'configure'], description: 'Branding', category: 'administration' },
    { resource: 'iemis', actions: ['import', 'export'], description: 'Reporting', category: 'administration' },
  ],
}

const person = (id: string, roles: string[][]) => ({
  userId: id,
  email: `${id}@school.example`,
  firstName: id,
  globalRole: 'TenantUser',
  status: 'active',
  accountStatus: 'active',
  schoolRoles: roles.map((r, i) => ({ schoolId: `school-${i}`, roles: r })),
})
const PEOPLE = [person('p1', [['Principal']]), person('p2', [['Principal'], ['Principal']]), person('t1', [['Teacher']])]

function serve({ refused = false, users = { items: PEOPLE, hasMore: false } as Record<string, unknown> } = {}) {
  mock(apiGet).mockImplementation((url: string) => {
    if (url === '/roles/defaults') {
      return refused
        ? Promise.reject(Object.assign(new Error('Forbidden'), { response: { status: 403, data: { statusCode: 403, errorCode: 'FORBIDDEN', message: 'Forbidden' } } }))
        : Promise.resolve(DEFAULTS)
    }
    if (url.endsWith('/roles/permissions/catalog')) return Promise.resolve(CATALOG)
    if (url === '/users') return Promise.resolve(users)
    return Promise.reject(new Error(`unexpected GET ${url}`))
  })
}

function renderPage() {
  const rootRoute = createRootRoute({ component: Outlet })
  const page = createRoute({ getParentRoute: () => rootRoute, path: '/settings/roles', component: RolesPage })
  const router = createRouter({ routeTree: rootRoute.addChildren([page]), history: createMemoryHistory({ initialEntries: ['/settings/roles'] }) })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <ABACContext.Provider value={{ user: state.user, activeSchoolId: 'school-hill' }}>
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
  state.user = ADMIN
  state.archetype = 'GENERIC'
})

describe('Roles & permissions page', () => {
  it('shows each role from the server defaults, grouped by area, with a legend', async () => {
    serve()
    renderPage()

    expect(await screen.findByRole('img', { name: 'Students, Delete: allowed' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Principal' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Principal', pressed: true })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Branding, Configure: allowed' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: "Grades, Manage: doesn't apply" })).toBeInTheDocument()
    const legend = screen.getByRole('list', { name: 'Key' })
    expect(within(legend).getByText('allowed')).toBeInTheDocument()
    expect(screen.getAllByText(/· Everything/)).toHaveLength(2)
    expect(screen.getByText(/· Most actions/)).toBeInTheDocument()
    expect(screen.queryByText(/%/)).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Teacher' }))
    expect(await screen.findByRole('img', { name: 'Students, View: allowed' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Students, Edit: not allowed' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Grades, Edit: allowed' })).toBeInTheDocument()
    expect(screen.getByText(/· View only/)).toBeInTheDocument()
  })

  it('says how many people hold the role and links to Users & access', async () => {
    serve()
    renderPage()

    const held = await screen.findByRole('link', { name: 'Held by 2 people →' })
    expect(held.getAttribute('href')).toMatch(/^\/settings\/access\?schoolRole=/)
    expect(screen.getByRole('link', { name: 'Organization admins' })).toHaveAttribute('href', '/settings/access?role=TenantAdmin')

    fireEvent.click(screen.getByRole('button', { name: 'Teacher' }))
    expect(await screen.findByRole('link', { name: 'Held by 1 person →' })).toBeInTheDocument()
  })

  it('reads "—" when the list is too long to count', async () => {
    serve({ users: { items: PEOPLE, hasMore: true } })
    renderPage()

    expect(await screen.findByRole('link', { name: 'Held by — people →' })).toBeInTheDocument()
  })

  it('compares two roles and can show only the differences', async () => {
    serve()
    renderPage()
    await screen.findByRole('img', { name: 'Students, Delete: allowed' })

    fireEvent.click(screen.getByRole('button', { name: 'Compare with' }))
    fireEvent.click(await screen.findByRole('option', { name: 'Teacher' }))

    expect(await screen.findByRole('img', { name: 'Students, Edit: only Principal' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Students, View: allowed' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Grades, Edit: allowed' })).toBeInTheDocument()
    expect(screen.getByText('only Teacher')).toBeInTheDocument()
    expect(screen.getByRole('rowheader', { name: 'Attendance' })).toBeInTheDocument()

    // students 5 + grades 3 + branding 2 = 10 cells differ
    fireEvent.click(screen.getByRole('button', { name: 'Only differences · 10' }))
    expect(screen.queryByRole('rowheader', { name: 'Attendance' })).not.toBeInTheDocument()
    expect(screen.getByRole('rowheader', { name: 'Branding' })).toBeInTheDocument()
  })

  it('leaves out Government reporting for a school that does not file it', async () => {
    serve()
    renderPage()

    expect(await screen.findByRole('img', { name: 'Students, View: allowed' })).toBeInTheDocument()
    expect(screen.queryByText('Government reporting')).not.toBeInTheDocument()
    expect(screen.queryByText('IEMIS')).not.toBeInTheDocument()
  })

  it('names the regulator resource "Government reporting", never its acronym', async () => {
    state.archetype = 'PABSON'
    serve()
    renderPage()

    expect(await screen.findByRole('rowheader', { name: 'Government reporting' })).toBeInTheDocument()
    expect(screen.queryByText(/IEMIS/)).not.toBeInTheDocument()
  })

  it('keeps the page from someone who cannot manage settings, and reads nothing', async () => {
    state.user = TEACHER
    serve()
    renderPage()

    expect(await screen.findByText("You can't open Roles & permissions")).toBeInTheDocument()
    expect(apiGet).not.toHaveBeenCalled()
  })

  it('shows a role message when the server refuses the defaults', async () => {
    serve({ refused: true })
    renderPage()

    expect(await screen.findByText("Your role can't see the school roles.")).toBeInTheDocument()
  })

  it('has every string in Nepali too', async () => {
    state.archetype = 'PABSON'
    serve()
    await i18n.changeLanguage('ne')
    try {
      renderPage()
      expect(await screen.findByRole('rowheader', { name: 'सरकारी प्रतिवेदन' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'प्रधानाध्यापक' })).toBeInTheDocument()
      expect(await screen.findByRole('link', { name: '2 जनासँग छ →' })).toBeInTheDocument()
    } finally {
      await i18n.changeLanguage('en')
    }
  })
})
