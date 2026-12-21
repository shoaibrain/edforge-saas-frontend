/**
 * The tablet shell (P-4, S7-02): from 768 to 1023 px the shell draws the top
 * bar and the sidebar folded to its 68 px rail; from 1024 px the sidebar open.
 * What the rail draws per persona is the folded case in Sidebar.test.tsx.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setDesktop, setTablet } from '../../../../../../test-utils/phone'

const state = vi.hoisted(() => ({ path: '/home', user: null as Record<string, unknown> | null, hidden: [] as string[], counts: {} as Record<string, number> }))

// Search has its own tests (search/__tests__); the layout only needs it out of the way.
vi.mock('../../search/GlobalSearch', () => ({ GlobalSearch: () => null }))
vi.mock('@tanstack/react-router', () => ({
  // As the router does: any link to the current URL comes back marked as the page.
  useLinkProps: ({ to }: { to: string }) => ({ href: to, ...(to === state.path ? { 'aria-current': 'page', 'data-status': 'active', className: 'active' } : {}) }),
  useRouter: () => ({ history: { back: () => undefined } }),
  useNavigate: () => () => undefined,
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { pathname: state.path, search: {}, searchStr: '' } }),
  Link: ({ to, children, activeOptions: _activeOptions, ...rest }: { to: string; children: ReactNode; activeOptions?: unknown }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}))
// The badges' counts, as the cache would hold them (S7-09).
vi.mock('../../../hooks/useDockCounts', () => ({ useDockCounts: () => state.counts }))
vi.mock('../../../stores/auth.store', () => ({ useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: state.user }) }))
vi.mock('../../../stores/app.store', () => ({
  useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-1', isSchoolTransitioning: false }),
}))
vi.mock('../../../hooks/useSecureNavItems', () => ({
  useSecureNavGroups: (groups: Array<{ items: Array<{ id: string }> }>) =>
    groups.map((g) => ({ ...g, items: g.items.filter((i) => !state.hidden.includes(i.id)) })).filter((g) => g.items.length > 0),
}))
vi.mock('../../../hooks/useFocusManagement', () => ({ useRouteFocus: () => undefined, useRouteAnnouncement: () => undefined }))
vi.mock('../../../hooks/usePhoneChrome', () => ({ usePhoneChrome: () => null }))
vi.mock('../../../hooks/useTextEntryFocused', () => ({ useTextEntryFocused: () => false }))
vi.mock('../../../lib/app-modules', () => ({ preloadAppModules: () => undefined, shouldPreloadOnIdle: () => false }))
vi.mock('../AppStartLoader', () => ({ endAppStart: () => undefined }))
vi.mock('../SchoolTransitionOverlay', () => ({ SchoolTransitionOverlay: () => null }))
vi.mock('../SignOutGuard', () => ({ SignOutGuard: () => null }))
vi.mock('../TopBar', () => ({ TopBar: ({ kind }: { kind: string }) => <header data-kind={kind} />, usePageTitle: () => '' }))
vi.mock('../../../hooks/useTouchWide', () => ({ useTouchWide: () => false }))
vi.mock('../Sidebar', () => ({
  Sidebar: ({ folded }: { folded?: boolean }) => <aside data-shell-sidebar="" data-folded={folded ? 'true' : undefined} />,
}))

import { AppShell } from '../AppShell'

const ADMIN = { userId: 'u-1', name: 'Asha Admin', globalRole: 'TenantAdmin', assignments: {} }
function shell(path: string, user: Record<string, unknown>, counts: Record<string, number> = {}) {
  Object.assign(state, { path, user, hidden: [], counts })
  return render(
    <AppShell>
      <p>page</p>
    </AppShell>,
  )
}

const side = () => document.querySelector('[data-shell-sidebar]')

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
afterEach(() => resetViewport())

describe.each([820, 1023])('tablet shell at %i px', (width) => {
  it('with a pointer draws the top bar and the sidebar folded to its rail', () => {
    setTablet({ width })
    shell('/home', ADMIN)
    expect(document.querySelector('header')).toHaveAttribute('data-kind', 'wide')
    expect(side()).toHaveAttribute('data-folded', 'true')
  })
})

it('from 1024 px the shell draws the sidebar open', () => {
  setDesktop({ width: 1024 })
  shell('/home', ADMIN)
  expect(side()).not.toBeNull()
  expect(side()).not.toHaveAttribute('data-folded')
})
