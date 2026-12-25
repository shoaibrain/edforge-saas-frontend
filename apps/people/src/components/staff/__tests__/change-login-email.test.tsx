/**
 * Change login email, mocked at the apiGet/apiPatch/apiPost boundary with the
 * real error envelope: the form checks the address and the reason, the
 * confirmation names both addresses, one Idempotency-Key is kept only while
 * a request has had no answer, every refusal reads in place, and a success
 * moves the page to the login's new user id.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'
import type { StaffResponseDto } from '@aibrains/shared-types'

vi.mock('../../../lib/api', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() } }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) => <a href="#edit" className={className} onClick={onClick}>{children}</a>,
}))

import { toast } from 'sonner'
import { apiGet, apiPatch, apiPost } from '../../../lib/api'
import { forgetMovedLogins } from '../../../lib/moved-logins'
import { ChangeLoginEmailDialog } from '../ChangeLoginEmailDialog'
import { loginEmailDrafts } from '../changeLoginEmailDraft'
import { useChangeLoginEmailAction } from '../useChangeLoginEmailAction'
import { GiveLoginDialog } from '../GiveLoginDialog'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>

const STAFF = {
  staffId: 'staff-1',
  userId: 'old-sub',
  firstName: 'Asha',
  lastSurname: 'Rai',
  email: 'asha.rai@pending.edforge.invalid',
  role: 'teacher',
  employmentStatus: 'active',
  accessStatus: 'invited',
} as StaffResponseDto

const RESULT = {
  userId: 'new-sub',
  previousUserId: 'old-sub',
  email: 'asha@school.example',
  accountStatus: 'invited',
  invitation: { invitationId: 'inv-1', userId: 'new-sub', kind: 'email_changed', sentAt: '2026-12-10T06:00:00.000Z', sentBy: 'admin-1', expiresAt: '2026-12-17T06:00:00.000Z' },
}

const PATH = '/staff/staff-1/account'

function refused(status: number, code: string, extra: Record<string, unknown> = {}) {
  return Object.assign(new Error(`Request failed with status code ${status}`), {
    response: {
      status,
      data: { statusCode: status, errorCode: status === 400 ? 'BAD_REQUEST' : 'CONFLICT', code, message: 'refused', timestamp: '2026-12-10T06:00:00.000Z', requestId: 'req-test', path: PATH, ...extra },
    },
  })
}
const noAnswer = () => Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' })

function wrap(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['staff', 'detail', 'staff-1'], STAFF)
  client.setQueryData(['user', 'old-sub', 'security'], { lastLoginAt: null })
  client.setQueryData(['staff', 'roles', 'old-sub'], { userId: 'old-sub', roles: [] })
  client.setQueryData(['users', 'detail', 'old-sub', 'timeline'], { items: [] })
  return { client, ...render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>) }
}

const keyOf = (call: unknown[]) => (call[2] as { headers: Record<string, string> }).headers['Idempotency-Key']

async function fillAndConfirm(user: ReturnType<typeof userEvent.setup>, email = ' Asha@School.Example ', reason = '  Placeholder from the import  ') {
  const dialog = await screen.findByRole('dialog', { name: "Change Asha Rai's login email" })
  await user.type(within(dialog).getByLabelText(/New login email/), email)
  await user.type(within(dialog).getByLabelText(/Reason/), reason)
  await user.click(within(dialog).getByRole('button', { name: 'Continue' }))
  return dialog
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  forgetMovedLogins()
  loginEmailDrafts.clear()
  mock(apiGet).mockResolvedValue({})
})

describe('ChangeLoginEmailDialog form', () => {
  it('needs a real, different address and a reason before it confirms', async () => {
    const user = userEvent.setup()
    wrap(<ChangeLoginEmailDialog staff={STAFF} onClose={vi.fn()} />)
    const dialog = await screen.findByRole('dialog', { name: "Change Asha Rai's login email" })
    expect(within(dialog).getByDisplayValue('A placeholder address (no email)')).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Continue' }))
    expect(within(dialog).getByText('Enter the new email address.')).toBeInTheDocument()
    expect(within(dialog).getByText('Say why the email is being changed.')).toBeInTheDocument()

    await user.type(within(dialog).getByLabelText(/New login email/), 'asha@other.invalid')
    await user.type(within(dialog).getByLabelText(/Reason/), '   ')
    expect(within(dialog).getByText("This address can't receive mail. Enter Asha's real email address.")).toBeInTheDocument()
    expect(within(dialog).getByText('Say why the email is being changed.')).toBeInTheDocument()

    await user.clear(within(dialog).getByLabelText(/New login email/))
    await user.type(within(dialog).getByLabelText(/New login email/), 'ASHA.RAI@pending.edforge.invalid')
    expect(within(dialog).getByText("This address can't receive mail. Enter Asha's real email address.")).toBeInTheDocument()
    expect(apiPatch).not.toHaveBeenCalled()
  })

  it('says the address is unchanged when it is the current login email', async () => {
    const user = userEvent.setup()
    wrap(<ChangeLoginEmailDialog staff={{ ...STAFF, email: 'asha@school.example' }} onClose={vi.fn()} />)
    const dialog = await screen.findByRole('dialog', { name: "Change Asha Rai's login email" })
    await user.type(within(dialog).getByLabelText(/New login email/), ' ASHA@school.example')
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }))
    expect(within(dialog).getByText('This is already the login email.')).toBeInTheDocument()
  })

  it('names both addresses before anything is sent', async () => {
    const user = userEvent.setup()
    wrap(<ChangeLoginEmailDialog staff={{ ...STAFF, email: 'asha@typo.example' }} onClose={vi.fn()} />)
    const dialog = await fillAndConfirm(user)
    expect(within(dialog).getByText('From: asha@typo.example')).toBeInTheDocument()
    expect(within(dialog).getByText('To: asha@school.example')).toBeInTheDocument()
    expect(apiPatch).not.toHaveBeenCalled()
  })
})

describe('ChangeLoginEmailDialog keyboard and focus', () => {
  it('starts in the new email field; Return moves to the reason, then on to the check', async () => {
    const user = userEvent.setup()
    wrap(<ChangeLoginEmailDialog staff={STAFF} onClose={vi.fn()} />)
    const dialog = await screen.findByRole('dialog', { name: "Change Asha Rai's login email" })
    const emailField = within(dialog).getByLabelText(/New login email/)
    await waitFor(() => expect(emailField).toHaveFocus())
    expect(emailField).toHaveAttribute('enterkeyhint', 'next')
    await user.type(emailField, 'asha@school.example{Enter}')
    expect(within(dialog).getByLabelText(/Reason/)).toHaveFocus()
    await user.type(within(dialog).getByLabelText(/Reason/), 'Placeholder from the import')
    await user.click(emailField)
    await user.keyboard('{Enter}')
    expect(within(dialog).getByText('To: asha@school.example')).toBeInTheDocument()
  })

  it('Return on a bad address shows why and keeps focus there', async () => {
    const user = userEvent.setup()
    wrap(<ChangeLoginEmailDialog staff={STAFF} onClose={vi.fn()} />)
    const dialog = await screen.findByRole('dialog', { name: "Change Asha Rai's login email" })
    await user.type(within(dialog).getByLabelText(/New login email/), 'asha@other.invalid{Enter}')
    expect(within(dialog).getByText("This address can't receive mail. Enter Asha's real email address.")).toBeInTheDocument()
    expect(within(dialog).getByLabelText(/New login email/)).toHaveFocus()
  })

  it('Cmd or Ctrl+Return in the reason moves on; a plain Return is a new line', async () => {
    const user = userEvent.setup()
    wrap(<ChangeLoginEmailDialog staff={STAFF} onClose={vi.fn()} />)
    const dialog = await screen.findByRole('dialog', { name: "Change Asha Rai's login email" })
    await user.type(within(dialog).getByLabelText(/New login email/), 'asha@school.example')
    await user.type(within(dialog).getByLabelText(/Reason/), 'Typo{Enter}at invite')
    expect(within(dialog).getByLabelText(/Reason/)).toHaveValue('Typo\nat invite')
    await user.keyboard('{Control>}{Enter}{/Control}')
    expect(within(dialog).getByText('To: asha@school.example')).toBeInTheDocument()
  })
})

describe('ChangeLoginEmailDialog across a layout change', () => {
  function Host({ staff }: { staff: typeof STAFF }) {
    const action = useChangeLoginEmailAction(staff)
    return <>{action.dialog}</>
  }

  it('reopens with what was typed when the page swaps layouts', async () => {
    const user = userEvent.setup()
    const staff = { ...STAFF, accessStatus: 'invited', employmentStatus: 'active' } as typeof STAFF
    loginEmailDrafts.open('staff-1')
    const first = wrap(<Host staff={staff} />)
    const dialog = await screen.findByRole('dialog', { name: "Change Asha Rai's login email" })
    await user.type(within(dialog).getByLabelText(/New login email/), 'asha@school.example')
    await user.type(within(dialog).getByLabelText(/Reason/), 'Typo at invite')
    first.unmount()

    wrap(<Host staff={staff} />)
    const again = await screen.findByRole('dialog', { name: "Change Asha Rai's login email" })
    expect(within(again).getByLabelText(/New login email/)).toHaveValue('asha@school.example')
    expect(within(again).getByLabelText(/Reason/)).toHaveValue('Typo at invite')
  })

  it('forgets the draft once closed', async () => {
    const user = userEvent.setup()
    const staff = { ...STAFF, accessStatus: 'invited', employmentStatus: 'active' } as typeof STAFF
    loginEmailDrafts.open('staff-1')
    wrap(<Host staff={staff} />)
    const dialog = await screen.findByRole('dialog', { name: "Change Asha Rai's login email" })
    await user.type(within(dialog).getByLabelText(/New login email/), 'asha@school.example')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(loginEmailDrafts.isOpen('staff-1')).toBe(false)
  })
})

describe('ChangeLoginEmailDialog submit', () => {
  it('sends the normalised body with a UUID key, then moves the page to the new user id', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    mock(apiPatch).mockResolvedValue(RESULT)
    const { client } = wrap(<ChangeLoginEmailDialog staff={STAFF} onClose={onClose} />)
    const dialog = await fillAndConfirm(user)
    expect(within(dialog).getByText('From: a placeholder address')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Change login email' }))

    await waitFor(() => expect(onClose).toHaveBeenCalled())
    const call = mock(apiPatch).mock.calls[0]
    expect(call[0]).toBe(PATH)
    expect(call[1]).toEqual({ action: 'change_email', email: 'asha@school.example', reason: 'Placeholder from the import' })
    expect(keyOf(call)).toMatch(/^[0-9a-f-]{36}$/)
    expect(apiPost).not.toHaveBeenCalled()
    expect(toast.success).toHaveBeenCalledWith("Asha Rai's login email was changed", { description: expect.stringContaining('A new invite went to asha@school.example') })

    expect(client.getQueryData<StaffResponseDto>(['staff', 'detail', 'staff-1'])).toMatchObject({ userId: 'new-sub', email: 'asha@school.example', accessStatus: 'invited' })
    expect(client.getQueryData(['user', 'old-sub', 'security'])).toBeUndefined()
    expect(client.getQueryData(['staff', 'roles', 'old-sub'])).toBeUndefined()
    expect(client.getQueryData(['users', 'detail', 'old-sub', 'timeline'])).toBeUndefined()
  })

  it('a staff read that still names the old login after the change gets the new one', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockResolvedValue(RESULT)
    const { client } = wrap(<ChangeLoginEmailDialog staff={STAFF} onClose={vi.fn()} />)
    await user.click(within(await fillAndConfirm(user)).getByRole('button', { name: 'Change login email' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalled())

    const { useStaffDetail } = await import('../../../hooks')
    mock(apiGet).mockResolvedValue(STAFF)
    function Probe() {
      const { data } = useStaffDetail('staff-1', { staleTime: 0, refetchInterval: false })
      return <span data-testid="probe">{data?.userId}</span>
    }
    await client.invalidateQueries({ queryKey: ['staff', 'detail', 'staff-1'] })
    render(<QueryClientProvider client={client}><Probe /></QueryClientProvider>)
    await waitFor(() => expect(apiGet).toHaveBeenCalledWith('/staff/staff-1'))
    await waitFor(() => expect(screen.getByTestId('probe')).toHaveTextContent('new-sub'))
  })

  it('keeps the key after no answer, and takes a new one after a refusal', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockRejectedValueOnce(noAnswer()).mockRejectedValueOnce(refused(409, 'EMAIL_IN_USE')).mockResolvedValueOnce(RESULT)
    wrap(<ChangeLoginEmailDialog staff={STAFF} onClose={vi.fn()} />)
    const dialog = await fillAndConfirm(user)
    const submit = () => user.click(within(dialog).getByRole('button', { name: 'Change login email' }))

    await submit()
    expect(await within(dialog).findByText("Couldn't reach the server. Check the connection and try again.")).toBeInTheDocument()
    await submit()
    expect(await within(dialog).findByText('This email already belongs to someone else. Use an address only Asha uses.')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText(/New login email/), '{Backspace}')
    await user.type(within(dialog).getByLabelText(/New login email/), 'e')
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }))
    await submit()
    await waitFor(() => expect(toast.success).toHaveBeenCalled())

    const keys = mock(apiPatch).mock.calls.map(keyOf)
    expect(keys[1]).toBe(keys[0])
    expect(keys[2]).not.toBe(keys[1])
  })

  it.each([
    [409, 'EMAIL_IN_USE', 'This email already belongs to someone else. Use an address only Asha uses.'],
    [400, 'EMAIL_NOT_DELIVERABLE', "This address can't receive mail. Enter Asha's real email address."],
  ])('a %s %s refusal goes back to the form, on the email field', async (status, code, words) => {
    const user = userEvent.setup()
    mock(apiPatch).mockRejectedValue(refused(status, code))
    wrap(<ChangeLoginEmailDialog staff={STAFF} onClose={vi.fn()} />)
    const dialog = await fillAndConfirm(user)
    await user.click(within(dialog).getByRole('button', { name: 'Change login email' }))
    const emailField = await within(dialog).findByLabelText(/New login email/)
    expect(emailField).toHaveValue('Asha@School.Example')
    expect(emailField).toHaveAccessibleDescription(expect.stringContaining(words))
    await waitFor(() => expect(emailField).toHaveFocus())
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }))
    expect(within(dialog).queryByText('To: asha@school.example')).not.toBeInTheDocument()
    await user.type(emailField, 'x')
    expect(within(dialog).queryByText(words)).not.toBeInTheDocument()
  })

  it('retries once with a fresh key when the earlier attempt under its key failed', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockRejectedValueOnce(refused(409, 'IDEMPOTENCY_KEY_FAILED')).mockResolvedValueOnce(RESULT)
    wrap(<ChangeLoginEmailDialog staff={STAFF} onClose={vi.fn()} />)
    await user.click(within(await fillAndConfirm(user)).getByRole('button', { name: 'Change login email' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalled())
    const keys = mock(apiPatch).mock.calls.map(keyOf)
    expect(keys).toHaveLength(2)
    expect(keys[1]).not.toBe(keys[0])
  })

  it('keeps the key while the first request with it is still running', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockRejectedValueOnce(refused(409, 'IDEMPOTENCY_KEY_IN_PROGRESS')).mockResolvedValueOnce(RESULT)
    wrap(<ChangeLoginEmailDialog staff={STAFF} onClose={vi.fn()} />)
    const dialog = await fillAndConfirm(user)
    await user.click(within(dialog).getByRole('button', { name: 'Change login email' }))
    expect(await within(dialog).findByText("A change to this login's email is still finishing. Try again in a few minutes.")).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Change login email' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalled())
    const keys = mock(apiPatch).mock.calls.map(keyOf)
    expect(keys[1]).toBe(keys[0])
  })

  it.each([
    ['signed_in', "Asha has already signed in, so their login email can't be changed here yet."],
    ['admin_target', "An admin's login email can't be changed here yet."],
    ['self', 'You cannot change your own login email. Ask another admin.'],
    ['portal_link', "This login is also a family or student portal login, so its email can't be changed here yet."],
    ['login_missing', "Asha's login no longer exists. Reload the page; if it stays, contact support."],
  ])('shows the %s refusal in place, keeping the dialog open', async (reason, words) => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    mock(apiPatch).mockRejectedValue(refused(409, 'LOGIN_EMAIL_CHANGE_NOT_AVAILABLE', { reason }))
    wrap(<ChangeLoginEmailDialog staff={STAFF} onClose={onClose} />)
    const dialog = await fillAndConfirm(user)
    await user.click(within(dialog).getByRole('button', { name: 'Change login email' }))
    expect(await within(dialog).findByText(words)).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('a change made meanwhile reloads the record and closes', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    mock(apiPatch).mockRejectedValue(refused(409, 'LOGIN_EMAIL_CHANGE_CONFLICT'))
    wrap(<ChangeLoginEmailDialog staff={STAFF} onClose={onClose} />)
    await user.click(within(await fillAndConfirm(user)).getByRole('button', { name: 'Change login email' }))
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith("Asha's account changed while this was open. It has been reloaded; try again.", { id: 'version-conflict' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('EMAIL_UNCHANGED is a success only when the record now names another login', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    mock(apiPatch).mockRejectedValue(refused(400, 'EMAIL_UNCHANGED'))
    mock(apiGet).mockResolvedValueOnce({ ...STAFF, userId: 'new-sub', email: 'asha@school.example' })
    const { unmount } = wrap(<ChangeLoginEmailDialog staff={STAFF} onClose={onClose} />)
    await user.click(within(await fillAndConfirm(user)).getByRole('button', { name: 'Change login email' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(toast.success).toHaveBeenCalledWith("Asha Rai's login email was changed", { description: 'A new invite is on its way to asha@school.example.' })
    unmount()

    vi.clearAllMocks()
    mock(apiPatch).mockRejectedValue(refused(400, 'EMAIL_UNCHANGED'))
    mock(apiGet).mockResolvedValueOnce(STAFF)
    wrap(<ChangeLoginEmailDialog staff={STAFF} onClose={onClose} />)
    const dialog = await fillAndConfirm(user)
    await user.click(within(dialog).getByRole('button', { name: 'Change login email' }))
    expect(await within(dialog).findByText('This is already the login email.')).toBeInTheDocument()
    expect(toast.success).not.toHaveBeenCalled()
  })
})

describe('GiveLoginDialog with a placeholder email', () => {
  it('blocks Send invite and points to Edit, without showing the placeholder', async () => {
    const user = userEvent.setup()
    wrap(<GiveLoginDialog staff={STAFF} onClose={vi.fn()} delayMs={0} />)
    const dialog = await screen.findByRole('dialog', { name: 'Give Asha a login' })
    expect(dialog).toHaveTextContent("Asha's email is a placeholder, so the invite would reach nobody.")
    expect(within(dialog).getByText('Add their real email first')).toBeInTheDocument()
    expect(within(dialog).queryByDisplayValue('asha.rai@pending.edforge.invalid')).not.toBeInTheDocument()
    expect(within(dialog).queryByText('Invite goes to')).not.toBeInTheDocument()
    expect(within(dialog).queryByText('They will be able to')).not.toBeInTheDocument()
    const send = within(dialog).getByRole('button', { name: 'Send invite' })
    expect(send).toBeDisabled()
    await user.click(send)
    expect(apiPost).not.toHaveBeenCalled()
  })

  it('words a 400 EMAIL_NOT_DELIVERABLE in place', async () => {
    const user = userEvent.setup()
    mock(apiPost).mockRejectedValue(refused(400, 'EMAIL_NOT_DELIVERABLE'))
    wrap(<GiveLoginDialog staff={{ ...STAFF, email: 'asha@school.example' }} onClose={vi.fn()} delayMs={0} />)
    const dialog = await screen.findByRole('dialog', { name: 'Give Asha a login' })
    await user.click(within(dialog).getByRole('button', { name: 'Send invite' }))
    expect(await within(dialog).findByText("Asha's email is a placeholder and can't receive the invite. Enter their real email address first.")).toBeInTheDocument()
  })
})
