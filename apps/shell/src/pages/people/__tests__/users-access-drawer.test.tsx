/**
 * The Users & Access person drawer (/settings/organization/access?person=<id>), mocked at
 * the apiGet/apiPost/apiPatch/apiDelete boundary with the real wire envelope:
 * opening and closing, the access card and its school-role writes, the
 * refusals in plain words, invitations, devices, the timeline's paging and
 * Disable account.
 */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { resetViewport, setDesktop } from '../../../../../../test-utils/phone'
import { render, screen, within, fireEvent, waitFor } from '@testing-library/react'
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
import { apiDelete, apiGet, apiPatch, apiPost } from '../../../lib/api'
import { validateAccessSearch } from '../../../lib/users-access'
import UsersAccessPage from '../access'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>
const quiet = { meta: { gracefulDegradation: true } }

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

const ROWS = [
  row('user-a', 'Avery', 'active', { lastLoginAt: '2026-11-24T06:00:00.000Z' }),
  row('user-b', 'Blake', 'invited', { lastInvitedAt: '2026-11-23T06:00:00.000Z', schoolRoles: [] }),
  row('user-d', 'Drew', 'disabled'),
  row('user-admin', 'Asha', 'active', { lastName: 'Admin', globalRole: 'TenantAdmin', schoolRoles: [] }),
]

const ROLES = {
  userId: 'user-a',
  globalRole: 'TenantUser',
  schoolRoles: [{ userId: 'user-a', schoolId: 'school-hill', role: 'Teacher', roles: ['Teacher'], isActive: true, assignedAt: '2026-11-16T06:00:00.000Z', assignedBy: 'user-admin' }],
}

const SESSIONS = {
  sessions: [
    { sessionId: 's1', userId: 'user-a', status: 'active', createdAt: '2026-11-24T06:00:00.000Z', expiresAt: '2030-01-01T00:00:00.000Z', deviceInfo: { deviceType: 'desktop', browser: 'Chrome', os: 'Windows' } },
    { sessionId: 's2', userId: 'user-a', status: 'active', createdAt: '2026-11-23T06:00:00.000Z', expiresAt: '2030-01-01T00:00:00.000Z', deviceInfo: { deviceType: 'mobile' } },
    { sessionId: 's3', userId: 'user-a', status: 'revoked', createdAt: '2026-11-01T06:00:00.000Z', expiresAt: '2030-01-01T00:00:00.000Z' },
  ],
  total: 3,
}

const TIMELINE_1 = {
  items: [
    { kind: 'sign_in', entryId: 'e1', occurredAt: '2026-11-24T06:00:00.000Z', outcome: 'success', browser: 'Chrome', os: 'Windows' },
    {
      kind: 'audit',
      entryId: 'e2',
      occurredAt: '2026-11-16T06:00:00.000Z',
      actorName: 'Asha Admin',
      event: {
        auditId: 'a2',
        occurredAt: '2026-11-16T06:00:00.000Z',
        action: 'ROLE_ASSIGNED',
        actor: { userId: 'user-admin', kind: 'user' },
        target: { type: 'ROLE_ASSIGNMENT', id: 'USER#user-a#ROLE#school-hill' },
        subject: { userId: 'user-a', schoolId: 'school-hill' },
        after: { role: 'Teacher', roles: ['Teacher'], isActive: true },
      },
    },
  ],
  hasMore: true,
  lastEvaluatedKey: 'cursor-2',
}

const TIMELINE_2 = {
  items: [
    {
      kind: 'invitation',
      entryId: 'e3',
      occurredAt: '2026-11-15T06:00:00.000Z',
      invitation: { invitationId: 'inv-1', userId: 'user-a', kind: 'created', sentAt: '2026-11-15T06:00:00.000Z', sentBy: 'user-admin', expiresAt: '2026-11-22T06:00:00.000Z' },
      sentByName: 'Asha Admin',
    },
  ],
  hasMore: false,
}

function refused(status: number, code: string, path: string, extra: Record<string, unknown> = {}) {
  return Object.assign(new Error(`Request failed with status code ${status}`), {
    response: {
      status,
      data: { statusCode: status, errorCode: status === 403 ? 'FORBIDDEN' : status === 404 ? 'NOT_FOUND' : 'CONFLICT', code, message: 'refused', timestamp: '2026-11-24T06:00:00.000Z', requestId: 'req-test', path, ...extra },
    },
  })
}

let routes: Record<string, (params?: Record<string, unknown>) => unknown>

function serve() {
  routes = {
    '/users': () => ({ items: ROWS, hasMore: false }),
    ...Object.fromEntries(ROWS.map((r) => [`/users/${r.userId}`, () => r])),
    '/users/user-a/roles': () => ROLES,
    '/users/user-a/invitations': () => ({ items: [TIMELINE_2.items[0].invitation] }),
    '/sessions/user/user-a': () => SESSIONS,
    '/users/user-a/timeline': (params) => (params?.cursor === 'cursor-2' ? TIMELINE_2 : TIMELINE_1),
  }
  mock(apiGet).mockImplementation(async (url: string, params?: Record<string, unknown>) => {
    const route = routes[url]
    if (route) return route(params)
    if (url.endsWith('/roles')) return { userId: 'x', globalRole: 'TenantUser', schoolRoles: [] }
    if (url.endsWith('/invitations')) return { items: [] }
    if (url.endsWith('/timeline')) return { items: [], hasMore: false }
    if (url.startsWith('/sessions/user/')) return { sessions: [], total: 0 }
    throw new Error(`unexpected GET ${url}`)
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

const panel = () => screen.findByRole('complementary', { name: 'Person details' })
async function drawer() {
  const found = await panel()
  await within(found).findByRole('heading', { level: 2 })
  return found
}
const block = (container: HTMLElement, title: string) => within(container).getByRole('heading', { name: title }).closest('section') as HTMLElement

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  broadcastSchoolChange('school-hill', 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat', enableDualDateDisplay: true, dateFormat: 'DD/MM/YYYY' })
  serve()
  mock(apiPost).mockResolvedValue({})
  mock(apiPatch).mockResolvedValue(ROWS[0])
  mock(apiDelete).mockResolvedValue(undefined)
})

afterEach(() => resetSchoolContext())

describe('Users & Access person drawer', () => {
  it('opens from a row click, keeps the person in the URL, and Esc closes it back to the row', async () => {
    const router = renderAt('/settings/organization/access')
    await screen.findByText('Avery Example')
    fireEvent.click(screen.getByText('Avery Example').closest('tr') as HTMLElement)
    const open = await drawer()
    await waitFor(() => expect(router.state.location.search).toEqual({ person: 'user-a' }))
    const heading = within(open).getByRole('heading', { name: 'Avery Example' })
    const email = within(open).getByText('avery@school.example')
    const badge = within(open).getAllByText('Active')[0]
    const lastIn = within(open).getByText('Last signed in 8 Mangsir 2083 · Nov 24, 2026')
    for (const [before, after] of [[heading, email], [email, badge], [badge, lastIn]]) {
      expect(before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    }
    expect(apiGet).toHaveBeenCalledWith('/users/user-a')

    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Person details' })).not.toBeInTheDocument())
    expect(router.state.location.search).toEqual({})
    await waitFor(() => expect(document.activeElement).toBe(document.querySelector('tr[data-row-id="user-a"]')))
  })

  it('scrolls the panel into view when it opens above the list on a narrow screen', async () => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    try {
      renderAt('/settings/organization/access')
      await screen.findByText('Blake Example')
      fireEvent.click(screen.getByText('Blake Example').closest('tr') as HTMLElement)
      await panel()
      expect(scroll).toHaveBeenCalledWith({ block: 'start', behavior: 'smooth' })
      expect(scroll.mock.contexts[0]).toHaveProperty('id', 'person-drawer')
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView
    }
  })

  it('leaves the page where it is when the panel sits beside the list', async () => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    setDesktop({ width: 1440, height: 900 })
    try {
      renderAt('/settings/organization/access')
      await screen.findByText('Blake Example')
      fireEvent.click(screen.getByText('Blake Example').closest('tr') as HTMLElement)
      await panel()
      expect(scroll).not.toHaveBeenCalled()
    } finally {
      resetViewport()
      delete (Element.prototype as Partial<Element>).scrollIntoView
    }
  })

  it('opens from a card click too', async () => {
    const router = renderAt('/settings/organization/access?view=cards')
    await screen.findByText('Blake Example')
    fireEvent.click(screen.getByText('Blake Example').closest('[role="listitem"]') as HTMLElement)
    await drawer()
    await waitFor(() => expect(router.state.location.search).toEqual({ view: 'cards', person: 'user-b' }))
  })

  it('shows the global role and each school role with since, BS first', async () => {
    renderAt('/settings/organization/access?person=user-a')
    const access = block(await drawer(), 'Access')
    expect(within(access).getByText('Standard user')).toBeInTheDocument()
    expect(await within(access).findByText('Teacher')).toBeInTheDocument()
    expect(within(access).getByText('Hillside School · since 30 Kartik 2083')).toBeInTheDocument()
    expect(apiGet).toHaveBeenCalledWith('/users/user-a/roles')
  })

  it("changes the global role from the access card's Change, with the sign-out notice", async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockResolvedValue({ userId: 'user-a', previousRole: 'TenantUser', newRole: 'TenantAdmin', sessionsRevoked: 1 })
    renderAt('/settings/organization/access?person=user-a')
    const access = block(await drawer(), 'Access')
    await user.click(within(access).getByRole('button', { name: 'Change global role' }))
    const dialog = await screen.findByRole('dialog', { name: "Change Avery Example's global role" })
    expect(within(dialog).getByText('Avery will be signed out on every device and will sign in again with the new access. Unsaved work in an open tab is lost.')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Make organization admin' }))
    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith('/users/user-a/global-role', { globalRole: 'TenantAdmin' }))
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Avery is now an organization admin.', { description: 'They were signed out of 1 device and will sign in again with the new access.' }),
    )
  })

  it("keeps a disabled account's global role as it is", async () => {
    renderAt('/settings/organization/access?person=user-d')
    const access = block(await drawer(), 'Access')
    expect(within(access).getByRole('button', { name: 'Change global role' })).toBeDisabled()
  })

  it('changes a school role and refreshes the person', async () => {
    const user = userEvent.setup()
    renderAt('/settings/organization/access?person=user-a')
    const access = block(await drawer(), 'Access')
    await user.click(await within(access).findByRole('button', { name: 'Change role at Hillside School' }))
    const dialog = await screen.findByRole('dialog', { name: 'Change role at Hillside School' })
    await user.click(within(dialog).getByRole('button', { name: /New role/ }))
    await user.click(screen.getByRole('option', { name: 'Accountant' }))
    await user.click(within(dialog).getByRole('button', { name: 'Change role' }))
    await waitFor(() => expect(apiPost).toHaveBeenCalledWith('/users/user-a/roles/school-hill/change', { newRole: 'Accountant' }, quiet))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Avery Example is now Accountant at Hillside School.'))
    await waitFor(() => expect(mock(apiGet).mock.calls.filter(([u]) => u === '/users/user-a/roles').length).toBeGreaterThan(1))
  })

  it('shows DELEGATION_DENIED in plain words and keeps the dialog open', async () => {
    const user = userEvent.setup()
    mock(apiPost).mockRejectedValue(refused(403, 'DELEGATION_DENIED', '/users/user-a/roles/school-hill/change', { reason: 'TARGET_NOT_JUNIOR' }))
    renderAt('/settings/organization/access?person=user-a')
    const access = block(await drawer(), 'Access')
    await user.click(await within(access).findByRole('button', { name: 'Change role at Hillside School' }))
    const dialog = await screen.findByRole('dialog', { name: 'Change role at Hillside School' })
    await user.click(within(dialog).getByRole('button', { name: /New role/ }))
    await user.click(screen.getByRole('option', { name: 'Accountant' }))
    await user.click(within(dialog).getByRole('button', { name: 'Change role' }))
    expect(await within(dialog).findByText('They hold a role at or above yours at this school, so only an organization admin can change it.')).toBeInTheDocument()
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('ends every role at a school with the reason as the body', async () => {
    const user = userEvent.setup()
    renderAt('/settings/organization/access?person=user-a')
    const access = block(await drawer(), 'Access')
    await user.click(await within(access).findByRole('button', { name: 'End roles at Hillside School' }))
    const dialog = await screen.findByRole('dialog', { name: 'End Teacher at Hillside School' })
    const submit = within(dialog).getByRole('button', { name: 'End role' })
    expect(submit).toBeDisabled()
    await user.type(within(dialog).getByRole('textbox', { name: /Reason/ }), 'Left the school')
    await user.click(submit)
    await waitFor(() => expect(apiDelete).toHaveBeenCalledWith('/users/user-a/roles/school-hill', { ...quiet, data: { reason: 'Left the school' } }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Avery Example's roles at Hillside School ended."))
  })

  it('reloads on VERSION_CONFLICT instead of resubmitting', async () => {
    const user = userEvent.setup()
    mock(apiDelete).mockRejectedValue(refused(409, 'VERSION_CONFLICT', '/users/user-a/roles/school-hill'))
    renderAt('/settings/organization/access?person=user-a')
    const access = block(await drawer(), 'Access')
    await user.click(await within(access).findByRole('button', { name: 'End roles at Hillside School' }))
    const dialog = await screen.findByRole('dialog', { name: 'End Teacher at Hillside School' })
    await user.type(within(dialog).getByRole('textbox', { name: /Reason/ }), 'Left the school')
    await user.click(within(dialog).getByRole('button', { name: 'End role' }))
    await waitFor(() =>
      expect(toast.info).toHaveBeenCalledWith('Someone changed this person a moment ago. We reloaded their details; check and try again.', { id: 'version-conflict' }),
    )
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'End Teacher at Hillside School' })).not.toBeInTheDocument())
    expect(apiDelete).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(mock(apiGet).mock.calls.filter(([u]) => u === '/users/user-a/roles').length).toBeGreaterThan(1))
  })

  it('says when the school roles may not be read', async () => {
    routes['/users/user-a/roles'] = () => {
      throw refused(403, 'ROLE_READ_FORBIDDEN', '/users/user-a/roles')
    }
    renderAt('/settings/organization/access?person=user-a')
    const access = block(await drawer(), 'Access')
    expect(await within(access).findByText("You can't see this person's school roles.")).toBeInTheDocument()
    expect(within(access).queryByRole('button', { name: 'Add a school role' })).not.toBeInTheDocument()
  })

  it('adds a school role', async () => {
    const user = userEvent.setup()
    renderAt('/settings/organization/access?person=user-a')
    const access = block(await drawer(), 'Access')
    await within(access).findByText('Teacher')
    await user.click(within(access).getByRole('button', { name: 'Add a school role' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add a school role' })
    await user.click(within(dialog).getByRole('button', { name: /^Role/ }))
    expect(screen.queryByRole('option', { name: 'Teacher' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('option', { name: 'Nurse' }))
    await user.click(within(dialog).getByRole('button', { name: 'Add role' }))
    await waitFor(() => expect(apiPost).toHaveBeenCalledWith('/users/user-a/roles', { schoolId: 'school-hill', role: 'Nurse' }, quiet))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Avery Example is now Nurse at Hillside School.'))
  })

  it('lists the invites and explains why Resend is off once they have signed in', async () => {
    renderAt('/settings/organization/access?person=user-a')
    const invites = block(await drawer(), 'Invitations')
    expect(within(invites).getByRole('button', { name: 'Resend invite to Avery Example' })).toBeDisabled()
    expect(within(invites).getByText('Avery has already signed in, so there is no invite to resend.')).toBeInTheDocument()
    expect(await within(invites).findByText('Invite sent by Asha Admin')).toBeInTheDocument()
    expect(within(invites).getByText('29 Kartik 2083')).toBeInTheDocument()
    expect(apiGet).toHaveBeenCalledWith('/users/user-a/invitations')
  })

  it('resends an invite to someone still waiting to sign in', async () => {
    mock(apiPost).mockResolvedValue({
      userId: 'user-b',
      accountStatus: 'invited',
      invitation: { invitationId: 'inv-2', userId: 'user-b', kind: 'resent', sentAt: '2026-11-24T06:00:00.000Z', sentBy: 'user-admin', expiresAt: '2026-12-01T06:00:00.000Z' },
    })
    renderAt('/settings/organization/access?person=user-b')
    const invites = block(await drawer(), 'Invitations')
    fireEvent.click(within(invites).getByRole('button', { name: 'Resend invite to Blake Example' }))
    await waitFor(() => expect(apiPost).toHaveBeenCalledWith('/users/user-b/invitations', {}))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Invite sent to Blake Example. It lasts until 15 Mangsir 2083.'))
  })

  it('counts the devices signed in now and signs out everywhere after confirming', async () => {
    const user = userEvent.setup()
    mock(apiPost).mockResolvedValue({ revokedCount: 2 })
    renderAt('/settings/organization/access?person=user-a')
    const devices = block(await drawer(), 'Devices')
    expect(await within(devices).findByText('Signed in on 2 devices')).toBeInTheDocument()
    expect(within(devices).getByText('Chrome on Windows')).toBeInTheDocument()
    expect(within(devices).getByText('Phone')).toBeInTheDocument()
    await user.click(within(devices).getByRole('button', { name: 'Sign out everywhere…' }))
    const dialog = await screen.findByRole('dialog', { name: 'Sign Avery Example out everywhere?' })
    expect(apiPost).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Sign out everywhere' }))
    await waitFor(() => expect(apiPost).toHaveBeenCalledWith('/sessions/user/user-a/revoke-all', {}))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Avery Example was signed out of 2 devices.'))
  })

  it('pages the access timeline with Show older', async () => {
    const user = userEvent.setup()
    renderAt('/settings/organization/access?person=user-a')
    const timeline = block(await drawer(), 'Access timeline')
    expect(await within(timeline).findByText('Signed in on Chrome on Windows')).toBeInTheDocument()
    expect(within(timeline).getByText('Teacher role added at Hillside School by Asha Admin')).toBeInTheDocument()
    expect(apiGet).toHaveBeenCalledWith('/users/user-a/timeline', { limit: 20 })
    await user.click(within(timeline).getByRole('button', { name: 'Show older' }))
    expect(await within(timeline).findByText('Invite sent by Asha Admin')).toBeInTheDocument()
    expect(apiGet).toHaveBeenCalledWith('/users/user-a/timeline', { limit: 20, cursor: 'cursor-2' })
    expect(within(timeline).queryByRole('button', { name: 'Show older' })).not.toBeInTheDocument()
  })

  it('follows an empty page on while the server has older entries', async () => {
    routes['/users/user-a/timeline'] = (params) =>
      params?.cursor === 'cursor-2' ? TIMELINE_2 : { items: [], hasMore: true, lastEvaluatedKey: 'cursor-2' }
    renderAt('/settings/organization/access?person=user-a')
    const timeline = block(await drawer(), 'Access timeline')
    expect(await within(timeline).findByText('Invite sent by Asha Admin')).toBeInTheDocument()
  })

  it('disables the account after confirming', async () => {
    const user = userEvent.setup()
    renderAt('/settings/organization/access?person=user-a')
    const open = await drawer()
    expect(within(open).getByText('Disabling stops the sign-in and ends every session. Records stay.')).toBeInTheDocument()
    await user.click(within(open).getByRole('button', { name: 'Disable account…' }))
    const dialog = await screen.findByRole('dialog', { name: "Disable Avery Example's account?" })
    await user.click(within(dialog).getByRole('button', { name: 'Disable account' }))
    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith('/users/user-a', { status: 'inactive' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Account disabled. Avery Example was signed out everywhere.'))
  })

  it('shows LAST_TENANT_ADMIN in plain words', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockRejectedValue(refused(409, 'LAST_TENANT_ADMIN', '/users/user-a'))
    renderAt('/settings/organization/access?person=user-a')
    const open = await drawer()
    await user.click(within(open).getByRole('button', { name: 'Disable account…' }))
    const dialog = await screen.findByRole('dialog', { name: "Disable Avery Example's account?" })
    await user.click(within(dialog).getByRole('button', { name: 'Disable account' }))
    expect(await within(dialog).findByText('Avery is the only organization admin who can sign in. Make someone else an organization admin first.')).toBeInTheDocument()
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('shows SELF_DEACTIVATION_FORBIDDEN in plain words', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockRejectedValue(refused(409, 'SELF_DEACTIVATION_FORBIDDEN', '/users/user-a'))
    renderAt('/settings/organization/access?person=user-a')
    const open = await drawer()
    await user.click(within(open).getByRole('button', { name: 'Disable account…' }))
    const dialog = await screen.findByRole('dialog', { name: "Disable Avery Example's account?" })
    await user.click(within(dialog).getByRole('button', { name: 'Disable account' }))
    expect(await within(dialog).findByText("You can't disable or demote your own account. Ask another organization admin to do it.")).toBeInTheDocument()
  })

  it('does not offer to disable your own account', async () => {
    renderAt('/settings/organization/access?person=user-admin')
    const open = await drawer()
    expect(within(open).getByRole('button', { name: 'Disable account…' })).toBeDisabled()
    expect(within(open).getByText("You can't disable or demote your own account. Ask another organization admin to do it.")).toBeInTheDocument()
  })

  it('offers Cancel invitation, not Disable, for someone who never signed in (N3)', async () => {
    renderAt('/settings/organization/access?person=user-b')
    const open = await drawer()
    expect(within(open).getByRole('button', { name: 'Cancel invitation…' })).toBeEnabled()
    expect(within(open).queryByRole('button', { name: 'Disable account…' })).not.toBeInTheDocument()
    expect(within(open).getByText("They haven't signed in yet. Cancelling stops their sign-in link.")).toBeInTheDocument()
  })

  it('cancels an invitation by disabling the account, as the dialog says', async () => {
    const user = userEvent.setup()
    mock(apiDelete).mockResolvedValue(undefined)
    renderAt('/settings/organization/access?person=user-b')
    await user.click(within(await drawer()).getByRole('button', { name: 'Cancel invitation…' }))
    const dialog = await screen.findByRole('dialog', { name: "Cancel Blake Example's invitation?" })
    await user.click(within(dialog).getByRole('button', { name: 'Cancel invitation' }))
    await waitFor(() => expect(mock(apiDelete).mock.calls.map(([u]) => u)).toContain('/users/user-b'))
    expect(mock(apiDelete).mock.calls.map(([u]) => u)).not.toContain('/users/user-b?purge=true')
  })

  it('removes a disabled account that never signed in, saying it is for good', async () => {
    const user = userEvent.setup()
    mock(apiDelete).mockResolvedValue(undefined)
    renderAt('/settings/organization/access?person=user-d')
    await user.click(within(await drawer()).getByRole('button', { name: 'Remove account…' }))
    const dialog = await screen.findByRole('dialog', { name: "Remove Drew Example's account?" })
    expect(within(dialog).getByText(/it can't be undone/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Remove account' }))
    await waitFor(() => expect(apiDelete).toHaveBeenCalledWith('/users/user-d?purge=true'))
    // The account is gone, so its panel closes.
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Enable account' })).not.toBeInTheDocument())
  })

  it('says why an account cannot be removed', async () => {
    const user = userEvent.setup()
    mock(apiDelete).mockRejectedValue(refused(409, 'USER_HAS_PORTAL_ACCESS', '/users/user-d'))
    renderAt('/settings/organization/access?person=user-d')
    await user.click(within(await drawer()).getByRole('button', { name: 'Remove account…' }))
    const dialog = await screen.findByRole('dialog', { name: "Remove Drew Example's account?" })
    await user.click(within(dialog).getByRole('button', { name: 'Remove account' }))
    expect(await within(dialog).findByText("This account gives Drew parent or student access, so it can't be removed.")).toBeInTheDocument()
  })

  it("shows no two-step state for another person until the server keeps it (BA1), and no reset control (BA2)", async () => {
    renderAt('/settings/organization/access?person=user-a')
    const open = await drawer()
    expect(open.querySelector('[data-pending-backend]')).toBeNull()
    expect(within(open).queryByText(/backend/i)).not.toBeInTheDocument()
    expect(within(open).queryByRole('button', { name: /lost phone/i })).not.toBeInTheDocument()
  })

  it('sends roles that come from a staff record to People › Staff instead of changing them here', async () => {
    routes['/users/user-a/roles'] = () => ({
      ...ROLES,
      schoolRoles: [
        {
          ...ROLES.schoolRoles[0],
          grants: [{ role: 'Teacher', source: 'staff', sourceId: 'staff-7', grantedBy: 'user-admin', grantedAt: '2026-11-16T06:00:00.000Z' }],
        },
      ],
    })
    renderAt('/settings/organization/access?person=user-a')
    const open = await drawer()
    const link = await within(open).findByRole('link', { name: /in their staff record/ })
    expect(link.getAttribute('href')).toContain('/people/staff/staff-7')
    expect(within(open).queryByRole('button', { name: /^End/ })).not.toBeInTheDocument()
  })

  it('enables a disabled account', async () => {
    renderAt('/settings/organization/access?person=user-d')
    const open = await drawer()
    expect(within(open).getByText('This account is disabled. Enabling it lets them sign in again.')).toBeInTheDocument()
    fireEvent.click(within(open).getByRole('button', { name: 'Enable account' }))
    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith('/users/user-d', { status: 'active' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Account enabled. Drew Example can sign in again.'))
  })

  it('says when the person cannot be found', async () => {
    routes['/users/user-gone'] = () => {
      throw refused(404, 'NOT_FOUND', '/users/user-gone')
    }
    renderAt('/settings/organization/access?person=user-gone')
    const open = await panel()
    expect(await within(open).findByText("We couldn't find this person. They may have been deleted.")).toBeInTheDocument()
    expect(within(open).getByText('Person details')).toBeInTheDocument()
    expect(within(open).queryByText('…')).not.toBeInTheDocument()
  })
})
