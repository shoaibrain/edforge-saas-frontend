/**
 * Users & Access page (/settings/organization/access), mocked at the apiGet/apiPost
 * boundary with the real wire envelope: the pulse band counts a complete
 * list, the URL filters reach GET /users, each account shows its badge and
 * note, and Resend / New invite toast success or the plain-words refusal.
 */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen, within, fireEvent, waitFor } from '@testing-library/react'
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

const admin = { id: 'user-admin', email: 'admin@school.example', globalRole: 'TenantAdmin', assignments: {} }
const principal = { id: 'user-head', email: 'head@school.example', globalRole: 'StandardUser', assignments: { 'school-hill': 'Principal' } }
const viewer: { user: Record<string, unknown> } = { user: admin }
vi.mock('../../../stores/auth.store', () => ({
  useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: viewer.user }),
}))
vi.mock('../../../stores/app.store', () => ({
  useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-hill' }),
}))
vi.mock('../../../lib/shell-context', () => ({
  useShell: () => ({ availableSchools: [{ id: 'school-hill', name: 'Hillside School' }] }),
}))

import { toast } from 'sonner'
import { apiGet, apiPost } from '../../../lib/api'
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
    status: accountStatus === 'active' ? 'active' : 'pending',
    accountStatus,
    schoolRoles: [{ schoolId: 'school-hill', roles: ['Teacher'] }],
    createdAt: '2026-11-01T06:00:00.000Z',
    updatedAt: '2026-11-01T06:00:00.000Z',
    ...extra,
  }
}

const ROWS = [
  row('user-a', 'Avery', 'active', { lastLoginAt: '2026-11-24T06:00:00.000Z' }),
  row('user-b', 'Blake', 'invited', { lastInvitedAt: '2026-11-23T06:00:00.000Z', schoolRoles: [] }),
  row('user-c', 'Casey', 'expired', { lastInvitedAt: '2026-11-10T06:00:00.000Z' }),
  row('user-d', 'Drew', 'disabled', { status: 'inactive' }),
]

function conflict(code: string) {
  return Object.assign(new Error('Request failed with status code 409'), {
    response: {
      status: 409,
      data: { statusCode: 409, errorCode: 'CONFLICT', code, message: 'refused', timestamp: '2026-11-24T06:00:00.000Z', requestId: 'req-test', path: '/users/user-b/invitations' },
    },
  })
}

function renderAt(url: string) {
  const rootRoute = createRootRoute({ component: Outlet })
  const accessRoute = createRoute({ getParentRoute: () => rootRoute, path: '/settings/organization/access', component: UsersAccessPage, validateSearch: validateAccessSearch })
  const router = createRouter({ routeTree: rootRoute.addChildren([accessRoute]), history: createMemoryHistory({ initialEntries: [url] }) })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  )
  return router
}

function rowOf(name: string): HTMLElement {
  return screen.getByText(name).closest('tr') as HTMLElement
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  viewer.user = admin
  broadcastSchoolChange('school-hill', 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat', dateFormat: 'DD/MM/YYYY' })
  mock(apiGet).mockResolvedValue({ items: ROWS, hasMore: false })
})

afterEach(() => resetSchoolContext())

describe('Users & Access page', () => {
  it('is for organization admins only: a school Principal sees why and the list is never read', async () => {
    viewer.user = principal
    renderAt('/settings/organization/access')
    await screen.findByText("You can't see Users & Access")
    expect(screen.getByText('Only an organization admin can see who has an account and change their access.')).toBeInTheDocument()
    expect(apiGet).not.toHaveBeenCalled()
  })

  it('counts the pulse band from a complete list', async () => {
    renderAt('/settings/organization/access')
    const band = await screen.findByRole('region', { name: 'Accounts at a glance' })
    await within(band).findByText('4 people with an account', { exact: false })
    expect(within(band).getAllByText('1 active · 1 invited · 1 expired · 1 disabled').length).toBeGreaterThan(0)
    expect(within(band).getByRole('img', { name: '1 active · 1 invited · 1 expired · 1 disabled' })).toBeInTheDocument()
    // To check: links to the expired and invited filters.
    expect(within(band).getByRole('link', { name: /1\s*invitation expired/ })).toBeInTheDocument()
    expect(within(band).getByRole('link', { name: /1\s*not accepted yet/ })).toBeInTheDocument()
    expect(apiGet).toHaveBeenCalledTimes(1)
    expect(apiGet).toHaveBeenCalledWith('/users', { limit: 100 })
    expect(screen.getByText('Showing 4 people')).toBeInTheDocument()
  })

  it('shows no totals while more people are still on the server, and offers Load more', async () => {
    mock(apiGet).mockImplementation((_url: string, params: { cursor?: string }) =>
      Promise.resolve(params.cursor === 'page-5' ? { items: [], hasMore: true, lastEvaluatedKey: 'page-6' } : { items: [ROWS[0]], hasMore: true, lastEvaluatedKey: params.cursor ? `page-${Number(params.cursor.slice(5)) + 1}` : 'page-2' }),
    )
    renderAt('/settings/organization/access')
    await screen.findByText('This workspace has more than 500 people. Totals will show once the server can count them.')
    expect(mock(apiGet).mock.calls).toHaveLength(5)
    const band = screen.getByRole('region', { name: 'Accounts at a glance' })
    // No partial totals: "—", named for screen readers.
    expect(within(band).getAllByLabelText('Not counted').length).toBeGreaterThanOrEqual(2)
    expect(within(band).queryByText(/\d+ people with an account/)).not.toBeInTheDocument()
    expect(screen.getByText(/The rest are still on the server\./)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Load more' })).toBeInTheDocument()
  })

  it('sends the URL filters to GET /users', async () => {
    mock(apiGet).mockImplementation((_url: string, params: Record<string, unknown>) =>
      Promise.resolve(params.accountStatus ? { items: [ROWS[2]], hasMore: false } : { items: ROWS, hasMore: false }),
    )
    renderAt('/settings/organization/access?q=casey&account=expired&role=StandardUser&school=school-hill')
    await screen.findByText('Casey Example')
    expect(apiGet).toHaveBeenCalledWith('/users', { limit: 100, search: 'casey', accountStatus: 'expired', globalRole: 'TenantUser', schoolId: 'school-hill' })
    expect(apiGet).toHaveBeenCalledWith('/users', { limit: 100 })
    expect(screen.queryByText('Avery Example')).not.toBeInTheDocument()
  })

  it('shows no one matches, and Clear filters drops every filter from the URL', async () => {
    mock(apiGet).mockImplementation((_url: string, params: Record<string, unknown>) =>
      Promise.resolve(params.accountStatus ? { items: [], hasMore: false } : { items: ROWS, hasMore: false }),
    )
    const router = renderAt('/settings/organization/access?account=expired&school=school-hill&view=cards')
    await screen.findByText('No one matches these filters')
    expect(screen.getByText('Account · Invite expired, School · Hillside School')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    await waitFor(() => expect(router.state.location.search).toEqual({ view: 'cards' }))
  })

  it('shows the load failure and tries again', async () => {
    mock(apiGet).mockRejectedValueOnce(Object.assign(new Error('Network Error'), { response: undefined }))
    renderAt('/settings/organization/access?account=active')
    await screen.findByText("We couldn't load people just now. Nothing was changed.")
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await screen.findByText('Avery Example')
  })

  it('shows each account badge and note, with the last sign-in BS first and AD beneath', async () => {
    renderAt('/settings/organization/access')
    await screen.findByText('Avery Example')
    const active = rowOf('Avery Example')
    expect(within(active).getByText('Active')).toBeInTheDocument()
    expect(within(active).getByText('Signed in')).toBeInTheDocument()
    expect(within(active).getByText('8 Mangsir 2083')).toBeInTheDocument()
    expect(within(active).getByText('Nov 24, 2026')).toBeInTheDocument()
    expect(within(active).getByText('Hillside School · Teacher')).toBeInTheDocument()

    const invited = rowOf('Blake Example')
    expect(within(invited).getByText('Invited')).toBeInTheDocument()
    expect(within(invited).getByText('Sent 7 Mangsir · lasts 7 days')).toBeInTheDocument()
    expect(within(invited).getByText('No school role yet')).toBeInTheDocument()
    expect(within(invited).getByText('Never signed in')).toBeInTheDocument()
    expect(within(invited).getByRole('button', { name: 'Resend' })).toBeInTheDocument()

    const expired = rowOf('Casey Example')
    expect(within(expired).getByText('Invite expired')).toBeInTheDocument()
    expect(within(expired).getByText('Lapsed 1 Mangsir')).toBeInTheDocument()
    expect(within(expired).getByRole('button', { name: 'New invite' })).toBeInTheDocument()

    const disabled = rowOf('Drew Example')
    expect(within(disabled).getByText('Disabled')).toBeInTheDocument()
    expect(within(disabled).getByText("Can't sign in")).toBeInTheDocument()
    expect(within(disabled).queryByRole('button', { name: /Resend|New invite/ })).not.toBeInTheDocument()
  })

  it('keeps the row actions in view at 1280 px: below 2xl the global role sits under the name, not in its own column', async () => {
    mock(apiGet).mockResolvedValue({ items: [row('user-a', 'Avery', 'expired', { globalRole: 'TenantAdmin', lastInvitedAt: '2026-11-10T06:00:00.000Z' })], hasMore: false })
    renderAt('/settings/organization/access')
    await screen.findByText('Avery Example')
    expect(screen.getByRole('columnheader', { name: 'Global role' })).toHaveClass('hidden', '2xl:table-cell')
    const [underName, inColumn] = within(rowOf('Avery Example')).getAllByText('Organization admin')
    expect(underName).toHaveClass('2xl:hidden')
    expect(inColumn.closest('td')).toHaveClass('hidden', '2xl:table-cell')
    expect(within(rowOf('Avery Example')).getByRole('button', { name: 'New invite' })).toBeInTheDocument()
  })

  it('Resend sends one invite, toasts its end date and refetches', async () => {
    mock(apiPost).mockResolvedValue({
      userId: 'user-b',
      accountStatus: 'invited',
      invitation: { invitationId: 'inv-test', userId: 'user-b', kind: 'resent', sentAt: '2026-11-24T06:00:00.000Z', sentBy: 'user-admin', expiresAt: '2026-12-01T06:00:00.000Z' },
    })
    renderAt('/settings/organization/access')
    await screen.findByText('Blake Example')
    fireEvent.click(within(rowOf('Blake Example')).getByRole('button', { name: 'Resend' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Invite sent to Blake Example. It lasts until 15 Mangsir 2083.'))
    expect(apiPost).toHaveBeenCalledTimes(1)
    expect(apiPost).toHaveBeenCalledWith('/users/user-b/invitations', {})
    await waitFor(() => expect(mock(apiGet).mock.calls.length).toBeGreaterThan(1))
  })

  it('maps ACCOUNT_ALREADY_ACTIVE to plain words', async () => {
    mock(apiPost).mockRejectedValue(conflict('ACCOUNT_ALREADY_ACTIVE'))
    renderAt('/settings/organization/access')
    await screen.findByText('Blake Example')
    fireEvent.click(within(rowOf('Blake Example')).getByRole('button', { name: 'Resend' }))
    await waitFor(() => expect(toast.warning).toHaveBeenCalledWith('Blake has already signed in, so there is no invite to resend.'))
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('maps ACCOUNT_DISABLED to plain words', async () => {
    mock(apiPost).mockRejectedValue(conflict('ACCOUNT_DISABLED'))
    renderAt('/settings/organization/access')
    await screen.findByText('Casey Example')
    fireEvent.click(within(rowOf('Casey Example')).getByRole('button', { name: 'New invite' }))
    await waitFor(() => expect(toast.warning).toHaveBeenCalledWith("Casey's account is disabled. Enable it before sending a new invite."))
    expect(apiPost).toHaveBeenCalledWith('/users/user-c/invitations', {})
  })

  it('puts Invite a person in the page header row above the band, so the toolbar keeps to one row', async () => {
    renderAt('/settings/organization/access')
    await screen.findByText('Avery Example')
    const invite = screen.getByRole('button', { name: 'Invite a person' })
    const band = screen.getByRole('region', { name: 'Accounts at a glance' })
    const search = screen.getByRole('searchbox', { name: 'Search people' })
    const view = screen.getByRole('group', { name: 'View' })
    const exportCsv = screen.getByRole('button', { name: 'Export as CSV' })
    expect(invite.compareDocumentPosition(band) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(search.closest('div')?.contains(invite)).toBe(false)
    expect(exportCsv).toHaveAttribute('title', 'Export as CSV')
    expect(view.compareDocumentPosition(exportCsv) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('shows the school-role filter from the Roles page as a pill that clears it', async () => {
    renderAt('/settings/organization/access?schoolRole=Teacher')
    await screen.findByText('Avery Example')
    expect(apiGet).toHaveBeenCalledWith('/users', { limit: 100, role: 'Teacher' })
    expect(screen.getByRole('button', { name: /School role/ })).toBeInTheDocument()
  })

  it('drops URL values outside the allowed sets before GET /users, and the pills say All', async () => {
    renderAt('/settings/organization/access?account=bogus&role=Owner&view=grid')
    await screen.findByText('Avery Example')
    expect(mock(apiGet).mock.calls).toEqual([['/users', { limit: 100 }]])
    expect(screen.getByRole('button', { name: 'Account: All' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Role: All' })).toBeInTheDocument()
    expect(screen.getByRole('table')).toBeInTheDocument()
  })

  it("drops a school that is not one of the tenant's schools, from the request and the URL", async () => {
    const router = renderAt('/settings/organization/access?school=school-gone&view=cards')
    await screen.findByText('Avery Example')
    expect(mock(apiGet).mock.calls.every(([, params]) => !('schoolId' in params))).toBe(true)
    await waitFor(() => expect(router.state.location.search).toEqual({ view: 'cards' }))
    expect(screen.getByRole('button', { name: 'School: All' })).toBeInTheDocument()
  })

  it('cuts a long search to what the server accepts, and the box takes no more', async () => {
    renderAt(`/settings/organization/access?q=${'a'.repeat(300)}`)
    await screen.findByText('Avery Example')
    expect(apiGet).toHaveBeenCalledWith('/users', { limit: 100, search: 'a'.repeat(100) })
    expect(screen.getByRole('searchbox', { name: 'Search people' })).toHaveAttribute('maxLength', '100')
  })

  it('asks to check the filters when the server refuses them, and Clear filters drops them', async () => {
    const invalid = Object.assign(new Error('Request failed with status code 400'), {
      response: {
        status: 400,
        data: {
          statusCode: 400,
          errorCode: 'BAD_REQUEST',
          message: 'Validation failed',
          errors: [{ path: ['search'], message: 'String must contain at most 100 character(s)', code: 'too_big' }],
          details: { validationErrors: [{ path: 'search', message: 'String must contain at most 100 character(s)', code: 'too_big' }] },
          timestamp: '2026-11-24T06:00:00.000Z',
          requestId: 'req-test',
          path: '/users',
        },
      },
    })
    mock(apiGet).mockImplementation((_url: string, params: Record<string, unknown>) =>
      params.search ? Promise.reject(invalid) : Promise.resolve({ items: ROWS, hasMore: false }),
    )
    const router = renderAt('/settings/organization/access?q=casey')
    await screen.findByText("Check the filters — one of them isn't valid.")
    expect(screen.queryByText("We couldn't load people just now. Nothing was changed.")).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    await waitFor(() => expect(router.state.location.search).toEqual({}))
    await screen.findByText('Avery Example')
  })

  it('shows the same people as cards, and remembers the view in the URL', async () => {
    const router = renderAt('/settings/organization/access')
    await screen.findByText('Avery Example')
    fireEvent.click(screen.getByRole('button', { name: 'Cards' }))
    await waitFor(() => expect(router.state.location.search).toEqual({ view: 'cards' }))
    const cards = screen.getByRole('list', { name: 'People' })
    expect(within(cards).getAllByRole('listitem')).toHaveLength(4)
    expect(within(cards).getByText('Sent 7 Mangsir · lasts 7 days')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })
})
