/**
 * Roles & permissions (/settings/organization/roles): one card per school role, read from
 * the server's role defaults against its catalog, mocked at the apiGet
 * boundary; "Held by" counts a complete GET /users list and reads "—" past
 * the cap.
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react'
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
    { role: 'Principal', permissions: ['students:*', 'grades:*', 'branding:view,configure', 'attendance:*'] },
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
  const page = createRoute({ getParentRoute: () => rootRoute, path: '/settings/organization/roles', component: RolesPage })
  const router = createRouter({ routeTree: rootRoute.addChildren([page]), history: createMemoryHistory({ initialEntries: ['/settings/organization/roles'] }) })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <ABACContext.Provider value={{ user: state.user, activeSchoolId: 'school-hill' }}>
        <RouterProvider router={router as never} />
      </ABACContext.Provider>
    </QueryClientProvider>,
  )
}


/** Opens a role's card and returns its permission detail. */
function openDetail(role: string) {
  const toggle = screen.getByRole('button', { name: `See what ${role} can do` })
  fireEvent.click(toggle)
  return screen.getByRole('region', { name: `What ${role} can do` })
}

/** The words a resource reads in a card's detail. */
const lineOf = (detail: HTMLElement, resource: string) => {
  const lines = within(detail).getAllByText(resource).flatMap((el) => { const li = el.closest('li'); return li && detail.contains(li) ? [li] : [] })
  expect(lines).toHaveLength(1)
  return lines[0] as HTMLElement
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
  it('shows one card per role, in order, each saying in one line what the role can do', async () => {
    serve()
    renderPage()

    const cards = await screen.findByRole('list', { name: 'School roles' })
    const headings = within(cards).getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(headings).toEqual(['Principal', 'Teacher'])
    expect(screen.getByText('Runs one school')).toBeInTheDocument()
    expect(screen.getByText('Can see and change everything in a school.')).toBeInTheDocument()
    expect(screen.getByText('Can change Academics. Can only see Students.')).toBeInTheDocument()
    expect(screen.queryByText(/%/)).not.toBeInTheDocument()
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    // Assigning a role lives in Users & access; nothing here changes one.
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })

  it('opens a role\'s permissions from its card, by area, in words', async () => {
    serve()
    renderPage()
    await screen.findByRole('heading', { name: 'Teacher' })

    const toggle = screen.getByRole('button', { name: 'See what Teacher can do' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    const panel = document.getElementById(toggle.getAttribute('aria-controls') as string) as HTMLElement
    expect(panel).not.toBeVisible()

    const detail = openDetail('Teacher')
    expect(detail).toBe(panel)
    expect(detail).toBeVisible()
    expect(screen.getByRole('button', { name: 'Hide what Teacher can do' })).toHaveAttribute('aria-expanded', 'true')

    expect(within(detail).getByRole('heading', { level: 3, name: 'Students' })).toBeInTheDocument()
    expect(within(detail).getByRole('heading', { level: 3, name: 'Academics' })).toBeInTheDocument()
    expect(within(detail).getByRole('heading', { level: 3, name: 'Administration' })).toBeInTheDocument()

    expect(within(lineOf(detail, 'Attendance')).getByText('Can view')).toBeInTheDocument()
    const grades = lineOf(detail, 'Grades')
    expect(within(grades).getByText('Can change')).toBeInTheDocument()
    expect(grades).toHaveTextContent('Can: View and Edit')
    expect(grades).toHaveTextContent("Can't: Create, Delete, and Export")
    expect(within(lineOf(detail, 'Branding')).getByText("Can't do")).toBeInTheDocument()

    // The other card stays closed.
    expect(screen.getByRole('button', { name: 'See what Principal can do' })).toHaveAttribute('aria-expanded', 'false')
  })

  it('names every action a role can change', async () => {
    serve()
    renderPage()
    await screen.findByRole('heading', { name: 'Principal' })

    const detail = openDetail('Principal')
    expect(lineOf(detail, 'Branding')).toHaveTextContent('Can changeCan: View and Configure')
    expect(lineOf(detail, 'Students')).toHaveTextContent('Can: View, Create, Edit, Delete, Manage, and Export')
    expect(within(detail).queryByText(/Can't:/)).not.toBeInTheDocument()
  })

  it('says how many people hold each role and links to Users & access', async () => {
    serve()
    renderPage()

    const held = await screen.findByRole('link', { name: 'Held by 2 people' })
    expect(held).toHaveAttribute('href', '/settings/organization/access?tab=people&schoolRole=Principal')
    expect(screen.getByRole('link', { name: 'Held by 1 person' })).toHaveAttribute('href', '/settings/organization/access?tab=people&schoolRole=Teacher')
    expect(screen.getByRole('link', { name: 'Organization admins' })).toHaveAttribute('href', '/settings/organization/access?tab=people&role=TenantAdmin')
  })

  it('reads "—" when the list is too long to count', async () => {
    serve({ users: { items: PEOPLE, hasMore: true } })
    renderPage()

    expect(await screen.findAllByRole('link', { name: 'Held by — people' })).toHaveLength(2)
  })

  it('leaves out Government reporting for a school that does not file it', async () => {
    serve()
    renderPage()
    await screen.findByRole('heading', { name: 'Principal' })

    openDetail('Principal')
    expect(screen.queryByText('Government reporting')).not.toBeInTheDocument()
    expect(screen.queryByText('IEMIS')).not.toBeInTheDocument()
  })

  it('names the regulator resource "Government reporting", never its acronym', async () => {
    state.archetype = 'PABSON'
    serve()
    renderPage()
    await screen.findByRole('heading', { name: 'Principal' })

    // Principal doesn't file it by default, so "everything" would be untrue.
    expect(screen.getByText('Can change Students, Academics, and Administration.')).toBeInTheDocument()
    const detail = openDetail('Principal')
    expect(within(lineOf(detail, 'Government reporting')).getByText("Can't do")).toBeInTheDocument()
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
      expect(await screen.findByRole('heading', { name: 'प्रधानाध्यापक' })).toBeInTheDocument()
      expect(await screen.findByRole('link', { name: '2 जनासँग छ' })).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'प्रधानाध्यापक ले के गर्न सक्छन् हेर्नुहोस्' }))
      const detail = screen.getByRole('region', { name: 'प्रधानाध्यापक ले गर्न सक्ने काम' })
      expect(within(lineOf(detail, 'सरकारी प्रतिवेदन')).getByText('गर्न सक्दैनन्')).toBeInTheDocument()
    } finally {
      cleanup()
      await i18n.changeLanguage('en')
    }
  })
})
