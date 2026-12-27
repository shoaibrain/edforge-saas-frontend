import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18N_RESOURCES } from '@edforge/i18n/resources'
import type { ReactNode } from 'react'

const navigate = vi.fn()
const forgotPassword = vi.fn()
const confirmForgotPassword = vi.fn()
const toastSuccess = vi.fn()


/** The shipped hint, read from the English locale so the test follows the copy. */
const INVALID_EMAIL = I18N_RESOURCES.en.auth.invalidEmail
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Link: ({ to, children, className }: { to: string; children: ReactNode; className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}))

vi.mock('@edforge/auth', async () => {
  const email = await vi.importActual<Record<string, unknown>>('@edforge/auth/email')
  return {
    ...email,
    forgotPassword: (...args: unknown[]) => forgotPassword(...args),
    confirmForgotPassword: (...args: unknown[]) => confirmForgotPassword(...args),
  }
})

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: unknown) => {
      if (typeof fallback === 'string') return fallback
      const opts = fallback as { defaultValue?: string; [k: string]: unknown } | undefined
      if (!opts?.defaultValue) return key
      return opts.defaultValue.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(opts[name]))
    },
    i18n: { language: 'en' },
  }),
}))

vi.mock('framer-motion', () => ({ useReducedMotion: () => true }))
vi.mock('sonner', () => ({ toast: { success: (...args: unknown[]) => toastSuccess(...args) } }))

// The footer (legal links) has its own tests.
vi.mock('../../auth/AuthFooter', () => ({ AuthFooter: () => null }))
vi.mock('../../auth/sign-in/SchoolTownScene', () => ({
  SchoolTownScene: ({ children }: { children: ReactNode }) => <section>{children}</section>,
}))
vi.mock('../../auth/sign-in/CrayonLogo', () => ({
  CrayonLogo: ({ parts, mode, caption }: { parts: Record<string, boolean>; mode: string; caption: string }) => (
    <div data-testid="crayon-logo" data-base={parts.base} data-mid={parts.mid} data-stem={parts.stem} data-mode={mode}>
      {caption}
    </div>
  ),
}))

import { ForgotPasswordPage, RESEND_COOLDOWN_SECONDS } from '../ForgotPasswordPage'

function cognitoError(name: string) {
  return Object.assign(new Error(name), { name })
}

const GOOD_PASSWORD = 'Str0ng!pass'

beforeEach(() => {
  forgotPassword.mockReset().mockResolvedValue({})
  confirmForgotPassword.mockReset().mockResolvedValue(undefined)
  navigate.mockReset()
  toastSuccess.mockReset()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

async function reachCodeStep(user: ReturnType<typeof userEvent.setup>) {
  render(<ForgotPasswordPage />)
  await user.type(screen.getByLabelText(/^email/i), 'asha@school.example')
  await user.click(screen.getByRole('button', { name: 'Send code' }))
  await screen.findByRole('heading', { name: 'Enter verification code' })
}

async function fillReset(user: ReturnType<typeof userEvent.setup>, code = '123456', password = GOOD_PASSWORD) {
  await user.type(screen.getByLabelText(/verification code/i), code)
  await user.type(screen.getByLabelText(/^new password/i), password)
  await user.type(screen.getByLabelText(/^confirm password/i), password)
}

describe('ForgotPasswordPage — email step', () => {
  it('rejects an address without a real domain before asking Cognito for a code', async () => {
    const user = userEvent.setup()
    render(<ForgotPasswordPage />)
    await user.type(screen.getByLabelText(/^email/i), 'asha@school')
    await user.click(screen.getByRole('button', { name: 'Send code' }))
    expect(await screen.findByText(INVALID_EMAIL)).toBeInTheDocument()
    expect(screen.getByLabelText(/^email/i)).toHaveAttribute('aria-invalid', 'true')
    expect(forgotPassword).not.toHaveBeenCalled()
  })

  it('asks for an email when submitted empty', async () => {
    const user = userEvent.setup()
    render(<ForgotPasswordPage />)
    await user.click(screen.getByRole('button', { name: 'Send code' }))
    expect(await screen.findByText('Enter your email address.')).toBeInTheDocument()
    expect(forgotPassword).not.toHaveBeenCalled()
  })

  it('sends the code to the trimmed address and colors the first two bars', async () => {
    const user = userEvent.setup()
    render(<ForgotPasswordPage />)
    expect(screen.getByTestId('crayon-logo')).toHaveAttribute('data-base', 'false')
    await user.type(screen.getByLabelText(/^email/i), '  asha@school.example ')
    expect(screen.getByTestId('crayon-logo')).toHaveAttribute('data-base', 'true')
    await user.click(screen.getByRole('button', { name: 'Send code' }))
    await waitFor(() => expect(forgotPassword).toHaveBeenCalledWith('asha@school.example'))
    expect(await screen.findByRole('heading', { name: 'Enter verification code' })).toBeInTheDocument()
    expect(screen.getByText(/asha@school\.example/)).toBeInTheDocument()
    expect(screen.getByTestId('crayon-logo')).toHaveAttribute('data-mid', 'true')
  })

  it('does not reveal whether the account exists', async () => {
    forgotPassword.mockRejectedValue(cognitoError('UserNotFoundException'))
    const user = userEvent.setup()
    await reachCodeStep(user)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows the attempt limit and stays on the email step', async () => {
    forgotPassword.mockRejectedValue(cognitoError('LimitExceededException'))
    const user = userEvent.setup()
    render(<ForgotPasswordPage />)
    await user.type(screen.getByLabelText(/^email/i), 'asha@school.example')
    await user.click(screen.getByRole('button', { name: 'Send code' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many attempts. Please try again later.')
    expect(screen.getByRole('heading', { name: 'Reset your password' })).toBeInTheDocument()
  })
})

describe('ForgotPasswordPage — reset step', () => {
  it('blocks a password that misses the policy without calling Cognito', async () => {
    const user = userEvent.setup()
    await reachCodeStep(user)
    await fillReset(user, '123456', 'weakpass')
    await user.click(screen.getByRole('button', { name: 'Reset password' }))
    expect(await screen.findByText('New password does not meet requirements.')).toBeInTheDocument()
    expect(confirmForgotPassword).not.toHaveBeenCalled()
  })

  it('maps a wrong code to its own message', async () => {
    confirmForgotPassword.mockRejectedValue(cognitoError('CodeMismatchException'))
    const user = userEvent.setup()
    await reachCodeStep(user)
    await fillReset(user)
    await user.click(screen.getByRole('button', { name: 'Reset password' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid verification code. Please check and try again.')
  })

  it('maps an expired code to its own message', async () => {
    confirmForgotPassword.mockRejectedValue(cognitoError('ExpiredCodeException'))
    const user = userEvent.setup()
    await reachCodeStep(user)
    await fillReset(user)
    await user.click(screen.getByRole('button', { name: 'Reset password' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Verification code expired. Request a new one.')
  })

  it('resets the password, finishes the drawing and returns to sign in', async () => {
    const user = userEvent.setup()
    await reachCodeStep(user)
    await fillReset(user, ' 123456 ')
    expect(screen.getByTestId('crayon-logo')).toHaveAttribute('data-stem', 'true')
    await user.click(screen.getByRole('button', { name: 'Reset password' }))
    await waitFor(() => expect(confirmForgotPassword).toHaveBeenCalledWith('asha@school.example', '123456', GOOD_PASSWORD))
    expect(await screen.findByRole('heading', { name: 'Password updated' })).toBeInTheDocument()
    expect(screen.getByTestId('crayon-logo')).toHaveAttribute('data-mode', 'done')
    expect(toastSuccess).toHaveBeenCalled()
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/login', replace: true }))
  })

  it('goes back to the email step on "Use a different email"', async () => {
    const user = userEvent.setup()
    await reachCodeStep(user)
    await user.click(screen.getByRole('button', { name: 'Use a different email' }))
    expect(screen.getByRole('heading', { name: 'Reset your password' })).toBeInTheDocument()
  })
})

describe('ForgotPasswordPage — resend cooldown', () => {
  it('waits out the cooldown before a code can be resent', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    await reachCodeStep(user)

    const countdown = screen.getByRole('button', { name: `Resend code in ${RESEND_COOLDOWN_SECONDS}s` })
    expect(countdown).toBeDisabled()

    for (let i = 0; i < RESEND_COOLDOWN_SECONDS; i++) {
      await act(async () => {
        vi.advanceTimersByTime(1000)
      })
    }
    const resend = screen.getByRole('button', { name: 'Resend code' })
    expect(resend).toBeEnabled()
    await user.click(resend)
    await waitFor(() => expect(forgotPassword).toHaveBeenCalledTimes(2))
    expect(await screen.findByRole('status')).toHaveTextContent('A new verification code was sent.')
  })
})
