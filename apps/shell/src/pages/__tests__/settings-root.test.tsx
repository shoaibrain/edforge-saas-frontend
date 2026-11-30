/**
 * Settings root (#711 HIG Settings): on phones a grouped inset list — You,
 * This school, Organization, Activity log — with value previews and group
 * footers, ten rows at most, no link twice; on tablet/desktop /settings opens
 * Your profile (the sidebar is the master list).
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { i18n, initI18n } from '@edforge/i18n'
import type { UserIdentity } from '@edforge/types'
import { PERSONAS, SCHOOLS, schoolRow } from '@/test/personas'
import type { NavItemGroup } from '../../config/sidebar-modules'

const state = vi.hoisted(() => ({
  user: null as UserIdentity | null,
  granted: new Set<string>(),
  layout: 'phone-portrait' as string,
}))

vi.mock('@tanstack/react-router', () => ({
  useLocation: () => ({ pathname: '/settings' }),
  Outlet: () => null,
  Navigate: ({ to }: { to: string }) => <div data-testid="navigate" data-to={to} />,
  Link: ({ children, to, className }: { children: ReactNode; to: string; className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}))
vi.mock('../../stores/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown) => select({ user: state.user }),
}))
vi.mock('../../lib/shell-context', () => ({
  useShell: () => ({ activeSchool: { ...schoolRow('scoggins') } }),
}))
vi.mock('../../hooks/useShellLayout', () => ({ useShellLayout: () => state.layout }))
vi.mock('../../hooks/useCurrentUserAvatar', () => ({ useCurrentUserAvatar: () => undefined }))
vi.mock('../../hooks/useSettingsPreviews', () => ({
  useSettingsPreviews: () => ({
    'my-account': { text: 'Organization admin' },
    preferences: { text: 'Light · English' },
    security: { text: 'Two-step off', tone: 'warning' },
    'workspace-settings': { text: 'NPR · Asia/Kathmandu · BS' },
  }),
}))
// The ABAC filter has its own tests; here it is the same rules over the real config.
vi.mock('../../hooks/useSecureNavItems', () => ({
  useSecureNavGroups: (groups: NavItemGroup[]) =>
    groups
      .map((g) => ({
        ...g,
        items: g.items.filter((item) => {
          const user = state.user!
          if (item.permission && !state.granted.has(`${item.permission.resource}:${item.permission.action}`)) return false
          if (item.tenantRoles && !item.tenantRoles.includes(user.globalRole)) return false
          return !item.visibleTo || item.visibleTo(user, SCHOOLS.scoggins.id)
        }),
      }))
      .filter((g) => g.items.length > 0),
}))

import SettingsPage from '../SettingsPage'

const EVERYONE = ['settings:view']
const SCHOOL_STAFF = [...EVERYONE, 'settings:school:view', 'branding:view']

function renderAs(user: UserIdentity, granted: string[]) {
  state.user = user
  state.granted = new Set(granted)
  render(<SettingsPage />)
}

const rowLinks = () => screen.getAllByRole('link').filter((a) => a.getAttribute('href') !== '/privacy')

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(async () => {
  await i18n.changeLanguage('en')
  state.layout = 'phone-portrait'
})

describe('Settings root — phone', () => {
  it('an organization admin gets exactly ten rows in You, This school, Organization and Activity log', () => {
    renderAs(PERSONAS.orgAdmin, SCHOOL_STAFF)
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['YOU', 'THIS SCHOOL', 'ORGANIZATION'])
    expect(rowLinks().map((a) => a.getAttribute('href'))).toEqual([
      '/settings/account',
      '/settings/preferences',
      '/settings/security',
      '/settings/school',
      '/settings/school/year',
      '/settings/school/attendance',
      '/settings/branding',
      '/settings/workspace',
      '/settings/organization',
      '/settings/audit',
    ])
  })

  it('never shows a link twice, nor the rows that moved out of Settings', () => {
    renderAs(PERSONAS.orgAdmin, SCHOOL_STAFF)
    const hrefs = rowLinks().map((a) => a.getAttribute('href'))
    expect(new Set(hrefs).size).toBe(hrefs.length)
    for (const gone of ['/settings/access', '/settings/roles', '/settings/school/grades', '/settings/school/rooms', '/finance/configuration/fee-structures']) {
      expect(hrefs).not.toContain(gone)
    }
  })

  it('opens with the person, shows live previews, and flags two-step off', () => {
    renderAs(PERSONAS.orgAdmin, SCHOOL_STAFF)
    const profile = rowLinks()[0]
    expect(profile).toHaveTextContent(PERSONAS.orgAdmin.displayName!)
    expect(profile).toHaveTextContent('Organization admin')
    expect(screen.getByRole('link', { name: /Preferences/ })).toHaveTextContent('Light · English')
    expect(screen.getByText('Two-step off').className).toContain('--state-warning-fg')
    expect(screen.getByRole('link', { name: /Workspace/ })).toHaveTextContent('NPR · Asia/Kathmandu · BS')
  })

  it('says under each group what it controls and who it affects', () => {
    renderAs(PERSONAS.orgAdmin, SCHOOL_STAFF)
    expect(screen.getByText(/Applies to Scoggins Middle School, the school picked at the top/)).toBeInTheDocument()
    expect(screen.getByText('Applies to every school in your organization.')).toBeInTheDocument()
    expect(screen.getByText('Who changed what, and when, in every school.')).toBeInTheDocument()
  })

  it('a principal gets the school group and the school’s Activity log, no Organization group', () => {
    renderAs(PERSONAS.principal, SCHOOL_STAFF)
    expect(screen.queryByRole('heading', { name: 'ORGANIZATION' })).not.toBeInTheDocument()
    expect(within(screen.getByRole('link', { name: /Activity log/ })).getByText('Activity log')).toBeInTheDocument()
    expect(screen.getByText('Who changed what, and when, at Scoggins Middle School.')).toBeInTheDocument()
  })

  it('a teacher gets only You', () => {
    renderAs(PERSONAS.teacher, EVERYONE)
    expect(rowLinks().map((a) => a.getAttribute('href'))).toEqual(['/settings/account', '/settings/preferences', '/settings/security'])
  })
})

describe('Settings root — tablet and desktop', () => {
  it.each(['tablet', 'desktop'])('%s opens Your profile; the sidebar is the list', (layout) => {
    state.layout = layout
    renderAs(PERSONAS.orgAdmin, SCHOOL_STAFF)
    expect(screen.getByTestId('navigate')).toHaveAttribute('data-to', '/settings/account')
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })
})
