/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, type AxiosResponse } from 'axios'
import { toast } from 'sonner'
import { useAcademicsI18n } from '../../../lib/i18n'
import { GiveLoginDialog, type GiveLoginDialogProps } from '../GiveLoginDialog'

const apiPost = vi.fn()
vi.mock('../../../lib/api', () => ({ api: {}, apiGet: vi.fn(), apiPost: (...a: unknown[]) => apiPost(...a), apiPatch: vi.fn(), apiDelete: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn(), warning: vi.fn() } }))

const envelope = (status: number, data: Record<string, unknown>) =>
  new AxiosError('Refused', 'ERR_BAD_REQUEST', undefined, undefined, { status, data: { statusCode: status, timestamp: '2026-11-24T00:00:00Z', path: '/academics/students/stu-1/account', ...data } } as AxiosResponse)

const URL = '/academics/students/stu-1/account?schoolId=sch-1'
const emailBox = () => screen.getByRole('textbox', { name: /^Email for the login/ })
const onClose = vi.fn()

function Harness(props: Omit<GiveLoginDialogProps, 't'>) {
  const { t } = useAcademicsI18n()
  return <GiveLoginDialog {...props} t={t} />
}

function open(email?: string) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <Harness studentId="stu-1" name="Asha Rai" email={email} schoolId="sch-1" onClose={onClose} />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  apiPost.mockReset()
  onClose.mockReset()
  vi.mocked(toast.success).mockReset()
  vi.mocked(toast.info).mockReset()
})

describe('GiveLoginDialog', () => {
  it('gives a login to the email on record and says the invitation went there', async () => {
    apiPost.mockResolvedValue({ studentId: 'stu-1', loginStatus: 'invited' })
    open('asha@example.test')
    expect(emailBox()).toHaveValue('asha@example.test')
    await userEvent.click(screen.getByRole('button', { name: 'Give login' }))
    expect(apiPost).toHaveBeenCalledWith(URL, { email: 'asha@example.test' })
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(toast.success).toHaveBeenCalledWith('Login made for Asha Rai', { description: 'An invitation was emailed to asha@example.test.' })
  })

  it('says an existing account was linked', async () => {
    apiPost.mockResolvedValue({ studentId: 'stu-1', loginStatus: 'linked' })
    open()
    await userEvent.type(emailBox(), 'asha.rai@example.test')
    await userEvent.click(screen.getByRole('button', { name: 'Give login' }))
    expect(apiPost).toHaveBeenCalledWith(URL, { email: 'asha.rai@example.test' })
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Asha Rai's account is linked", { description: 'They sign in with the account they already have.' }))
  })

  it('needs an email when the record has none', async () => {
    open()
    expect(screen.getByText('This student has no email on record. Type the address to send the invitation to.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Give login' })).toBeDisabled()
    await userEvent.type(emailBox(), 'a@example.test')
    expect(screen.getByRole('button', { name: 'Give login' })).toBeEnabled()
  })

  it('an emptied email leaves it to the record; with none there any more, the refusal shows on the field', async () => {
    apiPost.mockRejectedValue(envelope(400, { errorCode: 'BAD_REQUEST', code: 'STUDENT_EMAIL_REQUIRED', message: 'Give an email for the login; the student has no contact email' }))
    open('old@example.test')
    await userEvent.clear(emailBox())
    await userEvent.click(screen.getByRole('button', { name: 'Give login' }))
    expect(apiPost).toHaveBeenCalledWith(URL, {})
    expect(await screen.findByText('This student has no email on record. Type the email for the login.')).toBeInTheDocument()
    expect(emailBox()).toHaveAttribute('aria-invalid', 'true')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('an email another account uses is refused in place', async () => {
    apiPost.mockRejectedValue(envelope(409, { errorCode: 'CONFLICT', code: 'STUDENT_ACCOUNT_CONFLICT', message: 'An account with this email already exists' }))
    open('taken@example.test')
    await userEvent.click(screen.getByRole('button', { name: 'Give login' }))
    expect(await screen.findByText('Another account already uses this email. Use a different email.')).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('a login made meanwhile reloads the student and closes', async () => {
    apiPost.mockRejectedValue(envelope(409, { errorCode: 'CONFLICT', code: 'STUDENT_LOGIN_EXISTS', message: 'This student already has a login' }))
    open('asha@example.test')
    await userEvent.click(screen.getByRole('button', { name: 'Give login' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(toast.info).toHaveBeenCalledWith('This student already has a login. Their record has been reloaded.', { id: 'version-conflict' })
  })
})
