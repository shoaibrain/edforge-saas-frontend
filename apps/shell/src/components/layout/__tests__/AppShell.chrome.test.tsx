/**
 * The shell honours the chrome a page declares (#717 plan §1.3, constraint
 * C1): a root page gets the root header with its caption, title and trailing
 * action; a pushed page draws its own bar and the shell header goes; a page
 * with a bottom bar hides the tab bar. A page that declares nothing keeps
 * today's header.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetViewport, setPhone } from '../../../../../../test-utils/phone'
import { render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { GalleryVerticalEnd } from 'lucide-react'
import { initI18n } from '@edforge/i18n'
import { MobilePageFrame } from '@edforge/ui'

const layout = vi.hoisted(() => ({ current: 'phone-portrait' as 'phone-portrait' | 'phone-landscape' }))

vi.mock('@tanstack/react-router', () => ({
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { pathname: '/finance', search: {} } }),
  Link: ({ to, children, ...rest }: { to: string; children: ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('../../../hooks/useShellLayout', () => ({ useShellLayout: () => layout.current }))
vi.mock('../../../hooks/useFocusManagement', () => ({ useRouteFocus: () => undefined, useRouteAnnouncement: () => undefined }))
vi.mock('../../../hooks/useSidebarModule', () => ({
  useSidebarModule: () => ({
    moduleId: 'finance',
    isSubModule: true,
    config: { title: 'Finance', groups: [{ id: 'main', items: [{ id: 'finance-home', label: 'Overview', icon: GalleryVerticalEnd, href: '/finance' }] }] },
  }),
  useActiveNavItem: () => 'finance-home',
  usePathname: () => '/finance',
}))
vi.mock('../../../hooks/useSecureNavItems', () => ({ useSecureNavGroups: (groups: unknown) => groups }))
vi.mock('../../../stores/app.store', () => ({
  useAppStore: (selector: (s: unknown) => unknown) => selector({ isSchoolTransitioning: false }),
}))
vi.mock('../../../lib/app-modules', () => ({ preloadAppModules: () => undefined, shouldPreloadOnIdle: () => false }))
vi.mock('../AppStartLoader', () => ({ endAppStart: () => undefined }))
vi.mock('../SchoolTransitionOverlay', () => ({ SchoolTransitionOverlay: () => null }))
vi.mock('../Sidebar', () => ({ Sidebar: () => null }))
vi.mock('../Header', () => ({ Header: () => null }))
vi.mock('../TabBar', () => ({ TabBar: ({ layout: variant }: { layout: string }) => <nav aria-label="Main" data-layout={variant} /> }))
vi.mock('../UserMenu', () => ({ UserMenu: () => <button type="button">Your account</button> }))

import { AppShell } from '../AppShell'

const tabBar = () => screen.queryByRole('navigation', { name: 'Main' })
/** Portrait has no top bar: the shell's header is the first thing in the scrolling page. */
const pageTop = () => screen.getByRole('main').querySelector('header') as HTMLElement

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  setPhone()
  layout.current = 'phone-portrait'
})

afterEach(() => {
  vi.restoreAllMocks()
  resetViewport()
})

describe('AppShell phone chrome', () => {
  it('in portrait a page that declares nothing gets its section menu at the top of the page, not a fixed bar, and no avatar', () => {
    render(
      <AppShell>
        <MobilePageFrame title="Payments">
          <p>list</p>
        </MobilePageFrame>
      </AppShell>,
    )
    const header = pageTop()
    expect(document.querySelectorAll('header')).toHaveLength(1)
    expect(within(header).getByRole('button', { name: /^Finance sections/ })).toBeInTheDocument()
    expect(within(header).queryByRole('button', { name: 'Your account' })).not.toBeInTheDocument()
    expect(tabBar()).toBeInTheDocument()
  })

  it('a root page gets its caption, its title as the h1 and its trailing action at the top of the page, with no avatar', () => {
    render(
      <AppShell>
        <MobilePageFrame chrome="root" title="Finance" caption="Hillside School · year 2083" trailing={<button type="button">Take a payment</button>}>
          <p>overview</p>
        </MobilePageFrame>
      </AppShell>,
    )
    const header = pageTop()
    expect(document.querySelectorAll('header')).toHaveLength(1)
    expect(within(header).getByText('Hillside School · year 2083')).toBeInTheDocument()
    expect(within(header).getByRole('heading', { level: 1, name: 'Finance' })).toBeInTheDocument()
    // On a module's section root, the title opens the section sheet.
    expect(within(header).getByRole('button', { name: /^Finance sections, now Finance/ })).toHaveAttribute('aria-haspopup', 'dialog')
    const slot = header.querySelector('[data-phone-bar-slot="trailing"]')!
    expect(within(slot as HTMLElement).getByRole('button', { name: 'Take a payment' })).toBeInTheDocument()
    expect(within(header).queryByRole('button', { name: 'Your account' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(tabBar()).toBeInTheDocument()
  })

  it('a pushed page draws its own bar: the shell header goes, the tab bar stays', () => {
    render(
      <AppShell>
        <MobilePageFrame chrome="pushed" title="Payments" back={{ label: 'Finance', href: '/finance' }}>
          <p>list</p>
        </MobilePageFrame>
      </AppShell>,
    )
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Finance' })).toHaveAttribute('href', '/finance')
    expect(tabBar()).toBeInTheDocument()
  })

  it('a page with a bottom bar hides the tab bar', () => {
    render(
      <AppShell>
        <MobilePageFrame chrome="pushed" title="Take attendance" back={{ label: 'Class 5 A', href: '/c' }} bottomBar={<div>save</div>}>
          <p>roll</p>
        </MobilePageFrame>
      </AppShell>,
    )
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(tabBar()).not.toBeInTheDocument()
  })

  it('in landscape a pushed page keeps only the inline tabs in the top bar', () => {
    layout.current = 'phone-landscape'
    render(
      <AppShell>
        <MobilePageFrame chrome="pushed" title="Payments" back={{ label: 'Finance', href: '/finance' }}>
          <p>list</p>
        </MobilePageFrame>
      </AppShell>,
    )
    const header = screen.getByRole('banner')
    expect(within(header).getByRole('navigation', { name: 'Main' })).toHaveAttribute('data-layout', 'inline')
    expect(within(header).queryByRole('button', { name: 'Your account' })).not.toBeInTheDocument()
    expect(within(header).queryByRole('button', { name: /sections/ })).not.toBeInTheDocument()
  })
})
