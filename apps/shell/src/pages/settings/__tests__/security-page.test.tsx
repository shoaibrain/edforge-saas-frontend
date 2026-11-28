/**
 * Sign-in & security (SS5), one page: the password rule and set date (#1546),
 * devices with "sign out everywhere else", recent sign-ins (5, then more),
 * failures in the page's own words, and the copy the server makes true.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { i18n, initI18n } from '@edforge/i18n'

vi.mock('aws-amplify/auth', () => ({ fetchMFAPreference: vi.fn().mockResolvedValue({}), setUpTOTP: vi.fn(), verifyTOTPSetup: vi.fn(), updateMFAPreference: vi.fn() }))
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
  svc.getSecurityOverview.mockResolvedValue(OVERVIEW)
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
})
