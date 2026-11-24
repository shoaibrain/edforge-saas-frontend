/**
 * Settings overview quick links: the finance shortcuts (Fee Structures,
 * Payment Gateways) show only to a user who may view billing at the active
 * school. Everyone else would land on Access Denied.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'

let canViewBilling = false

vi.mock('@edforge/abac', () => ({
  usePermission: (action: string, resource: string) =>
    action === 'view' && resource === 'billing' ? canViewBilling : true,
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

vi.mock('../../hooks/useCurrentUserAvatar', () => ({
  useCurrentUserAvatar: () => undefined,
}))

describe('Settings finance quick links', () => {
  beforeEach(() => {
    canViewBilling = false
  })

  it('are hidden from a role without billing:view', async () => {
    const { default: SettingsPage } = await import('../SettingsPage')
    render(<SettingsPage />)
    expect(screen.queryByText('overview.actions.feeStructures')).not.toBeInTheDocument()
    expect(screen.queryByText('overview.actions.paymentGateways')).not.toBeInTheDocument()
    expect(document.querySelector('a[href^="/finance"]')).toBeNull()
    expect(screen.getByText('overview.actions.branding')).toBeInTheDocument()
  })

  it('show to a role with billing:view', async () => {
    canViewBilling = true
    const { default: SettingsPage } = await import('../SettingsPage')
    render(<SettingsPage />)
    expect(screen.getByText('overview.actions.feeStructures')).toBeInTheDocument()
    expect(screen.getByText('overview.actions.paymentGateways')).toBeInTheDocument()
  })
})
