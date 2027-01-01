/**
 * Users & Access page (/settings/organization/access), mocked at the apiGet/apiPost
 * boundary with the real wire envelope: the account presets count a
 * complete list, the URL filters reach GET /users, each account shows its badge and
 * note, and Resend / New invite toast success or the plain-words refusal.
 */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { act, render, screen, within, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Outlet, RouterProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { initI18n } from '@edforge/i18n'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { resetViewport, setDesktop, setPhone } from '../../../../../../test-utils/phone'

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

let queryClient: QueryClient

function renderAt(url: string) {
  const rootRoute = createRootRoute({ component: Outlet })
  const accessRoute = createRoute({ getParentRoute: () => rootRoute, path: '/settings/organization/access', component: UsersAccessPage, validateSearch: validateAccessSearch })
  const router = createRouter({ routeTree: rootRoute.addChildren([accessRoute]), history: createMemoryHistory({ initialEntries: [url] }) })
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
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
  broadcastSchoolChange('school-hill', 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat', enableDualDateDisplay: true, dateFormat: 'DD/MM/YYYY' })
  mock(apiGet).mockResolvedValue({ items: ROWS, hasMore: false })
})

afterEach(() => {
  resetSchoolContext()
  resetViewport()
})

describe('Users & Access page', () => {
  it('a school Principal gets only the Activity tab: no People or Roles tab, and the user list is never read', async () => {
    viewer.user = principal
    mock(apiGet).mockResolvedValue({ items: [], hasMore: false })
    renderAt('/settings/organization/access')
    await screen.findByRole('tab', { name: 'Activity' })
    expect(screen.queryByRole('tab', { name: 'People' })).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Roles' })).not.toBeInTheDocument()
    expect(mock(apiGet).mock.calls.some(([url]) => String(url).startsWith('/users'))).toBe(false)
  })

  it('a school role link lists only the people who hold that role, even when the server answers everyone (#1194)', async () => {
    mock(apiGet).mockResolvedValue({
      items: [row('user-p', 'Pema', 'active', { schoolRoles: [{ schoolId: 'school-hill', roles: ['Principal'] }] }), ...ROWS],
      hasMore: false,
    })
    renderAt('/settings/organization/access?tab=people&schoolRole=Principal')
    await screen.findByText(/Pema/)
    expect(screen.queryByText(/Avery/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Casey/)).not.toBeInTheDocument()
  })

  it('counts a complete list on the account presets, with no totals band or count of who is online', async () => {
    renderAt('/settings/organization/access')
    for (const name of [/^All\s*4$/, /^Active\s*1$/, /^Invited\s*1$/]) expect(await screen.findByRole('button', { name })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Accounts at a glance' })).not.toBeInTheDocument()
    expect(screen.queryByText('Online now')).not.toBeInTheDocument()
    // The count's read (100 a page) and the list's first server page (25 rows, S8-09), side by side.
    expect(mock(apiGet).mock.calls).toEqual(expect.arrayContaining([['/users', { limit: 100 }], ['/users', { limit: 25 }]]))
    expect(mock(apiGet).mock.calls.filter(([u]) => u === '/users')).toHaveLength(2)
    expect(screen.queryByText('Showing 4 people')).not.toBeInTheDocument()
  })

  it('shows no totals while more people are still on the server, and pages the list by cursor', async () => {
    mock(apiGet).mockImplementation((_url: string, params: { cursor?: string }) =>
      Promise.resolve(params.cursor === 'page-5' ? { items: [], hasMore: true, lastEvaluatedKey: 'page-6' } : { items: [ROWS[0]], hasMore: true, lastEvaluatedKey: params.cursor ? `page-${Number(params.cursor.slice(5)) + 1}` : 'page-2' }),
    )
    renderAt('/settings/organization/access')
    // Five pages of counting, and one list page.
    await waitFor(() => expect(mock(apiGet).mock.calls.filter(([, p]) => p.limit === 100)).toHaveLength(5))
    expect(mock(apiGet).mock.calls.filter(([, p]) => p.limit === 25)).toEqual([['/users', { limit: 25 }]])
    // No partial totals.
    expect(screen.queryByRole('button', { name: /^All\s*\d/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Previous/ })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: /Next/ }))
    await waitFor(() => expect(apiGet).toHaveBeenCalledWith('/users', { limit: 25, cursor: 'page-2' }))
    expect(await screen.findByText('Page 2')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: /Previous/ })).toBeEnabled())
  })

  it('sends the URL filters to GET /users', async () => {
    mock(apiGet).mockImplementation((_url: string, params: Record<string, unknown>) =>
      Promise.resolve(params.accountStatus ? { items: [ROWS[2]], hasMore: false } : { items: ROWS, hasMore: false }),
    )
    renderAt('/settings/organization/access?q=casey&account=expired&role=StandardUser&school=school-hill')
    await screen.findByText('Casey Example')
    expect(apiGet).toHaveBeenCalledWith('/users', { limit: 25, search: 'casey', accountStatus: 'expired', globalRole: 'TenantUser', schoolId: 'school-hill' })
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
    setDesktop()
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
    expect(within(invited).getByText(/Invited \d+ days? ago/)).toBeInTheDocument()
    expect(within(invited).getByRole('button', { name: 'Resend' })).toBeInTheDocument()

    const expired = rowOf('Casey Example')
    expect(within(expired).getAllByText('Invite expired').length).toBeGreaterThanOrEqual(1)
    expect(within(expired).getByText('Lapsed 1 Mangsir')).toBeInTheDocument()
    expect(within(expired).getByRole('button', { name: 'New invite' })).toBeInTheDocument()

    const disabled = rowOf('Drew Example')
    expect(within(disabled).getByText('Disabled')).toBeInTheDocument()
    expect(within(disabled).getByText("Can't sign in")).toBeInTheDocument()
    expect(within(disabled).queryByRole('button', { name: /Resend|New invite/ })).not.toBeInTheDocument()
  })

  it('gives each row one action at most: Resend or New invite while waiting, the rest in the quick look (DT-6)', async () => {
    renderAt('/settings/organization/access')
    await screen.findByText('Avery Example')
    expect(screen.queryByRole('button', { name: /More actions/ })).not.toBeInTheDocument()
    for (const name of ['Avery Example', 'Blake Example', 'Casey Example', 'Drew Example']) {
      expect(within(rowOf(name)).queryAllByRole('button').length).toBeLessThanOrEqual(1)
    }
    expect(screen.getByRole('columnheader', { name: 'Actions' })).toBeInTheDocument()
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

  it('puts Invite a person in the page header row above the table, and export in the toolbar\'s More', async () => {
    renderAt('/settings/organization/access')
    await screen.findByText('Avery Example')
    const invite = screen.getByRole('button', { name: 'Invite a person' })
    const search = screen.getByRole('searchbox', { name: 'Search people' })
    const view = screen.getByRole('radiogroup', { name: 'View' })
    const more = screen.getByRole('button', { name: 'More' })
    expect(invite.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(search.closest('[data-table-toolbar]')?.contains(invite)).toBe(false)
    expect(view.compareDocumentPosition(more) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(more)
    expect(screen.getByRole('menuitem', { name: 'Export as CSV' })).toBeInTheDocument()
  })

  it('shows the school-role filter from the Roles page as a pill that clears it', async () => {
    renderAt('/settings/organization/access?schoolRole=Teacher')
    await screen.findByText('Avery Example')
    expect(apiGet).toHaveBeenCalledWith('/users', { limit: 25, role: 'Teacher' })
    expect(screen.getByRole('button', { name: /School role/ })).toBeInTheDocument()
  })

  it('drops URL values outside the allowed sets before GET /users, and the presets and pills say All', async () => {
    renderAt('/settings/organization/access?account=bogus&role=Owner&view=grid')
    await screen.findByText('Avery Example')
    expect(mock(apiGet).mock.calls).toEqual(expect.arrayContaining([['/users', { limit: 100 }], ['/users', { limit: 25 }]]))
    expect(mock(apiGet).mock.calls.filter(([u]) => u === '/users')).toHaveLength(2)
    expect(screen.getByRole('group', { name: 'Show' })).toContainElement(screen.getByRole('button', { name: /^All/, pressed: true }))
    expect(screen.getByRole('button', { name: 'Role: All' })).toBeInTheDocument()
    expect(screen.getByRole('grid', { name: 'People' })).toBeInTheDocument()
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
    expect(apiGet).toHaveBeenCalledWith('/users', { limit: 25, search: 'a'.repeat(100) })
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
    fireEvent.click(screen.getByRole('radio', { name: 'Cards' }))
    await waitFor(() => expect(router.state.location.search).toEqual({ view: 'cards' }))
    const cards = screen.getByRole('list', { name: 'People' })
    expect(within(cards).getAllByRole('listitem')).toHaveLength(4)
    expect(within(cards).getByText('Sent 7 Mangsir · lasts 7 days')).toBeInTheDocument()
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()
  })

  describe('the phone list, loaded as its end comes near (SC-17)', () => {
    let nearEnd: () => Promise<void>
    beforeEach(() => {
      setPhone()
      let seen: IntersectionObserverCallback | undefined
      vi.stubGlobal(
        'IntersectionObserver',
        class {
          constructor(cb: IntersectionObserverCallback) {
            seen = cb
          }
          observe() {}
          disconnect() {}
          unobserve() {}
          takeRecords() {
            return []
          }
        },
      )
      nearEnd = async () => act(async () => seen?.([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver))
    })
    afterEach(() => vi.unstubAllGlobals())

    /** Everyone for the counts (100 a read); the list itself one person a page. */
    const pages = (second: () => Promise<unknown>) =>
      mock(apiGet).mockImplementation((_url: string, params: { cursor?: string; limit: number }) =>
        params.limit === 100
          ? Promise.resolve({ items: ROWS, hasMore: false })
          : params.cursor
            ? second()
            : Promise.resolve({ items: [ROWS[0]], hasMore: true, lastEvaluatedKey: 'page-2' }),
      )

    it('keeps the rows and adds the next ones, with no button, page size or Previous', async () => {
      pages(() => Promise.resolve({ items: [ROWS[1]], hasMore: false }))
      renderAt('/settings/organization/access')
      expect(await screen.findByText('1 of 4')).toBeInTheDocument()
      expect(screen.queryByText('Rows per page')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /Previous|Show \d+ more/ })).not.toBeInTheDocument()
      await nearEnd()
      expect(await screen.findByText('Blake Example')).toBeInTheDocument()
      expect(screen.getByText('Avery Example')).toBeInTheDocument()
      expect(screen.getByText('2 of 4')).toBeInTheDocument()
    })

    it('counts the people under the pressed preset, not everyone, and gives no count under a search', async () => {
      mock(apiGet).mockImplementation((_url: string, params: { status?: string; limit: number }) =>
        Promise.resolve({ items: params.limit === 100 ? ROWS : [ROWS[0]], hasMore: false }),
      )
      const router = renderAt('/settings/organization/access?account=active')
      expect(await screen.findByText('1 of 1')).toBeInTheDocument()
      await act(async () => void router.navigate({ to: '/settings/organization/access', search: { q: 'avery' } } as never))
      await waitFor(() => expect(screen.queryByText(/^\d+ of \d+$/)).not.toBeInTheDocument())
    })

    it('says at the end of the list that the next people did not load, and tries that page again', async () => {
      let fail = true
      pages(() => (fail ? Promise.reject(new Error('down')) : Promise.resolve({ items: [ROWS[1]], hasMore: false })))
      renderAt('/settings/organization/access')
      const avery = await screen.findByText('Avery Example')
      await nearEnd()
      const notice = await screen.findByText("We couldn't load people just now. Nothing was changed.")
      expect(avery.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      fail = false
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
      expect(await screen.findByText('Blake Example')).toBeInTheDocument()
      expect(screen.getByText('Avery Example')).toBeInTheDocument()
      expect(screen.queryByText("We couldn't load people just now. Nothing was changed.")).not.toBeInTheDocument()
    })

    it('never asks for the next people while the list is being read again, which would cancel the refresh', async () => {
      pages(() => Promise.resolve({ items: [ROWS[1]], hasMore: false }))
      renderAt('/settings/organization/access')
      await screen.findByText('1 of 4')
      let answer: (v: unknown) => void = () => {}
      const nextReads = () => mock(apiGet).mock.calls.filter(([, params]) => (params as { cursor?: string })?.cursor).length
      mock(apiGet).mockImplementation((_url: string, params?: { limit?: number }) =>
        params?.limit === 25 ? new Promise((resolve) => (answer = resolve)) : Promise.resolve({ items: ROWS, hasMore: false }),
      )
      act(() => void queryClient.invalidateQueries())
      await nearEnd()
      expect(nextReads()).toBe(0)
      await act(async () => answer({ items: [ROWS[2]], hasMore: true, lastEvaluatedKey: 'page-2' }))
      expect(await screen.findByText('Casey Example')).toBeInTheDocument()
    })

    it('reads on past an empty page before it says no one matches', async () => {
      mock(apiGet).mockImplementation((_url: string, params: { cursor?: string; limit: number }) =>
        Promise.resolve(params.limit === 100 || params.cursor ? { items: [ROWS[1]], hasMore: false } : { items: [], hasMore: true, lastEvaluatedKey: 'page-2' }),
      )
      renderAt('/settings/organization/access?q=blake')
      expect(await screen.findByText('Blake Example')).toBeInTheDocument()
    })
  })

  it('gives a phone list rows with three fields, never a table or a view switch (DT-5)', async () => {
    setPhone()
    try {
      renderAt('/settings/organization/access?view=cards')
      const rows = await screen.findByRole('list', { name: 'People' })
      expect(within(rows).getAllByRole('listitem')).toHaveLength(4)
      expect(within(rows).getByRole('button', { name: /Blake Example\s*Invited/ })).toBeInTheDocument()
      expect(screen.queryByRole('grid')).not.toBeInTheDocument()
      expect(screen.queryByRole('radiogroup', { name: 'View' })).not.toBeInTheDocument()
      expect(screen.getByRole('heading', { level: 1 })).toHaveClass('sr-only')
    } finally {
      resetViewport()
    }
  })

  it('reads 50 or 100 a page from the URL, and a new size starts again at page 1 (S8-09)', async () => {
    const router = renderAt('/settings/organization/access?size=50')
    await screen.findByText('Avery Example')
    expect(apiGet).toHaveBeenCalledWith('/users', { limit: 50 })
    fireEvent.change(screen.getByRole('combobox', { name: 'Rows per page' }), { target: { value: '100' } })
    await waitFor(() => expect(router.state.location.search).toMatchObject({ size: 100 }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Rows per page' }), { target: { value: '25' } })
    await waitFor(() => expect(router.state.location.search).not.toHaveProperty('size'))
  })
})
