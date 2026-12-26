/**
 * Settings root (#711 HIG Settings, #717 A1 G1): on phones a pushed screen
 * ("‹ Today") with the groups You, This school and Organization (Activity log
 * joins the Organization group), value previews and group footers, ten rows
 * at most, no link twice; on tablet/desktop /settings opens Your profile (the
 * sidebar is the master list).
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { setPhone, setLandscapePhone, resetViewport } from '../../../../../test-utils/phone'
import { i18n, initI18n } from '@edforge/i18n'
import type { UserIdentity } from '@edforge/types'
import { PERSONAS, SCHOOLS, schoolRow } from '@/test/personas'
import type { NavItemGroup } from '../../config/sidebar-modules'

const state = vi.hoisted(() => ({
  user: null as UserIdentity | null,
  granted: new Set<string>(),
  layout: 'phone' as string,
  navigate: vi.fn(),
}))

vi.mock('@tanstack/react-router', () => ({
  useLocation: () => ({ pathname: '/settings' }),
  useNavigate: () => state.navigate,
  Outlet: () => null,
  Navigate: ({ to }: { to: string }) => <div data-testid="navigate" data-to={to} />,
}))
vi.mock('../../stores/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown) => select({ user: state.user }),
}))
vi.mock('../../lib/shell-context', () => ({
  useShell: () => ({ activeSchool: { ...schoolRow('scoggins'), status: 'active' } }),
}))
vi.mock('@edforge/ui', async (importOriginal) => ({ ...(await importOriginal<object>()), useBreakpoint: () => state.layout }))
vi.mock('../../hooks/useCurrentUserAvatar', () => ({ useCurrentUserAvatar: () => undefined }))
vi.mock('../../hooks/useSettingsPreviews', () => ({
  useSettingsPreviews: () => ({
    'my-account': { text: 'Organization admin' },
    preferences: { text: 'Light · English' },
    security: { text: 'Two-step off', tone: 'warning' },
    'workspace-settings': { text: 'NPR · Nepal time' },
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
          if (item.requiresFeature) return false // no server switch is on here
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

const rowLinks = () => screen.getAllByRole('listitem').flatMap((li) => within(li).queryAllByRole('link'))

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(async () => {
  await i18n.changeLanguage('en')
  state.layout = 'phone'
  state.navigate.mockReset()
  setPhone()
})

afterEach(() => resetViewport())

describe('Settings root — phone', () => {
  it('an organization admin gets exactly ten rows in You, This school, Organization (with People & access, Roles inside it) and Activity log', () => {
    renderAs(PERSONAS.orgAdmin, SCHOOL_STAFF)
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Today' })).toHaveAttribute('href', '/home')
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['YOU', 'THIS SCHOOL', 'ORGANIZATION'])
    expect(rowLinks().map((a) => a.getAttribute('href'))).toEqual([
      '/settings/account',
      '/settings/preferences',
      '/settings/security',
      '/settings/school',
      '/settings?view=student-photos',
      '/settings?view=transport-rules',
      '/settings/workspace',
      '/settings/organization',
      '/settings/organization/access',
      '/settings/audit',
    ])
  })

  it('never shows a link twice, nor the rows that moved out of Settings', () => {
    renderAs(PERSONAS.orgAdmin, SCHOOL_STAFF)
    const hrefs = rowLinks().map((a) => a.getAttribute('href'))
    expect(new Set(hrefs).size).toBe(hrefs.length)
    for (const gone of ['/settings/access', '/settings/roles', '/settings/school/grades', '/settings/school/rooms', '/settings/school/year', '/finance/configuration/fee-structures']) {
      expect(hrefs).not.toContain(gone)
    }
  })

  it('held sideways, the school year is not a Settings row either: it is set up in Academics (S2-12)', () => {
    setLandscapePhone()
    renderAs(PERSONAS.orgAdmin, SCHOOL_STAFF)
    expect(rowLinks().map((a) => a.getAttribute('href'))).not.toContain('/settings/school/year')
  })

  it('opens with the person, shows live previews, and flags two-step off', () => {
    renderAs(PERSONAS.orgAdmin, SCHOOL_STAFF)
    const profile = rowLinks()[0]
    expect(profile).toHaveTextContent(PERSONAS.orgAdmin.displayName!)
    expect(profile).toHaveTextContent('Organization admin')
    expect(screen.getByRole('link', { name: /Preferences/ })).toHaveTextContent('Light · English')
    expect(screen.getByText('Two-step off').className).toContain('--state-warning-fg')
    expect(screen.getByRole('link', { name: /Workspace/ })).toHaveTextContent('NPR · Nepal time')
  })

  it('shows the school itself as the first This school row, with its status', () => {
    renderAs(PERSONAS.orgAdmin, SCHOOL_STAFF)
    const school = screen.getByRole('link', { name: /Scoggins Middle School/ })
    expect(school).toHaveAttribute('href', '/settings/school')
    expect(school).toHaveTextContent('Open')
  })

  it('Activity log sits in the Organization group on a phone', () => {
    renderAs(PERSONAS.orgAdmin, SCHOOL_STAFF)
    const org = screen.getByRole('heading', { name: 'ORGANIZATION' }).closest('section')!
    expect(within(org).getByRole('link', { name: /Activity log/ })).toHaveAttribute('href', '/settings/audit')
  })

  it('a row navigates inside the app', () => {
    renderAs(PERSONAS.orgAdmin, SCHOOL_STAFF)
    fireEvent.click(screen.getByRole('link', { name: /Preferences/ }))
    expect(state.navigate).toHaveBeenCalledWith({ to: '/settings/preferences' })
  })

  it('says under each group what it controls and who it affects', () => {
    renderAs(PERSONAS.orgAdmin, SCHOOL_STAFF)
    expect(screen.getByText(/Applies to Scoggins Middle School, the school picked at the top/)).toBeInTheDocument()
    expect(screen.getByText('Applies to every school in your organization.')).toBeInTheDocument()
  })

  it('a principal gets the school group and the school’s Activity log, no Organization group', () => {
    renderAs(PERSONAS.principal, SCHOOL_STAFF)
    expect(screen.queryByRole('heading', { name: 'ORGANIZATION' })).not.toBeInTheDocument()
    const school = screen.getByRole('heading', { name: 'THIS SCHOOL' }).closest('section')!
    expect(within(school).getByRole('link', { name: /Activity log/ })).toBeInTheDocument()
  })

  it('a teacher gets only You', () => {
    renderAs(PERSONAS.teacher, EVERYONE)
    expect(rowLinks().map((a) => a.getAttribute('href'))).toEqual(['/settings/account', '/settings/preferences', '/settings/security'])
  })
})

describe('Settings root — tablet and desktop', () => {
  it.each(['tablet', 'desktop'])('%s opens Your profile; the sidebar is the list', (layout) => {
    state.layout = layout
    resetViewport()
    renderAs(PERSONAS.orgAdmin, SCHOOL_STAFF)
    expect(screen.getByTestId('navigate')).toHaveAttribute('data-to', '/settings/account')
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })
})
