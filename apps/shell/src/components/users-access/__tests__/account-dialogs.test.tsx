/**
 * The account dialogs the person's quick look opens (FS-13 moved them off the
 * row), mocked at the apiPatch/apiDelete boundary with the real wire envelope:
 * the global-role dialog (its copy, the sign-out notice and the toast from
 * `sessionsRevoked`), Disable, Enable and Cancel invitation, and the refusals
 * in place.
 */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { useState } from 'react'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n, useTranslation } from '@edforge/i18n'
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
import { apiDelete, apiPatch } from '../../../lib/api'
import type { Translate } from '../../../lib/users-access'
import { ChangeRoleModal, DeleteAccountDialog, DisableAccountDialog } from '../UserAccountDialogs'
import { useEnableAccount } from '../useAccountWrites'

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

type Row = (typeof ROWS)[number]

function Dialog({ person, item }: { person: Row; item: string }) {
  const { t } = useTranslation('settings')
  const tr = t as unknown as Translate
  const [open, setOpen] = useState(true)
  const { enable } = useEnableAccount(tr)
  const close = () => setOpen(false)
  if (item === 'Enable') return <button type="button" onClick={() => enable(person)}>Enable</button>
  if (!open) return null
  // The service reads the wire's TenantUser as StandardUser.
  if (item === 'Change role') return <ChangeRoleModal user={{ ...person, globalRole: person.globalRole === 'TenantUser' ? 'StandardUser' : 'TenantAdmin' }} t={tr} onClose={close} />
  if (item === 'Disable…') return <DisableAccountDialog person={person} t={tr} onClose={close} />
  return <DeleteAccountDialog person={person} t={tr} onClose={close} />
}

let invalidations = 0
const invalidated = () => invalidations > 0

async function openFor(person: Row, item: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const invalidate = queryClient.invalidateQueries.bind(queryClient)
  queryClient.invalidateQueries = ((...args: Parameters<typeof invalidate>) => {
    invalidations++
    return invalidate(...args)
  }) as typeof queryClient.invalidateQueries
  render(
    <QueryClientProvider client={queryClient}>
      <Dialog person={person} item={item} />
    </QueryClientProvider>,
  )
  if (item === 'Enable') await userEvent.setup().click(screen.getByRole('button', { name: 'Enable' }))
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  invalidations = 0
  broadcastSchoolChange('school-hill', 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat', dateFormat: 'DD/MM/YYYY' })
  mock(apiPatch).mockResolvedValue({ userId: 'user-a', previousRole: 'TenantUser', newRole: 'TenantAdmin', sessionsRevoked: 2 })
  mock(apiDelete).mockResolvedValue(undefined)
})

afterEach(() => resetSchoolContext())

describe('change the global role', () => {
  it('shows the two roles explained, marks the current one, warns about the sign-out and names the action', async () => {
    const user = userEvent.setup()
    await openFor(ROWS[0], 'Change role')
    const dialog = await screen.findByRole('dialog', { name: "Change Avery Example's global role" })
    expect(within(dialog).getByText('School roles stay as they are. Only the global role changes.')).toBeInTheDocument()
    expect(within(dialog).getByRole('radio', { name: /^Standard user · now/ })).not.toBeChecked()
    expect(within(dialog).getByRole('radio', { name: /^Organization admin/ })).toBeChecked()
    expect(within(dialog).getByText('Sees only what their school roles allow.')).toBeInTheDocument()
    expect(within(dialog).getByText('Every school and every setting, including this page.')).toBeInTheDocument()
    expect(within(dialog).getByText('Avery will be signed out on every device and will sign in again with the new access. Unsaved work in an open tab is lost.')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Make organization admin' })).toBeEnabled()

    await user.click(within(dialog).getByRole('radio', { name: /^Standard user/ }))
    expect(within(dialog).getByRole('button', { name: 'Make standard user' })).toBeDisabled()
  })

  it('sends the new role and toasts how many devices were signed out', async () => {
    const user = userEvent.setup()
    await openFor(ROWS[0], 'Change role')
    const dialog = await screen.findByRole('dialog', { name: "Change Avery Example's global role" })
    await user.click(within(dialog).getByRole('button', { name: 'Make organization admin' }))
    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith('/users/user-a/global-role', { globalRole: 'TenantAdmin' }))
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Avery is now an organization admin.', { description: 'They were signed out of 2 devices and will sign in again with the new access.' }),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(invalidated()).toBe(true))
  })

  it('says only the new role when no session was open', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockResolvedValue({ userId: 'user-e', previousRole: 'TenantAdmin', newRole: 'TenantUser', sessionsRevoked: 0 })
    await openFor(ROWS[4], 'Change role')
    const dialog = await screen.findByRole('dialog', { name: "Change Eli Example's global role" })
    await user.click(within(dialog).getByRole('button', { name: 'Make standard user' }))
    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith('/users/user-e/global-role', { globalRole: 'TenantUser' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Eli is now a standard user.'))
  })

  it('shows LAST_TENANT_ADMIN in place and keeps the dialog open', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockRejectedValue(refused(409, 'LAST_TENANT_ADMIN', '/users/user-e/global-role'))
    await openFor(ROWS[4], 'Change role')
    const dialog = await screen.findByRole('dialog', { name: "Change Eli Example's global role" })
    await user.click(within(dialog).getByRole('button', { name: 'Make standard user' }))
    expect(await within(dialog).findByText('Eli is the only organization admin who can sign in. Make someone else an organization admin first.')).toBeInTheDocument()
    expect(toast.success).not.toHaveBeenCalled()
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('reloads the person on VERSION_CONFLICT instead of showing an error', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockRejectedValue(refused(409, 'VERSION_CONFLICT', '/users/user-a/global-role'))
    await openFor(ROWS[0], 'Change role')
    const dialog = await screen.findByRole('dialog', { name: "Change Avery Example's global role" })
    await user.click(within(dialog).getByRole('button', { name: 'Make organization admin' }))
    await waitFor(() =>
      expect(toast.info).toHaveBeenCalledWith('Someone changed this person a moment ago. We reloaded their details; check and try again.', { id: 'version-conflict' }),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(invalidated()).toBe(true))
    expect(apiPatch).toHaveBeenCalledTimes(1)
  })
})

describe('disable, enable and delete', () => {
  it('disables an account after confirming', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockResolvedValue(ROWS[0])
    await openFor(ROWS[0], 'Disable…')
    const dialog = await screen.findByRole('dialog', { name: "Disable Avery Example's account?" })
    expect(apiPatch).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Disable account' }))
    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith('/users/user-a', { status: 'inactive' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Account disabled. Avery Example was signed out everywhere.'))
  })

  it('shows SELF_DEACTIVATION_FORBIDDEN in place', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockRejectedValue(refused(409, 'SELF_DEACTIVATION_FORBIDDEN', '/users/user-a'))
    await openFor(ROWS[0], 'Disable…')
    const dialog = await screen.findByRole('dialog', { name: "Disable Avery Example's account?" })
    await user.click(within(dialog).getByRole('button', { name: 'Disable account' }))
    expect(await within(dialog).findByText("You can't disable or demote your own account. Ask another organization admin to do it.")).toBeInTheDocument()
  })

  it('enables a disabled account straight away', async () => {
    mock(apiPatch).mockResolvedValue(ROWS[3])
    await openFor(ROWS[3], 'Enable')
    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith('/users/user-d', { status: 'active' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Account enabled. Drew Example can sign in again.'))
  })

  it('deletes an account that never signed in after confirming', async () => {
    const user = userEvent.setup()
    await openFor(ROWS[1], 'Cancel invitation…')
    const dialog = await screen.findByRole('dialog', { name: "Cancel Blake Example's invitation?" })
    expect(within(dialog).getByText('Their sign-in link stops working and any school role they hold ends. They stay in the list as disabled, so their history is kept.')).toBeInTheDocument()
    expect(apiDelete).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel invitation' }))
    await waitFor(() => expect(apiDelete).toHaveBeenCalledWith('/users/user-b'))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Blake Example's invitation was cancelled."))
  })

  it('shows a delete refusal in place', async () => {
    const user = userEvent.setup()
    mock(apiDelete).mockRejectedValue(refused(409, 'LAST_TENANT_ADMIN', '/users/user-c'))
    await openFor(ROWS[2], 'Cancel invitation…')
    const dialog = await screen.findByRole('dialog', { name: "Cancel Casey Example's invitation?" })
    await user.click(within(dialog).getByRole('button', { name: 'Cancel invitation' }))
    expect(await within(dialog).findByText('Casey is the only organization admin who can sign in. Make someone else an organization admin first.')).toBeInTheDocument()
    expect(toast.success).not.toHaveBeenCalled()
  })
})
