/**
 * Security page — two-step sign-in. The state comes from Cognito's MFA
 * preference; turning it on walks QR → first code → done and only then is
 * TOTP preferred; turning it off asks first. Amplify is mocked; the real
 * @edforge/auth wrappers and React Query run.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const amplify = vi.hoisted(() => ({
  setUpTOTP: vi.fn(),
  verifyTOTPSetup: vi.fn(),
  updateMFAPreference: vi.fn(),
  fetchMFAPreference: vi.fn(),
}))
vi.mock('aws-amplify/auth', () => amplify)
vi.mock('aws-amplify/utils', () => ({ Hub: { listen: () => () => undefined } }))

vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('framer-motion', () => {
  const Plain = (p: { children?: ReactNode }) => <div>{p.children}</div>
  return { motion: new Proxy({}, { get: () => Plain }), AnimatePresence: ({ children }: { children: ReactNode }) => <>{children}</> }
})

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('sonner', () => ({ toast }))

const user = { id: 'u1', email: 'person@school.test', assignments: {} }
vi.mock('@/stores/auth.store', () => ({
  useAuthStore: (selector: (s: unknown) => unknown) => selector({ user }),
}))

vi.mock('@/services/users.service', () => ({
  usersService: {
    getSecurityOverview: vi.fn().mockResolvedValue({
      mfaEnabled: false,
      activeSessions: 1,
      passwordLastChangedAt: null,
      recommendations: ['Enable two-factor authentication for enhanced security'],
    }),
    getActiveSessions: vi.fn().mockResolvedValue([]),
    getLoginHistory: vi.fn().mockResolvedValue({ entries: [] }),
  },
}))

import SecurityPage from '../security'

const SETUP_URI = 'otpauth://totp/EdForge:person%40school.test?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP&issuer=EdForge'

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <SecurityPage />
    </QueryClientProvider>,
  )
}

const twoStepRow = async () => (await screen.findAllByRole('group', { name: 'security.twoStep.title' }))[0]

beforeEach(() => {
  vi.clearAllMocks()
  amplify.setUpTOTP.mockResolvedValue({ sharedSecret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP', getSetupUri: () => new URL(SETUP_URI) })
  amplify.updateMFAPreference.mockResolvedValue(undefined)
})

describe('SecurityPage — two-step sign-in', () => {
  it('reads the state from Cognito and recommends turning it on when off', async () => {
    amplify.fetchMFAPreference.mockResolvedValue({})
    renderPage()
    const row = await twoStepRow()
    expect(await within(row).findByText('security.twoStep.offDescription')).toBeInTheDocument()
    // Asked once, in the header: the two-step row only says Off.
    expect(screen.queryByRole('button', { name: 'security.twoStep.turnOn' })).not.toBeInTheDocument()
    expect(screen.getByText('security.page.offStrip')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'security.v2.status.stepsTitle' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'security.v2.status.turnOn' })).toBeInTheDocument()
    expect(screen.queryByText('Enable two-factor authentication for enhanced security')).not.toBeInTheDocument()
  })

  it('opens on what it takes, and asks Cognito for a secret only after that', async () => {
    amplify.fetchMFAPreference.mockResolvedValue({})
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'security.v2.status.turnOn' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('security.page.intro.appTitle')).toBeInTheDocument()
    expect(within(dialog).queryByRole('img', { name: 'security.twoStep.setup.qrLabel' })).not.toBeInTheDocument()
    expect(amplify.setUpTOTP).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'security.page.intro.start' }))
    expect(await within(dialog).findByRole('img', { name: 'security.twoStep.setup.qrLabel' })).toBeInTheDocument()
    expect(amplify.setUpTOTP).toHaveBeenCalledTimes(1)
  })

  it('turns it on: QR and key, then the first code, then done', async () => {
    amplify.fetchMFAPreference.mockResolvedValueOnce({}).mockResolvedValue({ enabled: ['TOTP'], preferred: 'TOTP' })
    amplify.verifyTOTPSetup.mockResolvedValue(undefined)
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'security.v2.status.turnOn' }))

    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'security.page.intro.start' }))
    expect(await within(dialog).findByRole('img', { name: 'security.twoStep.setup.qrLabel' })).toBeInTheDocument()
    expect(within(dialog).getByText('JBSW Y3DP EHPK 3PXP JBSW Y3DP EHPK 3PXP')).toBeInTheDocument()
    expect(amplify.setUpTOTP).toHaveBeenCalledTimes(1)
    expect(amplify.verifyTOTPSetup).not.toHaveBeenCalled()

    fireEvent.click(within(dialog).getByRole('button', { name: 'security.twoStep.setup.next' }))
    const code = within(dialog).getByLabelText(/security.twoStep.setup.code/)
    expect(code).toHaveAttribute('autocomplete', 'one-time-code')
    fireEvent.change(code, { target: { value: '123456' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'security.twoStep.turnOn' }))

    expect(await within(dialog).findByText('security.twoStep.setup.doneBody')).toBeInTheDocument()
    expect(amplify.verifyTOTPSetup).toHaveBeenCalledWith({ code: '123456' })
    expect(amplify.updateMFAPreference).toHaveBeenCalledWith({ totp: 'PREFERRED' })

    fireEvent.click(within(dialog).getByRole('button', { name: 'security.twoStep.setup.done' }))
    const row = await twoStepRow()
    expect(await within(row).findByText('security.twoStep.onDescription')).toBeInTheDocument()
    expect(screen.queryByText('security.page.offStripTitle')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'security.v2.status.protectedTitle' })).toBeInTheDocument()
  })

  it('says a wrong first code plainly and leaves TOTP off', async () => {
    amplify.fetchMFAPreference.mockResolvedValue({})
    amplify.verifyTOTPSetup.mockRejectedValue(Object.assign(new Error('Code mismatch'), { name: 'EnableSoftwareTokenMFAException' }))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'security.v2.status.turnOn' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'security.page.intro.start' }))
    await within(dialog).findByRole('img', { name: 'security.twoStep.setup.qrLabel' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'security.twoStep.setup.next' }))
    fireEvent.change(within(dialog).getByLabelText(/security.twoStep.setup.code/), { target: { value: '000000' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'security.twoStep.turnOn' }))

    expect(await within(dialog).findByText('security.twoStep.errors.wrongCode')).toBeInTheDocument()
    expect(within(dialog).getByLabelText(/security.twoStep.setup.code/)).toHaveValue('')
    expect(amplify.updateMFAPreference).not.toHaveBeenCalled()
  })

  it('offers a retry when the setup cannot start', async () => {
    amplify.fetchMFAPreference.mockResolvedValue({})
    amplify.setUpTOTP.mockRejectedValueOnce(new Error('network'))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'security.v2.status.turnOn' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'security.page.intro.start' }))
    expect(await within(dialog).findByText('security.twoStep.setup.startFailed')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'security.twoStep.setup.next' })).toBeDisabled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'security.retry' }))
    expect(await within(dialog).findByRole('img', { name: 'security.twoStep.setup.qrLabel' })).toBeInTheDocument()
  })

  it('turns it off only after confirming', async () => {
    amplify.fetchMFAPreference.mockResolvedValueOnce({ enabled: ['TOTP'], preferred: 'TOTP' }).mockResolvedValue({ enabled: [] })
    renderPage()
    const row = await twoStepRow()
    fireEvent.click(await within(row).findByRole('button', { name: 'security.twoStep.turnOff' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('security.twoStep.offConfirmTitle')).toBeInTheDocument()
    expect(amplify.updateMFAPreference).not.toHaveBeenCalled()

    fireEvent.click(within(dialog).getByRole('button', { name: 'security.twoStep.turnOff' }))
    await waitFor(() => expect(amplify.updateMFAPreference).toHaveBeenCalledWith({ totp: 'DISABLED' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('security.twoStep.turnedOff'))
    expect(await within(await twoStepRow()).findByText('security.twoStep.offDescription')).toBeInTheDocument()
  })

  it('shows a failed turn-off in the dialog', async () => {
    amplify.fetchMFAPreference.mockResolvedValue({ enabled: ['TOTP'], preferred: 'TOTP' })
    amplify.updateMFAPreference.mockRejectedValue(new Error('network'))
    renderPage()
    fireEvent.click(await within(await twoStepRow()).findByRole('button', { name: 'security.twoStep.turnOff' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'security.twoStep.turnOff' }))
    expect(await within(dialog).findByText('security.twoStep.turnOffFailed')).toBeInTheDocument()
  })

  it('offers a retry when the state cannot be read', async () => {
    amplify.fetchMFAPreference.mockRejectedValueOnce(new Error('network')).mockResolvedValue({})
    renderPage()
    const row = await twoStepRow()
    expect(await within(row).findByText('security.twoStep.loadFailed')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'security.v2.status.unknownTitle' })).toBeInTheDocument()
    expect(screen.queryByText('security.v2.status.protectedTitle')).not.toBeInTheDocument()
    expect(screen.queryByText('security.v2.status.stepsTitle')).not.toBeInTheDocument()
    fireEvent.click(within(row).getByRole('button', { name: 'security.retry' }))
    expect(await within(row).findByText('security.twoStep.offDescription')).toBeInTheDocument()
  })
})
