/**
 * The desktop sidebar folds to the icon rail and back (Round 4 C-10): from the
 * top bar's toggle or ⌘\ / Ctrl+\, remembered across visits, folded by default
 * on the calendar below 1280 px. A tablet with a pointer always has the rail
 * and no toggle.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'

const env = vi.hoisted(() => ({ layout: 'desktop' as 'desktop' | 'tablet', path: '/home', wide: true }))

// Search has its own tests (search/__tests__); the layout only needs it out of the way.
vi.mock('../../search/GlobalSearch', () => ({ GlobalSearch: () => null, SearchButton: () => null, PhoneSearchField: () => null }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => () => undefined,
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { pathname: env.path, search: {} } }),
}))
vi.mock('@edforge/ui', async (importOriginal) => ({ ...(await importOriginal<object>()), useMediaQuery: () => env.wide }))
vi.mock('../../../hooks/useShellLayout', () => ({ useShellLayout: () => env.layout }))
vi.mock('../../../hooks/useFocusManagement', () => ({ useRouteFocus: () => undefined, useRouteAnnouncement: () => undefined }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (selector: (s: unknown) => unknown) => selector({ isSchoolTransitioning: false }) }))
vi.mock('../../../lib/app-modules', () => ({ preloadAppModules: () => undefined, shouldPreloadOnIdle: () => false }))
vi.mock('../AppStartLoader', () => ({ endAppStart: () => undefined }))
vi.mock('../SchoolTransitionOverlay', () => ({ SchoolTransitionOverlay: () => null }))
vi.mock('../SignOutGuard', () => ({ SignOutGuard: () => null }))
vi.mock('../Sidebar', () => ({ Sidebar: () => <aside data-testid="sidebar" /> }))
vi.mock('../IconRail', () => ({ IconRail: () => <aside data-testid="rail" /> }))
vi.mock('../../../hooks/useTouchWide', () => ({ useTouchWide: () => false }))
vi.mock('../SchoolSwitcher', () => ({ SchoolSwitcher: () => null }))
vi.mock('../AccountSheet', () => ({ AccountAvatarButton: () => null, AccountSheet: () => null }))
vi.mock('../Dock', () => ({ Dock: () => null }))
vi.mock('../TopBar', () => ({
  TopBar: ({ sidebar }: { sidebar?: { collapsed: boolean; onToggle: () => void } }) =>
    sidebar ? (
      <button type="button" onClick={sidebar.onToggle}>
        {sidebar.collapsed ? 'Show sidebar' : 'Hide sidebar'}
      </button>
    ) : null,
}))

import { AppShell } from '../AppShell'
import { SIDEBAR_STORAGE_KEY, useSidebarCollapseStore } from '../../../stores/sidebar-collapse.store'

const shell = () => render(<AppShell><p>page</p></AppShell>)

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  env.layout = 'desktop'
  env.path = '/home'
  env.wide = true
  localStorage.clear()
  useSidebarCollapseStore.setState({ collapsed: null })
})

afterEach(() => vi.restoreAllMocks())

describe('the collapsible desktop sidebar', () => {
  it('opens by default and folds to the rail from the toggle, and remembers it', () => {
    shell()
    expect(screen.getByTestId('sidebar')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Hide sidebar' }))
    expect(screen.getByTestId('rail')).toBeInTheDocument()
    expect(screen.queryByTestId('sidebar')).not.toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem(SIDEBAR_STORAGE_KEY) ?? '{}').state).toEqual({ collapsed: true })
  })

  it('folds and opens with Cmd or Ctrl and backslash', () => {
    shell()
    act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: '\\', ctrlKey: true })))
    expect(screen.getByTestId('rail')).toBeInTheDocument()
    act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: '\\', metaKey: true })))
    expect(screen.getByTestId('sidebar')).toBeInTheDocument()
  })

  it('folds by default on the calendar below 1280 px, until the person opens it', () => {
    env.path = '/calendar'
    env.wide = false
    shell()
    expect(screen.getByTestId('rail')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Show sidebar' }))
    expect(screen.getByTestId('sidebar')).toBeInTheDocument()
  })

  it('a tablet always has the rail and no toggle', () => {
    env.layout = 'tablet'
    useSidebarCollapseStore.setState({ collapsed: false })
    shell()
    expect(screen.getByTestId('rail')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /sidebar/ })).not.toBeInTheDocument()
    act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: '\\', ctrlKey: true })))
    expect(useSidebarCollapseStore.getState().collapsed).toBe(false)
  })
})
