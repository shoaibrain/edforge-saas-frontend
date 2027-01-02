/**
 * The one search (FS-17, CommandBar card): opens from ⌘K / Ctrl+K and from the
 * search channel's `openSearch()` (the chrome's bar field and dock circle,
 * Today's pull-down); before typing it offers the usual
 * jobs, Needs you and Recently opened; typed, it groups results in everyday
 * words, at most three a group, and the picked row opens up with its next step.
 * Keyboard only and screen-reader complete; a portal user sees only portal pages.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render as renderPlain, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactElement, ReactNode } from 'react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
import en from '@edforge/i18n/locales/en/nav.json'
import ne from '@edforge/i18n/locales/ne/nav.json'
import type { SchoolRecords } from '../useSchoolRecords'

const navigate = vi.hoisted(() => vi.fn())
const state = vi.hoisted(() => ({ layout: 'desktop' as string, unchecked: false }))

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { pathname: '/home' } }),
}))
vi.mock('../../../stores/auth.store', () => ({ useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: { userId: 'u-1', globalRole: 'TenantAdmin', assignments: {} }, sessionUnchecked: state.unchecked }) }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../hooks/useTextEntryFocused', () => ({ useTextEntryFocused: () => false }))
vi.mock('@edforge/abac', async (importOriginal) => ({ ...(await importOriginal<object>()), usePermissionCheck: () => () => true }))
vi.mock('@edforge/ui', async (importOriginal) => ({ ...(await importOriginal<object>()), useBreakpoint: () => state.layout, useIsPhone: () => state.layout === 'phone' }))
vi.mock('../useNeedsYou', () => ({ useNeedsYou: () => ({ needs: [], jobs: [] }) }))
vi.mock('../useSchoolRecords', () => ({
  useSchoolRecords: (): SchoolRecords => ({ searched: [], matched: [], loose: [], more: new Set(), loading: false, failed: false, off: false, retry: () => {} }),
}))

import { isSearchAvailable } from '@edforge/config/search-channel'
import { searchRecentKey } from '@edforge/config/user-storage'
import { GlobalSearch, openSearch } from '../GlobalSearch'
import { closeSearch, useSearchStore } from '../search-store'

const client = new QueryClient()
const render = (ui: ReactElement) => renderPlain(ui, { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> })

beforeAll(async () => {
  await initI18n().changeLanguage('en')
  // The panel is its own chunk; load it once so the first test doesn't time its transform.
  await import('../SearchSurfaceV2')
})
beforeEach(() => {
  state.layout = 'desktop'
  state.unchecked = false
  localStorage.clear()
})
afterEach(() => {
  act(() => useSearchStore.setState({ open: false, opener: null, published: null }))
  cleanup()
})

const combobox = () => screen.getByRole('combobox', { name: 'Search for a student, parent, teacher, class or invoice' })
async function openWithKeys(name = 'Search') {
  render(<GlobalSearch />)
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
  return screen.findByRole('dialog', { name })
}
describe('opening and closing', () => {
  it('opens on Ctrl+K with the field focused, named for what it finds', async () => {
    const dialog = await openWithKeys()
    expect(within(dialog).getByRole('combobox')).toHaveFocus()
    expect(combobox()).toHaveAttribute('aria-expanded', 'true')
    expect(combobox()).toHaveAttribute('aria-controls', within(dialog).getByRole('listbox').id)
  })

  it('leaves "/" to a page that already answers it, such as Calendar\'s own search', async () => {
    render(<GlobalSearch />)
    const own = (e: KeyboardEvent) => e.key === '/' && e.preventDefault()
    document.addEventListener('keydown', own)
    fireEvent.keyDown(document.body, { key: '/' })
    document.removeEventListener('keydown', own)
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.keyDown(document.body, { key: '/' })
    expect(await screen.findByRole('dialog', { name: 'Search' })).toBeInTheDocument()
  })

  it('registers with the search channel while mounted, so the chrome draws its search controls', () => {
    expect(isSearchAvailable()).toBe(false)
    const { unmount } = render(<GlobalSearch />)
    expect(isSearchAvailable()).toBe(true)
    unmount()
    expect(isSearchAvailable()).toBe(false)
  })

  it('opens from a chrome control through the channel, and Escape gives that control focus back', async () => {
    const user = userEvent.setup()
    render(
      <>
        <button type="button" data-dock-search="" onClick={() => openSearch()}>
          Search
        </button>
        <GlobalSearch />
      </>,
    )
    const circle = screen.getByRole('button', { name: 'Search' })
    await user.click(circle)
    expect(await screen.findByRole('dialog', { name: 'Search' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(useSearchStore.getState().open).toBe(false)
    await waitFor(() => expect(circle).toHaveFocus())
  })

  it('gives focus back to a pressed control that the browser did not focus (Safari, iOS)', async () => {
    render(
      <>
        <button type="button" onClick={() => openSearch()}>
          Search
        </button>
        <GlobalSearch />
      </>,
    )
    const circle = screen.getByRole('button', { name: 'Search' })
    fireEvent.pointerDown(circle)
    fireEvent.click(circle)
    expect(circle).not.toHaveFocus()
    expect(await screen.findByRole('dialog', { name: 'Search' })).toBeInTheDocument()
    act(() => closeSearch())
    await waitFor(() => expect(circle).toHaveFocus())
  })

  it('gives focus to the dock circle drawn in place of the one that opened it (the phone dock hides while typing)', async () => {
    const user = userEvent.setup()
    const Circle = () => (
      <button type="button" data-dock-search="" onClick={() => openSearch()}>
        Search
      </button>
    )
    const { rerender } = render(
      <>
        <Circle key="a" />
        <GlobalSearch />
      </>,
    )
    await user.click(screen.getByRole('button', { name: 'Search' }))
    await screen.findByRole('dialog', { name: 'Search' })
    rerender(
      <>
        <Circle key="b" />
        <GlobalSearch />
      </>,
    )
    act(() => closeSearch())
    await waitFor(() => expect(document.querySelector('[data-dock-search]')).toHaveFocus())
  })

  it('opens from openSearch() with nothing to return to (Today\'s pull-down)', async () => {
    render(<GlobalSearch />)
    act(() => {
      expect(openSearch()).toBe(true)
    })
    expect(await screen.findByRole('dialog', { name: 'Search' })).toBeInTheDocument()
    act(() => closeSearch())
  })

  it.each(['phone', 'tablet'])('on a touch screen (%s) the field keeps focus and the surface keeps the dock', async (layout) => {
    state.layout = layout
    const mm = window.matchMedia
    window.matchMedia = ((q: string) => ({ matches: q.includes('coarse'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as typeof window.matchMedia
    try {
      const user = userEvent.setup()
      render(
        <>
          <button type="button" data-dock-search="" onClick={() => openSearch()}>
            Search
          </button>
          <GlobalSearch />
        </>,
      )
      await user.click(screen.getByRole('button', { name: 'Search' }))
      const dialog = await screen.findByRole('dialog', { name: 'Search' })
      await act(() => new Promise((r) => setTimeout(r, 50)))
      expect(combobox()).toHaveFocus()
      expect(combobox().closest('[data-search-surface]')).toBe(dialog)
      await user.keyboard('bill')
      expect(combobox()).toHaveValue('bill')
    } finally {
      window.matchMedia = mm
    }
  })

  it('is a full-height sheet with a plain Cancel on a phone', async () => {
    state.layout = 'phone'
    const user = userEvent.setup()
    await openWithKeys()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(useSearchStore.getState().open).toBe(false)
  })
})

describe('names kept on this device', () => {
  const keep = () => localStorage.setItem(searchRecentKey('school-1'), JSON.stringify([{ key: 'student:s1', kind: 'student', title: 'Ethan Carter', href: '/academics/students/s1', person: true }]))

  it('lists what was recently opened', async () => {
    keep()
    await openWithKeys()
    expect(screen.getByText('Ethan Carter')).toBeInTheDocument()
  })

  it('lists no names while an expired sign-in cannot be checked', async () => {
    keep()
    state.unchecked = true
    await openWithKeys()
    expect(screen.queryByText('Ethan Carter')).not.toBeInTheDocument()
  })
})

describe('copy', () => {
  it('has every search string in English and Nepali', () => {
    const keys = (o: object, p = ''): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${p}${k}.`) : [`${p}${k}`]))
    expect(keys((ne as { search: object }).search).sort()).toEqual(keys((en as { search: object }).search).sort())
  })

})

describe('first paint', () => {
  it('mounts nothing until search first opens, then keeps the panel so it can close', async () => {
    render(<GlobalSearch />)
    expect(screen.queryByRole('dialog')).toBeNull()
    act(() => openSearch())
    expect(await screen.findByRole('dialog', { name: 'Search' })).toBeInTheDocument()
    act(() => closeSearch())
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    act(() => openSearch())
    expect(await screen.findByRole('dialog', { name: 'Search' })).toBeInTheDocument()
  })
})
