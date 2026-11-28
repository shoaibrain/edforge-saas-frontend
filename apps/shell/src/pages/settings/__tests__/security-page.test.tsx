/**
 * Sign-in & security (SS5), one page: the password rule and set date (#1546),
 * devices with "sign out everywhere else", recent sign-ins (5, then more),
 * failures in the page's own words, and the copy the server makes true.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { i18n, initI18n } from '@edforge/i18n'

const amplify = vi.hoisted(() => ({ fetchMFAPreference: vi.fn(), setUpTOTP: vi.fn(), verifyTOTPSetup: vi.fn(), updateMFAPreference: vi.fn() }))
vi.mock('aws-amplify/auth', () => amplify)
vi.mock('aws-amplify/utils', () => ({ Hub: { listen: () => () => undefined } }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const user = { id: 'user-asha', email: 'asha.karki@example.edu', globalRole: 'TenantAdmin', assignments: {} }
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (selector: (s: unknown) => unknown) => selector({ user }) }))

const svc = vi.hoisted(() => ({
  getSecurityOverview: vi.fn(),
  getActiveSessions: vi.fn(),
  revokeSession: vi.fn(),
  revokeAllSessions: vi.fn(),
  getLoginHistory: vi.fn(),
}))
vi.mock('@/services/users.service', () => ({ usersService: svc }))

import SecurityPage from '../security'

const OVERVIEW = { mfaEnabled: false, activeSessions: 2, recentLoginAttempts: 0, securityScore: 50, recommendations: [], passwordLastChangedAt: '2026-09-14T08:00:00Z' }
const SESSIONS = [
  { sessionId: 's1', deviceName: 'Mac', deviceType: 'desktop', browser: 'Chrome', os: 'macOS', ipAddress: '192.0.2.14', lastActivityAt: '2026-11-22T09:00:00Z', createdAt: '2026-11-20T09:00:00Z', isCurrent: true },
  { sessionId: 's2', deviceName: 'Phone', deviceType: 'mobile', browser: 'Safari', os: 'iOS', ipAddress: '198.51.100.7', location: 'Pokhara', lastActivityAt: '2026-11-21T09:00:00Z', createdAt: '2026-11-19T09:00:00Z', isCurrent: false },
]
const entry = (i: number, status = 'success', failureReason?: string) => ({
  id: `e${i}`, timestamp: `2026-11-${String(22 - i).padStart(2, '0')}T09:00:00Z`, ipAddress: `203.0.113.${i}`, deviceInfo: 'Chrome on macOS', browser: 'Chrome', os: 'macOS', status, failureReason,
})

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <SecurityPage />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(async () => {
  vi.clearAllMocks()
  await i18n.changeLanguage('en')
  amplify.fetchMFAPreference.mockResolvedValue({})
  svc.getSecurityOverview.mockResolvedValue(OVERVIEW)
  svc.revokeSession.mockResolvedValue(undefined)
  svc.getActiveSessions.mockResolvedValue(SESSIONS)
  svc.getLoginHistory.mockImplementation(async (_id: string, { cursor }: { cursor?: string }) =>
    cursor
      ? { entries: [entry(9)], nextCursor: undefined }
      : { entries: [entry(1), entry(2, 'failed', 'Incorrect username or password.'), entry(3), entry(4, 'failed', 'Invalid TOTP code'), entry(5)], nextCursor: 'c1' },
  )
  svc.revokeAllSessions.mockResolvedValue({ revokedCount: 1 })
})

describe('Sign-in & security', () => {
  it('states the real password rule and when it was set; never "never changed"', async () => {
    renderPage()
    expect(await screen.findByText(/At least 8 characters, with upper and lower case letters, a number and a symbol\. Set on/)).toBeInTheDocument()
    expect(screen.queryByText(/12 characters/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Never changed/)).not.toBeInTheDocument()
  })

  it('says there is no record when the account predates the set date (#1546)', async () => {
    svc.getSecurityOverview.mockResolvedValue({ ...OVERVIEW, passwordLastChangedAt: undefined })
    renderPage()
    expect(await screen.findByText(/There's no record of when it was set\./)).toBeInTheDocument()
  })

  it('lists devices; this one stays, the others can be signed out within the hour', async () => {
    renderPage()
    const card = await screen.findByRole('region', { name: "Where you're signed in" })
    expect(await within(card).findByText('Chrome on macOS')).toBeInTheDocument()
    expect(within(card).getByText('This device')).toBeInTheDocument()
    expect(within(card).getByText('Signing a device out takes effect within an hour.')).toBeInTheDocument()
    fireEvent.click(within(card).getByRole('button', { name: 'Sign out everywhere else' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/within the hour/)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Sign out' }))
    await waitFor(() => expect(svc.revokeAllSessions).toHaveBeenCalledWith('user-asha', true))
  })

  it('shows 5 recent sign-ins with failures in its own words, then more', async () => {
    renderPage()
    const card = await screen.findByRole('region', { name: 'Recent sign-ins' })
    await within(card).findByText("Didn't sign in: wrong password")
    expect(within(card).getAllByRole('listitem')).toHaveLength(5)
    expect(within(card).getByText("Didn't sign in: wrong code")).toBeInTheDocument()
    expect(within(card).queryByText('Incorrect username or password.')).not.toBeInTheDocument()
    expect(within(card).getByText(/Your organization's admins can also see this list/)).toBeInTheDocument()
    expect(svc.getLoginHistory).toHaveBeenCalledWith('user-asha', { limit: 5, cursor: undefined })
    fireEvent.click(within(card).getByRole('button', { name: 'Show 20 more' }))
    await waitFor(() => expect(within(card).getAllByRole('listitem')).toHaveLength(6))
    expect(svc.getLoginHistory).toHaveBeenLastCalledWith('user-asha', { limit: 20, cursor: 'c1' })
  })

  it('makes no lost-phone promise until an admin can reset two-step (BA2)', async () => {
    renderPage()
    await screen.findByRole('region', { name: 'Recent sign-ins' })
    expect(screen.queryByText(/lost your phone|lost phone/i)).not.toBeInTheDocument()
  })

  it('tells an admin with two-step off that admins will need it', async () => {
    renderPage()
    expect(await screen.findByText('Organization admins will need it to sign in. Setting it up takes about two minutes.')).toBeInTheDocument()
  })

  it('heads the page with one step to go and the one next action when two-step is off', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { name: '1 step to protect your account' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Turn on two-step sign-in' })).toBeEnabled()
    expect(screen.queryByText('Your account is protected')).not.toBeInTheDocument()
  })

  it('says the account is protected when Cognito reports two-step on', async () => {
    amplify.fetchMFAPreference.mockResolvedValue({ enabled: ['TOTP'], preferred: 'TOTP' })
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Your account is protected' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Turn on two-step sign-in' })).not.toBeInTheDocument()
  })

  it('claims neither state when two-step cannot be read', async () => {
    amplify.fetchMFAPreference.mockRejectedValue(new Error('network'))
    renderPage()
    expect(await screen.findByRole('heading', { name: "We couldn't check your two-step sign-in" })).toBeInTheDocument()
    expect(screen.queryByText('Your account is protected')).not.toBeInTheDocument()
    expect(screen.queryByText(/step to protect your account/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Check again' })).toBeInTheDocument()
  })

  it('groups the same browser and system into one row, this device first', async () => {
    const same = (i: number, isCurrent = false) => ({ ...SESSIONS[0], sessionId: `c${i}`, isCurrent, lastActivityAt: `2026-11-2${i}T09:00:00Z` })
    svc.getActiveSessions.mockResolvedValue([same(1), same(2), same(3, true), same(4), same(5), same(6), same(7)])
    renderPage()
    const card = await screen.findByRole('region', { name: "Where you're signed in" })
    await within(card).findByText('Chrome on macOS · 6 sessions')
    const rows = within(card).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(within(rows[0]).getByText('Chrome on macOS')).toBeInTheDocument()
    expect(within(rows[0]).getByText('This device')).toBeInTheDocument()
    fireEvent.click(within(rows[1]).getByRole('button', { name: 'Sign out Chrome on macOS · 6 sessions' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Sign out' }))
    await waitFor(() => expect(svc.revokeSession).toHaveBeenCalledTimes(6))
    expect(svc.revokeSession).not.toHaveBeenCalledWith('user-asha', 'c3')
  })

  it('shows three device rows, then all of them behind a real button', async () => {
    svc.getActiveSessions.mockResolvedValue([
      SESSIONS[0],
      SESSIONS[1],
      { ...SESSIONS[1], sessionId: 's3', browser: 'Firefox', os: 'Windows', deviceType: 'desktop', ipAddress: '198.51.100.20' },
      { ...SESSIONS[1], sessionId: 's4', browser: 'Edge', os: 'Windows', deviceType: 'desktop', ipAddress: '203.0.113.40' },
    ])
    renderPage()
    const card = await screen.findByRole('region', { name: "Where you're signed in" })
    const more = await within(card).findByRole('button', { name: 'Show all (4)' })
    expect(within(card).getAllByRole('listitem')).toHaveLength(3)
    expect(more).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(more)
    expect(within(card).getAllByRole('listitem')).toHaveLength(4)
    expect(within(card).getByRole('button', { name: 'Show fewer' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('holds the recent sign-ins card with a skeleton while they load', async () => {
    svc.getLoginHistory.mockImplementation(() => new Promise(() => undefined))
    renderPage()
    const card = await screen.findByRole('region', { name: 'Recent sign-ins' })
    expect(within(card).getByRole('status')).toHaveTextContent('Loading recent sign-ins…')
    expect(within(card).queryByText('No login history yet.')).not.toBeInTheDocument()
  })

  it('says how EdForge keeps the account safe in five plain claims, no more', async () => {
    renderPage()
    const card = await screen.findByRole('complementary', { name: 'How EdForge keeps your account safe' })
    expect(within(card).getAllByRole('listitem')).toHaveLength(5)
  })
})
