import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18N_RESOURCES } from '@edforge/i18n/resources'
import type { ReactNode } from 'react'

const navigate = vi.fn()
const signInDirect = vi.fn()
const completeNewPassword = vi.fn()
const initializeAuth = vi.fn()
const authState = { isAuthenticated: false, initializeAuth }
const toastInfo = vi.fn()


/** The shipped hint, read from the English locale so the test follows the copy. */
const INVALID_EMAIL = I18N_RESOURCES.en.auth.invalidEmail
vi.mock('sonner', () => ({ toast: { info: (...args: unknown[]) => toastInfo(...args) } }))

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
    SESSION_REVOKED_REASON: 'revoked',
    signInDirect: (...args: unknown[]) => signInDirect(...args),
    completeNewPassword: (...args: unknown[]) => completeNewPassword(...args),
  }
})

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: unknown) => (typeof fallback === 'string' ? fallback : key),
    i18n: { language: 'en' },
  }),
}))

vi.mock('framer-motion', () => ({ useReducedMotion: () => true }))

vi.mock('../../../stores/auth.store', () => {
  const useAuthStore = Object.assign(
    (selector: (s: typeof authState) => unknown) => selector(authState),
    { getState: () => authState },
  )
  return { useAuthStore }
})

// The footer (legal links) has its own tests.
vi.mock('../../auth/AuthFooter', () => ({ AuthFooter: () => null }))
// The animated scene and crayon logo need SVG geometry jsdom lacks; stub them
// and expose the logo's inputs so the form → drawing wiring can be asserted.
vi.mock('../../auth/sign-in/SchoolTownScene', () => ({
  SchoolTownScene: ({ children }: { children: ReactNode }) => <section>{children}</section>,
}))
vi.mock('../../auth/sign-in/CrayonLogo', () => ({
  CrayonLogo: ({ parts, mode, caption }: { parts: Record<string, boolean>; mode: string; caption: string }) => (
    <div
      data-testid="crayon-logo"
      data-base={parts.base}
      data-mid={parts.mid}
      data-stem={parts.stem}
      data-mode={mode}
    >
      {caption}
    </div>
  ),
}))

import { LoginPage } from '../LoginPage'
import { signInErrorMessage } from '../../../lib/auth/sign-in-errors'

const t = (key: string, fallback: string) => fallback || key

function cognitoError(name: string, message = name) {
  return Object.assign(new Error(message), { name })
}

beforeEach(() => {
  signInDirect.mockReset()
  completeNewPassword.mockReset()
  initializeAuth.mockReset().mockResolvedValue(undefined)
  navigate.mockReset()
  toastInfo.mockReset()
  authState.isAuthenticated = false
  window.history.replaceState(null, '', '/login')
})

afterEach(() => cleanup())

function setup() {
  const user = userEvent.setup()
  render(<LoginPage />)
  return {
    user,
    email: () => screen.getByLabelText(/^email/i),
    password: () => screen.getByLabelText(/^password/i),
    submit: () => screen.getByRole('button', { name: 'Sign in' }),
  }
}

describe('LoginPage — rendering', () => {
  it('shows the sign-in form with named fields and the reset link', () => {
    const { email, password } = setup()
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(email()).toHaveAttribute('name', 'email')
    expect(email()).toHaveAttribute('type', 'email')
    expect(email()).toHaveAttribute('autocomplete', 'username')
    expect(password()).toHaveAttribute('name', 'password')
    expect(password()).toHaveAttribute('type', 'password')
    expect(screen.getByRole('link', { name: 'Forgot your password?' })).toHaveAttribute('href', '/forgot-password')
  })

  it('offers no sign-up or access request, and says schools create accounts', () => {
    setup()
    expect(screen.queryByRole('link', { name: /request access|sign up|create account/i })).not.toBeInTheDocument()
    expect(document.querySelector('a[href^="mailto:"]')).toBeNull()
    expect(screen.getByText("Accounts are created by your school. Can't sign in? Ask your school office.")).toBeInTheDocument()
  })

  it('toggles password visibility', async () => {
    const { user, password } = setup()
    await user.click(screen.getByRole('button', { name: 'Show password' }))
    expect(password()).toHaveAttribute('type', 'text')
    await user.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(password()).toHaveAttribute('type', 'password')
  })
})

describe('LoginPage — session revoked', () => {
  it('explains a revoked session once when redirected with ?reason=revoked', () => {
    window.history.replaceState(null, '', '/login?reason=revoked')
    render(<LoginPage />)
    expect(toastInfo).toHaveBeenCalledWith('session.revoked', { id: 'session-revoked' })
  })

  it('stays quiet on a plain visit', () => {
    render(<LoginPage />)
    expect(toastInfo).not.toHaveBeenCalled()
  })
})

describe('LoginPage — email validation', () => {
  it('asks for both fields when submitted empty, without calling Cognito', async () => {
    const { user, submit } = setup()
    await user.click(submit())
    expect(await screen.findByText('Enter your email address.')).toBeInTheDocument()
    expect(screen.getByText('Enter your password.')).toBeInTheDocument()
    expect(signInDirect).not.toHaveBeenCalled()
  })

  it.each(['a@b', 'asha@school', 'asha@@school.example', 'asha..s@school.example', 'asha@school,edu'])(
    'rejects %s before contacting Cognito',
    async (bad) => {
      const { user, email, password, submit } = setup()
      await user.type(email(), bad)
      await user.type(password(), 'Secret123!')
      await user.click(submit())
      expect(await screen.findByText(INVALID_EMAIL)).toBeInTheDocument()
      expect(email()).toHaveAttribute('aria-invalid', 'true')
      expect(signInDirect).not.toHaveBeenCalled()
    },
  )

  it('shows the error on blur and clears it once the address is fixed', async () => {
    const { user, email, password } = setup()
    await user.type(email(), 'asha@school')
    await user.click(password())
    expect(await screen.findByText(INVALID_EMAIL)).toBeInTheDocument()
    await user.type(email(), '.edu')
    await waitFor(() =>
      expect(screen.queryByText(INVALID_EMAIL)).not.toBeInTheDocument(),
    )
  })

  it('colors the base of the crayon logo only once the email is valid', async () => {
    const { user, email } = setup()
    const logo = screen.getByTestId('crayon-logo')
    expect(logo).toHaveAttribute('data-base', 'false')
    await user.type(email(), 'asha@school')
    expect(logo).toHaveAttribute('data-base', 'false')
    await user.type(email(), '.edu')
    expect(logo).toHaveAttribute('data-base', 'true')
  })
})

describe('LoginPage — sign-in flow', () => {
  it('signs in with the trimmed email and opens /home', async () => {
    signInDirect.mockResolvedValue({ isSignedIn: true })
    const { user, email, password, submit } = setup()
    await user.type(email(), '  Asha.Sharma@School.example  ')
    await user.type(password(), 'Secret123!')
    await user.click(submit())
    await waitFor(() => expect(signInDirect).toHaveBeenCalledWith('Asha.Sharma@School.example', 'Secret123!'))
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/home', replace: true }))
    expect(initializeAuth).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
  })

  it('shows a generic credentials error, clears the password and keeps the email', async () => {
    signInDirect.mockRejectedValue(cognitoError('NotAuthorizedException', 'Incorrect username or password.'))
    const { user, email, password, submit } = setup()
    await user.type(email(), 'asha@school.example')
    await user.type(password(), 'wrong-pass')
    await user.click(submit())
    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password.')
    expect(password()).toHaveValue('')
    expect(email()).toHaveValue('asha@school.example')
    expect(screen.getByTestId('crayon-logo')).toHaveAttribute('data-stem', 'false')
  })

  it('moves to "Set a new password" and completes it', async () => {
    signInDirect.mockResolvedValue({
      isSignedIn: false,
      nextStep: { signInStep: 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED' },
    })
    completeNewPassword.mockResolvedValue({ isSignedIn: true })
    const { user, email, password, submit } = setup()
    await user.type(email(), 'asha@school.example')
    await user.type(password(), 'TempPassword123!')
    await user.click(submit())

    expect(await screen.findByRole('heading', { name: 'Set a new password' })).toBeInTheDocument()
    const newPassword = screen.getByLabelText(/^new password/i)
    const confirm = screen.getByLabelText(/^confirm password/i)

    await user.type(newPassword, 'Nepal2026!')
    await user.type(confirm, 'Nepal2026?')
    await user.click(screen.getByRole('button', { name: 'Set password' }))
    expect(await screen.findByText('Passwords do not match.')).toBeInTheDocument()
    expect(completeNewPassword).not.toHaveBeenCalled()

    await user.clear(confirm)
    await user.type(confirm, 'Nepal2026!')
    await user.click(screen.getByRole('button', { name: 'Set password' }))
    await waitFor(() => expect(completeNewPassword).toHaveBeenCalledWith('Nepal2026!'))
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/home', replace: true }))
  })

  it('rejects a new password that misses the Cognito policy', async () => {
    signInDirect.mockResolvedValue({
      isSignedIn: false,
      nextStep: { signInStep: 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED' },
    })
    const { user, email, password, submit } = setup()
    await user.type(email(), 'asha@school.example')
    await user.type(password(), 'TempPassword123!')
    await user.click(submit())
    await screen.findByRole('heading', { name: 'Set a new password' })
    await user.type(screen.getByLabelText(/^new password/i), 'lowercase1')
    await user.type(screen.getByLabelText(/^confirm password/i), 'lowercase1')
    await user.click(screen.getByRole('button', { name: 'Set password' }))
    expect(await screen.findByText('New password does not meet requirements.')).toBeInTheDocument()
    expect(completeNewPassword).not.toHaveBeenCalled()
  })
})

describe('signInErrorMessage', () => {
  it.each([
    ['NotAuthorizedException', 'Incorrect username or password.', 'Incorrect email or password.'],
    ['NotAuthorizedException', 'Password attempts exceeded', 'Too many attempts. Please try again later.'],
    ['UserNotFoundException', 'User does not exist.', 'Incorrect email or password.'],
    ['UserNotConfirmedException', 'User is not confirmed.', 'Your account has not been confirmed. Please contact your administrator.'],
    ['LimitExceededException', 'Attempt limit exceeded', 'Too many attempts. Please try again later.'],
    ['NetworkError', 'Failed to fetch', 'We couldn’t sign you in. Please try again.'],
  ])('%s (%s)', (name, message, expected) => {
    expect(signInErrorMessage(cognitoError(name, message), t)).toBe(expected)
  })
})
