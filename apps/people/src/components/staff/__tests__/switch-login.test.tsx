/**
 * Switch login, mocked at the apiGet/apiPatch boundary: every page of accounts
 * is read, the sheet says what changes before it is sent, a disabled login that
 * signed in before needs a second press, and refusals read in plain words.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import type { StaffResponseDto } from '@aibrains/shared-types'

vi.mock('../../../lib/api', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() } }))

import { toast } from 'sonner'
import { apiGet, apiPatch } from '../../../lib/api'
import { RebindLoginDialog } from '../RebindLoginDialog'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>

const STAFF = {
  staffId: 'staff-1',
  userId: 'old-user',
  firstName: 'Asha',
  lastSurname: 'Rai',
  email: 'old@school.example',
  accessStatus: 'disabled',
} as StaffResponseDto

const account = (userId: string, firstName: string, extra: Record<string, unknown> = {}) => ({
  userId,
  firstName,
  lastName: 'Example',
  email: `${userId}@school.example`,
  status: 'active',
  accountStatus: 'active',
  globalRole: 'StandardUser',
  ...extra,
})

function refused(code: string, status = 409) {
  return Object.assign(new Error('Request failed with status code 409'), {
    response: { status, data: { statusCode: status, errorCode: 'CONFLICT', code, message: 'refused', timestamp: '2026-12-10T06:00:00.000Z', requestId: 'req-test', path: '/staff/staff-1/account' } },
  })
}

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const onClose = vi.fn()
  const open = () =>
    render(
      <QueryClientProvider client={client}>
        <RebindLoginDialog staff={STAFF} onClose={onClose} />
      </QueryClientProvider>,
    )
  const view = open()
  /** Cancel, then the Sign-in row again: a new sheet over the same cache. */
  const reopen = () => {
    view.unmount()
    open()
  }
  return { onClose, reopen }
}

async function choose(user: ReturnType<typeof userEvent.setup>, query: string, name: RegExp) {
  await user.type(await screen.findByRole('combobox', { name: 'Account' }), query)
  await user.click(await screen.findByRole('option', { name }))
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

/** What the server answers when the staff record is read. */
let record: () => StaffResponseDto

beforeEach(() => {
  vi.clearAllMocks()
  record = () => STAFF
  mock(apiGet).mockImplementation(async (url: string, params?: Record<string, unknown>) => {
    if (url === '/staff/staff-1') return record()
    return params?.cursor === 'page-2'
      ? { items: [account('user-z', 'Zuri')], hasMore: false }
      : { items: [account('user-a', 'Avery'), account('taken', 'Taylor', { staffId: 'staff-9' })], hasMore: true, lastEvaluatedKey: 'page-2' }
  })
})

describe('Switch login', () => {
  it('finds an account on a later page, says what changes, and asks again for a login that was used', async () => {
    const user = userEvent.setup()
    mock(apiPatch)
      .mockRejectedValueOnce(refused('OLD_LOGIN_ACTIVE'))
      .mockResolvedValueOnce({ staffId: 'staff-1', userId: 'user-z', email: 'user-z@school.example', accessStatus: 'active', outcome: 'rebound' })
    const { onClose } = show()
    expect(screen.getByRole('button', { name: 'Switch login' })).toBeDisabled()

    await choose(user, 'Zuri', /Zuri Example/)
    expect(screen.getByText("Asha Rai's staff email changes to user-z@school.example.")).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Switch login' }))
    expect(await screen.findByRole('button', { name: 'Unlink and switch' })).toBeInTheDocument()
    expect(apiPatch).toHaveBeenLastCalledWith('/staff/staff-1/account', { action: 'rebind_user', targetUserId: 'user-z', confirmUnlinkActive: undefined })

    await user.click(screen.getByRole('button', { name: 'Unlink and switch' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(apiPatch).toHaveBeenLastCalledWith('/staff/staff-1/account', { action: 'rebind_user', targetUserId: 'user-z', confirmUnlinkActive: true })
    expect(toast.success).toHaveBeenCalledWith('Asha now signs in with user-z@school.example')
  })

  it('leaves out accounts on another staff record and shows a refusal in plain words', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockRejectedValue(refused('EMAIL_IS_STUDENT_LOGIN'))
    show()
    await choose(user, 'Example', /Avery Example/)
    await user.click(screen.getByRole('button', { name: 'Switch login' }))
    expect(await screen.findByText("That account is a student's login. Choose another account.")).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show options' }))
    expect(screen.queryByRole('option', { name: /Taylor/ })).not.toBeInTheDocument()
  })

  it('finishes a half-done switch after reopening, and names the login the record holds now', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockRejectedValueOnce(refused('ROLE_SYNC_FAILED', 503))
    show()
    await choose(user, 'Avery', /Avery Example/)
    record = () => ({ ...STAFF, userId: 'user-a', email: 'user-a@school.example', accessStatus: 'active' }) as StaffResponseDto
    await user.click(screen.getByRole('button', { name: 'Switch login' }))
    expect(await screen.findByText(/school access didn't update/)).toBeInTheDocument()
    expect(await screen.findByText(/user-a@school.example is already the login on this record/)).toBeInTheDocument()

    await user.clear(screen.getByRole('combobox', { name: 'Account' }))
    await choose(user, 'Zuri', /Zuri Example/)
    expect(screen.getByText(/^user-a@school.example stops being the login/)).toBeInTheDocument()
  })

  it('says it does not know, when no answer comes back', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockRejectedValue(Object.assign(new Error('Network Error'), { isAxiosError: true, code: 'ERR_NETWORK', config: { method: 'patch' } }))
    show()
    await choose(user, 'Avery', /Avery Example/)
    await user.click(screen.getByRole('button', { name: 'Switch login' }))
    expect(await screen.findByText(/may have been switched/)).toBeInTheDocument()
  })

  it('marks no current login and allows no switch until the record is read again', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockRejectedValue(Object.assign(new Error('Network Error'), { isAxiosError: true, code: 'ERR_NETWORK', config: { method: 'patch' } }))
    const { reopen } = show()
    await choose(user, 'Avery', /Avery Example/)
    record = () => {
      throw Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' })
    }
    await user.click(screen.getByRole('button', { name: 'Switch login' }))
    expect(await screen.findByText(/The staff record didn't load/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Switch login' })).toBeDisabled()
    expect(screen.queryByText('What changes')).not.toBeInTheDocument()

    reopen()
    await choose(user, 'Example', /Avery Example/)
    expect(await screen.findByText(/The staff record didn't load/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Switch login' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Show options' }))
    expect(screen.queryByRole('option', { name: /Current login/ })).not.toBeInTheDocument()
    await user.keyboard('{Escape}')

    record = () => ({ ...STAFF, userId: 'user-a', email: 'user-a@school.example', accessStatus: 'active' }) as StaffResponseDto
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText(/user-a@school.example is already the login on this record/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Switch login' })).toBeEnabled()
  })
})
