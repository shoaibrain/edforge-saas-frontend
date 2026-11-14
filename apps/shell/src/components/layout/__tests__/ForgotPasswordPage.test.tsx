import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'

const forgotPassword = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}))

vi.mock('@edforge/auth', async () => {
  const email = await vi.importActual<Record<string, unknown>>('@edforge/auth/email')
  return {
    ...email,
    forgotPassword: (...args: unknown[]) => forgotPassword(...args),
    confirmForgotPassword: vi.fn(),
  }
})

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: unknown) =>
      typeof fallback === 'string' ? fallback : (fallback as { defaultValue?: string } | undefined)?.defaultValue ?? key,
  }),
}))

vi.mock('@edforge/ui', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('@edforge/ui')
  return { ...actual, LanguageSwitcher: () => null }
})

vi.mock('sonner', () => ({ toast: { success: vi.fn() } }))

import { ForgotPasswordPage } from '../ForgotPasswordPage'

beforeEach(() => forgotPassword.mockReset().mockResolvedValue({}))
afterEach(() => cleanup())

describe('ForgotPasswordPage — email step', () => {
  it('rejects an address without a real domain before asking Cognito for a code', async () => {
    const user = userEvent.setup()
    render(<ForgotPasswordPage />)
    await user.type(screen.getByLabelText(/^email/i), 'asha@school')
    await user.click(screen.getByRole('button', { name: 'Send code' }))
    expect(await screen.findByText('Enter a valid email address, like name@school.edu.')).toBeInTheDocument()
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

  it('sends the code to the trimmed address', async () => {
    const user = userEvent.setup()
    render(<ForgotPasswordPage />)
    await user.type(screen.getByLabelText(/^email/i), '  asha@school.edu ')
    await user.click(screen.getByRole('button', { name: 'Send code' }))
    await waitFor(() => expect(forgotPassword).toHaveBeenCalledWith('asha@school.edu'))
    expect(await screen.findByRole('heading', { name: 'Enter verification code' })).toBeInTheDocument()
  })
})
