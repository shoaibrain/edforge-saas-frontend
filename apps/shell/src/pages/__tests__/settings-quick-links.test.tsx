/**
 * Settings overview quick links: a card shows only when the role may open the
 * page behind it, on the pair that page checks. Anyone else would land on
 * Access Denied (Workspace, Branding) or a page they cannot use (finance).
 */
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'

let granted = new Set<string>()

vi.mock('@edforge/abac', () => ({
  usePermission: (action: string, resource: string) => granted.has(`${resource}:${action}`),
}))

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))

vi.mock('@tanstack/react-router', () => ({
  useLocation: () => ({ pathname: '/settings' }),
  Outlet: () => null,
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => <a href={to}>{children}</a>,
}))

vi.mock('../../components/settings/SettingsShared', () => ({
  QuickActionPill: ({ label, href }: { label: string; href: string }) => <a href={href}>{label}</a>,
}))

vi.mock('../../stores/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown) =>
    select({ user: { name: 'Pat', email: 'pat@example.com', globalRole: 'StandardUser' } }),
}))

vi.mock('../../stores/app.store', () => ({
  useAppStore: (select: (s: unknown) => unknown) => select({ activeSchoolId: 'school-1' }),
}))

vi.mock('../../hooks/useCurrentUserAvatar', () => ({
  useCurrentUserAvatar: () => undefined,
}))

async function renderOverview() {
  const { default: SettingsPage } = await import('../SettingsPage')
  render(<SettingsPage />)
}

describe('Settings quick links', () => {
  beforeEach(() => {
    granted = new Set()
  })

  it('a teacher sees only the cards they can open: no Workspace, Branding or finance', async () => {
    await renderOverview()
    expect(screen.getByText('account.title')).toBeInTheDocument()
    expect(screen.getByText('organization.title')).toBeInTheDocument()
    expect(screen.queryByText('workspace.title')).not.toBeInTheDocument()
    expect(screen.queryByText('overview.actions.branding')).not.toBeInTheDocument()
    expect(document.querySelector('a[href^="/finance"]')).toBeNull()
  })

  it('an accountant sees the finance cards but not Workspace or Branding', async () => {
    granted = new Set(['billing:view', 'billing:manage'])
    await renderOverview()
    expect(screen.getByText('overview.actions.feeStructures')).toBeInTheDocument()
    expect(screen.getByText('overview.actions.paymentGateways')).toBeInTheDocument()
    expect(screen.queryByText('workspace.title')).not.toBeInTheDocument()
    expect(screen.queryByText('overview.actions.branding')).not.toBeInTheDocument()
  })

  it('Payment gateways needs billing:manage, the permission the gateway write checks', async () => {
    granted = new Set(['billing:view'])
    await renderOverview()
    expect(screen.getByText('overview.actions.feeStructures')).toBeInTheDocument()
    expect(screen.queryByText('overview.actions.paymentGateways')).not.toBeInTheDocument()
  })

  it('an admin sees Workspace and Branding', async () => {
    granted = new Set(['settings:tenant:view', 'branding:view'])
    await renderOverview()
    expect(screen.getByText('workspace.title')).toBeInTheDocument()
    expect(screen.getByText('overview.actions.branding')).toBeInTheDocument()
  })
})
