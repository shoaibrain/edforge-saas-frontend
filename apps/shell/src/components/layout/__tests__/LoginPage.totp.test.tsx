/**
 * Sign-in with a second step: Amplify asks for the authenticator code, the
 * page takes six digits and answers `confirmSignIn`, and every refusal reads
 * in plain words. Amplify is mocked; the real @edforge/auth wrappers run.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'

const amplify = vi.hoisted(() => ({ signIn: vi.fn(), confirmSignIn: vi.fn() }))
vi.mock('aws-amplify/auth', () => amplify)
vi.mock('aws-amplify/utils', () => ({ Hub: { listen: () => () => undefined } }))

vi.mock('sonner', () => ({ toast: { info: vi.fn() } }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }) }))
vi.mock('framer-motion', () => ({ useReducedMotion: () => true }))
// The footer (legal links, language switch) has its own tests.
vi.mock('../../auth/AuthFooter', () => ({ AuthFooter: () => null }))
// The scene and crayon logo need SVG geometry jsdom lacks.
vi.mock('../../auth/sign-in/SchoolTownScene', () => ({
  SchoolTownScene: ({ children }: { children: ReactNode }) => <section>{children}</section>,
}))
vi.mock('../../auth/sign-in/CrayonLogo', () => ({ CrayonLogo: () => null }))

const navigate = vi.fn()
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}))

const initializeAuth = vi.fn()
vi.mock('../../../stores/auth.store', () => {
  const useAuthStore = (selector: (s: { isAuthenticated: boolean }) => unknown) => selector({ isAuthenticated: false })
  useAuthStore.getState = () => ({ initializeAuth })
  return { useAuthStore }
})

import { LoginPage } from '../LoginPage'

const cognitoError = (name: string, message = name) => Object.assign(new Error(message), { name })

async function signInToCodeStep() {
  amplify.signIn.mockResolvedValue({ isSignedIn: false, nextStep: { signInStep: 'CONFIRM_SIGN_IN_WITH_TOTP_CODE' } })
  render(<LoginPage />)
  fireEvent.change(screen.getByLabelText('email'), { target: { value: 'person@school.test' } })
  fireEvent.change(screen.getByLabelText('password'), { target: { value: 'secret-pass' } })
  fireEvent.click(screen.getByRole('button', { name: 'signInHeading' }))
  return screen.findByLabelText('twoStep.code')
}

function enterCode(input: HTMLElement, value: string) {
  fireEvent.change(input, { target: { value } })
  fireEvent.click(screen.getByRole('button', { name: 'twoStep.verify' }))
}

beforeEach(() => {
  vi.clearAllMocks()
  initializeAuth.mockResolvedValue(undefined)
})
afterEach(cleanup)

describe('LoginPage: authenticator code step', () => {
  it('asks for the code instead of failing, and signs in with it', async () => {
    const input = await signInToCodeStep()
    expect(amplify.signIn).toHaveBeenCalledWith({ username: 'person@school.test', password: 'secret-pass' })
    expect(screen.queryByText('authFailed')).not.toBeInTheDocument()
    expect(input).toHaveAttribute('autocomplete', 'one-time-code')
    expect(input).toHaveAttribute('inputmode', 'numeric')

    amplify.confirmSignIn.mockResolvedValue({ isSignedIn: true, nextStep: { signInStep: 'DONE' } })
    enterCode(input, '123456')
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/home', replace: true }))
    expect(amplify.confirmSignIn).toHaveBeenCalledWith({ challengeResponse: '123456' })
    expect(initializeAuth).toHaveBeenCalledTimes(1)
  })

  it('keeps digits only and verifies only a full six-digit code', async () => {
    const input = await signInToCodeStep()
    fireEvent.change(input, { target: { value: '12a 34' } })
    expect(input).toHaveValue('1234')
    expect(screen.getByRole('button', { name: 'twoStep.verify' })).toBeDisabled()
    fireEvent.change(input, { target: { value: '1234567' } })
    expect(input).toHaveValue('123456')
    expect(screen.getByRole('button', { name: 'twoStep.verify' })).toBeEnabled()
  })

  it.each([
    ['CodeMismatchException', 'twoStep.wrongCode'],
    ['ExpiredCodeException', 'twoStep.usedCode'],
    ['TooManyFailedAttemptsException', 'twoStep.tooManyTries'],
    ['InternalErrorException', 'twoStep.failed'],
  ])('%s shows %s and clears the code for another try', async (name, copy) => {
    const input = await signInToCodeStep()
    amplify.confirmSignIn.mockRejectedValue(cognitoError(name))
    enterCode(input, '111111')
    expect(await screen.findByText(copy)).toBeInTheDocument()
    expect(screen.getByLabelText('twoStep.code')).toHaveValue('')
    expect(navigate).not.toHaveBeenCalled()
  })

  it('sends a timed-out sign-in back to the password step and says why', async () => {
    const input = await signInToCodeStep()
    amplify.confirmSignIn.mockRejectedValue(cognitoError('NotAuthorizedException', 'Invalid session for the user, session is expired.'))
    enterCode(input, '222222')
    expect(await screen.findByText('twoStep.signInExpired')).toBeInTheDocument()
    expect(screen.queryByLabelText('twoStep.code')).not.toBeInTheDocument()
    expect(screen.getByLabelText('password')).toHaveValue('')
  })

  it('goes back to sign in without verifying', async () => {
    await signInToCodeStep()
    fireEvent.click(screen.getByRole('button', { name: 'backToSignIn' }))
    expect(screen.getByLabelText('email')).toBeInTheDocument()
    expect(amplify.confirmSignIn).not.toHaveBeenCalled()
  })

  it('asks for the code after a new password when the account has a second step', async () => {
    amplify.signIn.mockResolvedValue({ isSignedIn: false, nextStep: { signInStep: 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED' } })
    render(<LoginPage />)
    fireEvent.change(screen.getByLabelText('email'), { target: { value: 'person@school.test' } })
    fireEvent.change(screen.getByLabelText('password'), { target: { value: 'temp-pass' } })
    fireEvent.click(screen.getByRole('button', { name: 'signInHeading' }))
    fireEvent.change(await screen.findByLabelText('newPassword'), { target: { value: 'NewPass#2026' } })
    fireEvent.change(screen.getByLabelText('confirmPassword'), { target: { value: 'NewPass#2026' } })
    amplify.confirmSignIn.mockResolvedValue({ isSignedIn: false, nextStep: { signInStep: 'CONFIRM_SIGN_IN_WITH_TOTP_CODE' } })
    fireEvent.click(screen.getByRole('button', { name: 'setPassword' }))
    expect(await screen.findByLabelText('twoStep.code')).toBeInTheDocument()
  })

  it.each([
    ['CONTINUE_SIGN_IN_WITH_TOTP_SETUP', 'twoStep.setupAtSignIn'],
    ['CONTINUE_SIGN_IN_WITH_MFA_SELECTION', 'twoStep.unsupportedStep'],
  ])('explains a %s step it cannot take', async (signInStep, copy) => {
    amplify.signIn.mockResolvedValue({ isSignedIn: false, nextStep: { signInStep } })
    render(<LoginPage />)
    fireEvent.change(screen.getByLabelText('email'), { target: { value: 'person@school.test' } })
    fireEvent.change(screen.getByLabelText('password'), { target: { value: 'secret-pass' } })
    fireEvent.click(screen.getByRole('button', { name: 'signInHeading' }))
    expect(await screen.findByText(copy)).toBeInTheDocument()
    expect(screen.getByLabelText('email')).toBeInTheDocument()
  })
})
