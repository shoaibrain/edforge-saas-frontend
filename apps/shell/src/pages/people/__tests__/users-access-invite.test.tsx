/**
 * Invite a person on Users & Access (/settings/organization/access), mocked at the
 * apiGet/apiPost boundary with the real wire envelope: the dialog and its
 * checks, POST /users with an Idempotency-Key and then the school role, the
 * EMAIL_IN_USE and idempotency refusals, a retry after a lost answer, and a
 * school role that fails after the account exists.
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
import { apiGet, apiPost } from '../../../lib/api'
import { validateAccessSearch } from '../../../lib/users-access'
import UsersAccessPage from '../access'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>
const quiet = { meta: { gracefulDegradation: true } }

const AVERY = {
  userId: 'user-a',
  email: 'avery@school.example',
  firstName: 'Avery',
  lastName: 'Example',
  globalRole: 'TenantUser',
  status: 'pending',
  accountStatus: 'invited',
  lastInvitedAt: '2026-11-23T06:00:00.000Z',
  schoolRoles: [],
  createdAt: '2026-11-23T06:00:00.000Z',
  updatedAt: '2026-11-23T06:00:00.000Z',
}

const CREATED = {
  userId: 'user-new',
  email: 'robin@school.example',
  firstName: 'Robin',
  lastName: 'Example',
  globalRole: 'TenantUser',
  status: 'pending',
  accountStatus: 'invited',
  lastInvitedAt: '2026-11-24T06:00:00.000Z',
  createdAt: '2026-11-24T06:00:00.000Z',
  updatedAt: '2026-11-24T06:00:00.000Z',
}

function refused(status: number, code: string | undefined, extra: Record<string, unknown> = {}) {
  const errorCode = status === 400 ? 'BAD_REQUEST' : status === 403 ? 'FORBIDDEN' : 'CONFLICT'
  return Object.assign(new Error(`Request failed with status code ${status}`), {
    response: {
      status,
      data: { statusCode: status, errorCode, ...(code && { code }), message: 'refused', timestamp: '2026-11-24T06:00:00.000Z', requestId: 'req-test', path: '/users', ...extra },
    },
  })
}

const posts = (url: string) => mock(apiPost).mock.calls.filter(([u]) => u === url)
const keyOf = (call: unknown[]) => (call[2] as { headers: Record<string, string> }).headers['Idempotency-Key']

function serve() {
  mock(apiGet).mockImplementation(async (url: string) => {
    if (url === '/users') return { items: [AVERY], hasMore: false }
    if (url === '/users/user-new') return CREATED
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

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByText('Avery Example')
  await user.click(screen.getByRole('button', { name: 'Invite a person' }))
  return screen.findByRole('dialog', { name: 'Invite a person' })
}

async function fill(user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement, email = 'Robin@School.example') {
  await user.type(within(dialog).getByRole('textbox', { name: 'Email' }), email)
  await user.type(within(dialog).getByRole('textbox', { name: 'First name' }), 'Robin')
  await user.type(within(dialog).getByRole('textbox', { name: 'Last name' }), 'Example')
}

const send = (user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement) => user.click(within(dialog).getByRole('button', { name: 'Send invite' }))

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  broadcastSchoolChange('school-hill', 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat', dateFormat: 'DD/MM/YYYY' })
  serve()
  mock(apiPost).mockImplementation(async (url: string) => (url === '/users' ? CREATED : {}))
})

afterEach(() => resetSchoolContext())

describe('Invite a person', () => {
  it('opens from the header with the intro, both kinds of access explained and no password', async () => {
    const user = userEvent.setup()
    renderAt('/settings/organization/access')
    const dialog = await openDialog(user)
    expect(within(dialog).getByText('They get an email to set their own password. The link lasts 7 days, and you can send a new one from their row.')).toBeInTheDocument()
    const access = within(dialog).getByRole('radiogroup', { name: 'Access' })
    expect(within(access).getByRole('radio', { name: /Standard user/ })).toBeChecked()
    expect(within(access).getByText('Sees only what their school roles allow.')).toBeInTheDocument()
    expect(within(access).getByText('Every school and every setting, including this page.')).toBeInTheDocument()
    expect(within(dialog).queryByLabelText(/password/i)).not.toBeInTheDocument()
    expect(within(dialog).getByRole('combobox', { name: /^School role/ })).toBeDisabled()

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Invite a person' })).not.toBeInTheDocument())
    expect(apiPost).not.toHaveBeenCalled()
  })

  it('checks the email and names before sending anything', async () => {
    const user = userEvent.setup()
    renderAt('/settings/organization/access')
    const dialog = await openDialog(user)
    await user.type(within(dialog).getByRole('textbox', { name: 'Email' }), 'not-an-email')
    await user.type(within(dialog).getByRole('textbox', { name: 'First name' }), 'R')
    await send(user, dialog)
    expect(await within(dialog).findByText('Enter a valid email address.')).toBeInTheDocument()
    expect(within(dialog).getAllByText('Use 2 to 50 characters.')).toHaveLength(2)
    expect(apiPost).not.toHaveBeenCalled()
  })

  it('sends POST /users with an Idempotency-Key, toasts the invite end date and opens the new person', async () => {
    const user = userEvent.setup()
    const router = renderAt('/settings/organization/access')
    const dialog = await openDialog(user)
    await fill(user, dialog)
    await send(user, dialog)
    await waitFor(() => expect(posts('/users')).toHaveLength(1))
    const [call] = posts('/users')
    expect(call[1]).toEqual({ email: 'robin@school.example', firstName: 'Robin', lastName: 'Example', globalRole: 'TenantUser' })
    expect(keyOf(call)).toMatch(/^.{16,64}$/)
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Invite sent to Robin Example. It lasts until 15 Mangsir 2083.'))
    expect(posts('/users/user-new/invitations')).toHaveLength(0)
    expect(apiPost).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(router.state.location.search).toEqual({ person: 'user-new' }))
    expect(screen.queryByRole('dialog', { name: 'Invite a person' })).not.toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Robin Example' })).toBeInTheDocument()
  })

  it('invites an organization admin and gives the school role after the account exists', async () => {
    const user = userEvent.setup()
    renderAt('/settings/organization/access')
    const dialog = await openDialog(user)
    await fill(user, dialog)
    await user.click(within(dialog).getByRole('radio', { name: /Organization admin/ }))
    await user.selectOptions(within(dialog).getByRole('combobox', { name: /^School\b(?! role)/ }), 'Hillside School')
    await user.selectOptions(within(dialog).getByRole('combobox', { name: /^School role/ }), 'Accountant')
    await send(user, dialog)
    await waitFor(() => expect(posts('/users/user-new/roles')).toHaveLength(1))
    expect(posts('/users')[0][1]).toEqual(expect.objectContaining({ globalRole: 'TenantAdmin' }))
    expect(apiPost).toHaveBeenLastCalledWith('/users/user-new/roles', { schoolId: 'school-hill', role: 'Accountant' }, quiet)
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Invite sent to Robin Example. It lasts until 15 Mangsir 2083.'))
  })

  it('asks for the school role once a school is chosen', async () => {
    const user = userEvent.setup()
    renderAt('/settings/organization/access')
    const dialog = await openDialog(user)
    await fill(user, dialog)
    await user.selectOptions(within(dialog).getByRole('combobox', { name: /^School\b(?! role)/ }), 'Hillside School')
    await send(user, dialog)
    expect(await within(dialog).findByText('Choose their role at this school.')).toBeInTheDocument()
    expect(apiPost).not.toHaveBeenCalled()
  })

  it('keeps the person when the school role fails, says so and opens their drawer', async () => {
    const user = userEvent.setup()
    mock(apiPost).mockImplementation(async (url: string) => {
      if (url === '/users') return CREATED
      throw refused(403, 'DELEGATION_DENIED', { reason: 'OVERRIDES_ADMIN_ONLY', path: '/users/user-new/roles' })
    })
    const router = renderAt('/settings/organization/access')
    const dialog = await openDialog(user)
    await fill(user, dialog)
    await user.selectOptions(within(dialog).getByRole('combobox', { name: /^School\b(?! role)/ }), 'Hillside School')
    await user.selectOptions(within(dialog).getByRole('combobox', { name: /^School role/ }), 'Teacher')
    await send(user, dialog)
    await waitFor(() =>
      expect(toast.warning).toHaveBeenCalledWith('Invite sent to Robin Example. It lasts until 15 Mangsir 2083.', {
        description: "Their school role wasn't added. Add it from their details.",
      }),
    )
    expect(toast.success).not.toHaveBeenCalled()
    await waitFor(() => expect(router.state.location.search).toEqual({ person: 'user-new' }))
    expect(screen.queryByRole('dialog', { name: 'Invite a person' })).not.toBeInTheDocument()
  })

  it('shows EMAIL_IN_USE under the email and filters the list to it', async () => {
    const user = userEvent.setup()
    mock(apiPost).mockRejectedValue(refused(409, 'EMAIL_IN_USE'))
    const router = renderAt('/settings/organization/access?account=active')
    await screen.findByText('Avery Example')
    await user.click(screen.getByRole('button', { name: 'Invite a person' }))
    const dialog = await screen.findByRole('dialog', { name: 'Invite a person' })
    await fill(user, dialog, 'Avery@school.example')
    await send(user, dialog)
    expect(await within(dialog).findByText('This email already has an account. Find the person in the list instead.')).toBeInTheDocument()
    expect(within(dialog).getByRole('textbox', { name: 'Email' })).toHaveAttribute('aria-invalid', 'true')
    expect(toast.success).not.toHaveBeenCalled()

    await user.click(within(dialog).getByRole('button', { name: 'Show them in the list' }))
    await waitFor(() => expect(router.state.location.search).toEqual({ q: 'avery@school.example' }))
    expect(screen.queryByRole('dialog', { name: 'Invite a person' })).not.toBeInTheDocument()
    expect(screen.getByRole('searchbox', { name: 'Search people' })).toHaveValue('avery@school.example')
  })

  it('says under the email that a staff record gives the login, with no list to show', async () => {
    const user = userEvent.setup()
    mock(apiPost).mockRejectedValue(refused(409, 'EMAIL_IS_STAFF_RECORD'))
    renderAt('/settings/organization/access?account=active')
    await screen.findByText('Avery Example')
    await user.click(screen.getByRole('button', { name: 'Invite a person' }))
    const dialog = await screen.findByRole('dialog', { name: 'Invite a person' })
    await fill(user, dialog, 'avery@school.example')
    await send(user, dialog)
    expect(await within(dialog).findByText('This email is on a staff record. Open that staff record and choose Give a login.')).toBeInTheDocument()
    expect(within(dialog).getByRole('textbox', { name: 'Email' })).toHaveAttribute('aria-invalid', 'true')
    expect(within(dialog).queryByRole('button', { name: 'Show them in the list' })).not.toBeInTheDocument()
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('stops offering the list once the email is changed', async () => {
    const user = userEvent.setup()
    mock(apiPost).mockRejectedValue(refused(409, 'EMAIL_IN_USE'))
    renderAt('/settings/organization/access')
    const dialog = await openDialog(user)
    await fill(user, dialog)
    await send(user, dialog)
    expect(await within(dialog).findByRole('button', { name: 'Show them in the list' })).toBeInTheDocument()
    await user.type(within(dialog).getByRole('textbox', { name: 'Email' }), 'x')
    expect(within(dialog).queryByRole('button', { name: 'Show them in the list' })).not.toBeInTheDocument()
  })

  it('maps INVALID_IDEMPOTENCY_KEY to plain words', async () => {
    const user = userEvent.setup()
    mock(apiPost).mockRejectedValue(refused(400, 'INVALID_IDEMPOTENCY_KEY'))
    renderAt('/settings/organization/access')
    const dialog = await openDialog(user)
    await fill(user, dialog)
    await send(user, dialog)
    expect(await within(dialog).findByText("The invite couldn't be sent, and nothing was created. Try again.")).toBeInTheDocument()
  })

  it('maps IDEMPOTENCY_KEY_REUSE_WITH_DIFFERENT_BODY to plain words and sends a fresh key next time', async () => {
    const user = userEvent.setup()
    mock(apiPost).mockRejectedValueOnce(refused(409, 'IDEMPOTENCY_KEY_REUSE_WITH_DIFFERENT_BODY'))
    renderAt('/settings/organization/access')
    const dialog = await openDialog(user)
    await fill(user, dialog)
    await send(user, dialog)
    expect(await within(dialog).findByText('This invite was already sent with different details, so nothing new was created. Check the list before you try again.')).toBeInTheDocument()
    await send(user, dialog)
    await waitFor(() => expect(posts('/users')).toHaveLength(2))
    const [first, second] = posts('/users')
    expect(keyOf(second)).not.toBe(keyOf(first))
  })

  it('retries a lost answer with the same key, even from a reopened dialog', async () => {
    const user = userEvent.setup()
    mock(apiPost).mockRejectedValueOnce(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }))
    renderAt('/settings/organization/access')
    let dialog = await openDialog(user)
    await fill(user, dialog)
    await send(user, dialog)
    expect(await within(dialog).findByText("We couldn't send the invite. Try again.")).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Invite a person' })).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Invite a person' }))
    dialog = await screen.findByRole('dialog', { name: 'Invite a person' })
    await fill(user, dialog)
    await send(user, dialog)
    await waitFor(() => expect(toast.success).toHaveBeenCalled())
    const [first, second] = posts('/users')
    expect(keyOf(second)).toBe(keyOf(first))
  })

  it('puts a validation refusal beside its field', async () => {
    const user = userEvent.setup()
    mock(apiPost).mockRejectedValue(refused(400, undefined, { message: 'Validation failed', errors: [{ path: ['lastName'], message: 'String must contain at least 2 character(s)', code: 'too_small' }] }))
    renderAt('/settings/organization/access')
    const dialog = await openDialog(user)
    await fill(user, dialog)
    await send(user, dialog)
    expect(await within(dialog).findByText('Use 2 to 50 characters.')).toBeInTheDocument()
    expect(within(dialog).getByRole('textbox', { name: 'Last name' })).toHaveAttribute('aria-invalid', 'true')
  })
})
