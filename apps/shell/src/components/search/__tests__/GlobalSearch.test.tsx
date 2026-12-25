/**
 * The one search (FS-17, CommandBar card): opens from ⌘K / Ctrl+K and from the
 * search channel's `openSearch()` (the chrome's bar field and dock circle,
 * Today's pull-down); before typing it offers the usual
 * jobs, Needs you and Recently opened; typed, it groups results in everyday
 * words, at most three a group, and the picked row opens up with its next step.
 * Keyboard only and screen-reader complete; a portal user sees only portal pages.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
import en from '@edforge/i18n/locales/en/nav.json'
import ne from '@edforge/i18n/locales/ne/nav.json'
import type { RecordGroup, SearchRecords } from '../useSearchRecords'
import type { SearchHit } from '../../../lib/global-search'

const state = vi.hoisted(() => ({
  user: null as Record<string, unknown> | null,
  hidden: [] as string[],
  path: '/home',
  layout: 'desktop' as string,
  records: null as unknown as SearchRecords,
  needs: [] as SearchHit[],
  understood: null as unknown,
}))
const navigate = vi.hoisted(() => vi.fn())
const recordsEnabled = vi.hoisted(() => [] as boolean[])

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { pathname: state.path } }),
}))
vi.mock('../../../stores/auth.store', () => ({ useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: state.user }) }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../hooks/useSecureNavItems', () => ({
  useSecureNavItems: (items: Array<{ id: string }>) => items.filter((i) => !state.hidden.includes(i.id)),
}))
// The v1 CommandBar; the v2 frame's search is SearchSurfaceV2.test.tsx.
vi.mock('../../../config/nav-v2', async (importOriginal) => ({ ...(await importOriginal<object>()), v2FrameOn: () => false }))
vi.mock('../../../hooks/useTextEntryFocused', () => ({ useTextEntryFocused: () => false }))
vi.mock('@edforge/ui', async (importOriginal) => ({ ...(await importOriginal<object>()), useBreakpoint: () => state.layout }))
vi.mock('../useSearchNeeds', () => ({ useSearchNeeds: () => state.needs }))
vi.mock('../useSearchRecords', () => ({
  MIN_RECORD_QUERY: 2,
  GROUP_MAX: 3,
  useSearchRecords: (understood: unknown, enabled: boolean) => {
    state.understood = understood
    recordsEnabled.push(enabled)
    return state.records
  },
}))

import { isSearchAvailable } from '@edforge/config/search-channel'
import { GlobalSearch, openSearch } from '../GlobalSearch'
import { closeSearch, useSearchStore } from '../search-store'

const ADMIN = { userId: 'u-1', globalRole: 'TenantAdmin', assignments: {} }
const PARENT = { userId: 'u-9', globalRole: 'StandardUser', assignments: { 'school-1': 'Parent' } }
const STUDENT = { userId: 'u-8', globalRole: 'StandardUser', assignments: { 'school-1': 'Student' } }

const student = (id: string, title: string, extra: Partial<SearchHit> = {}): SearchHit => ({
  key: `student:${id}`,
  kind: 'student',
  title,
  detail: 'Grade 6 B',
  href: `/academics/students/${id}`,
  person: {},
  ...extra,
})
function records(groups: RecordGroup[] = [], extra: Partial<SearchRecords> = {}): SearchRecords {
  return { groups, sources: ['student', 'staff', 'invoice'], loading: false, failed: false, retry: vi.fn(), ...extra }
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
  // The panel is its own chunk; load it once so the first test doesn't time its transform.
  await import('../SearchPanel')
})
beforeEach(() => {
  Object.assign(state, { user: ADMIN, hidden: [], path: '/home', layout: 'desktop', records: records(), needs: [] })
  localStorage.clear()
  navigate.mockReset()
  recordsEnabled.length = 0
})
afterEach(() => {
  act(() => useSearchStore.setState({ open: false, opener: null, published: null }))
  cleanup()
})

const combobox = () => screen.getByRole('combobox', { name: 'Search for a name' })
async function openWithKeys(name = 'Search') {
  render(<GlobalSearch />)
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
  return screen.findByRole('dialog', { name })
}
async function typeIn(text: string) {
  const user = userEvent.setup()
  await user.type(combobox(), text)
  // People are read 150ms after typing stops.
  await act(() => new Promise((r) => setTimeout(r, 200)))
  return user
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

describe('before typing: never an empty box', () => {
  it('offers the role\'s usual jobs, Needs you in sentences and Recently opened as name buttons', async () => {
    state.needs = [{ key: 'need:x', kind: 'page', title: '2 classes haven’t taken attendance', detail: 'Academics', href: '/academics/classrooms' }]
    localStorage.setItem('edforge-search-recent:school-1', JSON.stringify([student('s1', 'Aarav Sharma')]))
    const user = userEvent.setup()
    const dialog = await openWithKeys()
    const jobs = within(dialog).getByRole('group', { name: 'Your usual jobs' })
    expect(within(jobs).getAllByRole('button').map((b) => b.textContent)).toEqual(['Admit a student', 'Bill students', 'Approve leave'])
    expect(within(dialog).getByRole('listbox', { name: 'Needs you' })).toBeInTheDocument()
    expect(within(dialog).getByRole('option', { name: '2 classes haven’t taken attendance Academics' })).toBeInTheDocument()
    const recent = within(dialog).getByRole('group', { name: 'Recently opened' })
    await user.click(within(recent).getByRole('button', { name: 'Aarav Sharma' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/academics/students/s1' })
  })

  it('drops a job the person may not do', async () => {
    state.hidden = ['action-invoices']
    const dialog = await openWithKeys()
    expect(within(within(dialog).getByRole('group', { name: 'Your usual jobs' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Admit a student', 'Approve leave', 'Take a payment'])
  })

  it('a Needs you sentence opens with the keyboard', async () => {
    state.needs = [{ key: 'need:x', kind: 'page', title: '3 invoices are waiting to be sent', detail: 'Finance', href: '/finance/invoices' }]
    await openWithKeys()
    fireEvent.keyDown(combobox(), { key: 'ArrowDown' })
    expect(combobox().getAttribute('aria-activedescendant')).toBe(screen.getByRole('option', { name: '3 invoices are waiting to be sent Finance' }).id)
    fireEvent.keyDown(combobox(), { key: 'Enter' })
    expect(navigate).toHaveBeenCalledWith({ to: '/finance/invoices' })
  })
})

describe('typed', () => {
  it('groups results in everyday words, at most three a group, then Show all', async () => {
    state.records = records([
      { source: 'student', hits: [student('s1', 'Aarav Sharma'), student('s2', 'Aarati Tamang'), student('s3', 'Aarohi Karki')], more: true, total: 5 },
      { source: 'staff', hits: [{ key: 'staff:t1', kind: 'staff', title: 'Aarati Poudel', detail: 'Nepali teacher', href: '/people/staff/t1', person: {} }], more: false },
    ])
    const dialog = await openWithKeys()
    await typeIn('aa')
    const list = within(dialog).getByRole('listbox', { name: 'Results' })
    expect(within(list).getByRole('group', { name: 'Students' })).toBeInTheDocument()
    expect(within(list).getByRole('group', { name: 'Staff' })).toBeInTheDocument()
    expect(within(list).getByRole('option', { name: 'Show all 5 students' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('4 results')
    fireEvent.keyDown(combobox(), { key: 'ArrowDown' })
    fireEvent.keyDown(combobox(), { key: 'ArrowDown' })
    fireEvent.keyDown(combobox(), { key: 'ArrowDown' })
    fireEvent.keyDown(combobox(), { key: 'ArrowDown' })
    fireEvent.keyDown(combobox(), { key: 'Enter' })
    expect(navigate).toHaveBeenCalledWith({ to: '/academics/students?q=aa' })
  })

  it('bolds the typed letters and Enter opens the first row', async () => {
    state.records = records([{ source: 'student', hits: [student('s1', 'Aarav Sharma')], more: false }])
    await openWithKeys()
    await typeIn('aar')
    expect(screen.getByText('Aar', { selector: 'b' })).toBeInTheDocument()
    fireEvent.keyDown(combobox(), { key: 'Enter' })
    expect(navigate).toHaveBeenCalledWith({ to: '/academics/students/s1' })
    expect(JSON.parse(localStorage.getItem('edforge-search-recent:school-1')!)[0].title).toBe('Aarav Sharma')
  })

  it('the picked row opens up with its next step and Open as options right after it; ↓ reaches them, Enter takes them', async () => {
    state.records = records([{ source: 'student', hits: [student('s1', 'Aarav Sharma', { next: { label: 'Take payment', href: '/finance/payments/record?studentId=s1' } })], more: false }])
    await openWithKeys()
    await typeIn('aarav')
    expect(screen.queryByRole('option', { name: 'Take payment' })).toBeNull()
    fireEvent.keyDown(combobox(), { key: 'ArrowDown' })
    const option = screen.getByRole('option', { name: 'Aarav Sharma Grade 6 B' })
    expect(option).toHaveAttribute('aria-selected', 'true')
    // No control inside an option (axe nested-interactive): the steps are options of their own, named by their words.
    expect(option.querySelector('button, [role="option"], [tabindex]')).toBeNull()
    const pay = screen.getByRole('option', { name: 'Take payment' })
    expect(pay).toHaveAccessibleDescription('Aarav Sharma Grade 6 B')
    fireEvent.keyDown(combobox(), { key: 'ArrowDown' })
    expect(combobox()).toHaveAttribute('aria-activedescendant', pay.id)
    fireEvent.keyDown(combobox(), { key: 'ArrowDown' })
    expect(combobox()).toHaveAttribute('aria-activedescendant', screen.getByRole('option', { name: 'Open' }).id)
    fireEvent.keyDown(combobox(), { key: 'ArrowUp' })
    fireEvent.keyDown(combobox(), { key: 'Enter' })
    expect(navigate).toHaveBeenCalledWith({ to: '/finance/payments/record?studentId=s1' })
  })

  it('a tap on a row with a next step opens it first; a tap on its step takes it', async () => {
    state.records = records([{ source: 'student', hits: [student('s1', 'Aarav Sharma', { next: { label: 'Take payment', href: '/finance/payments/record?studentId=s1' } })], more: false }])
    const user = userEvent.setup()
    await openWithKeys()
    await typeIn('aarav')
    await user.click(screen.getByRole('option', { name: 'Aarav Sharma Grade 6 B' }))
    expect(navigate).not.toHaveBeenCalled()
    await user.click(screen.getByRole('option', { name: 'Open' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/academics/students/s1' })
  })

  it('says what it understood in the heading: a payment from a student', async () => {
    state.records = records([{ source: 'student', hits: [student('s1', 'Aarav Sharma')], more: false }])
    await openWithKeys()
    await typeIn('pay aarav')
    expect(state.understood).toEqual({ kind: 'pay', term: 'aarav' })
    expect(screen.getByRole('group', { name: 'Take a payment from…' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Things to do' })).toBeNull()
  })

  it('finds things to do, pages and settings on the first key', async () => {
    await openWithKeys()
    await typeIn('bill')
    expect(screen.getByRole('group', { name: 'Things to do' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Bill students Finance' })).toBeInTheDocument()
  })

  it('says plainly when nothing is found', async () => {
    await openWithKeys()
    await typeIn('zzzq')
    expect(screen.getByText('Nothing called “zzzq”.', { selector: 'div' })).toBeInTheDocument()
    expect(screen.getByText('Check the spelling, or try a student number or an invoice number.')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Nothing called “zzzq”.')
  })

  it('when people can\'t be read, says so once and offers Try again', async () => {
    const retry = vi.fn()
    state.records = records([], { failed: true, retry })
    const user = userEvent.setup()
    await openWithKeys()
    await typeIn('aa')
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t search people just now.')
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retry).toHaveBeenCalled()
  })

  it('offline, searches only what is on the device', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    await openWithKeys()
    await typeIn('aa')
    expect(screen.getByText('No internet, so this searches only what is on this device.')).toBeInTheDocument()
    vi.restoreAllMocks()
  })
})

describe('it starts from where you are (S-3)', () => {
  it('on Invoices it starts "In invoices"; × or Backspace in the empty field searches everything', async () => {
    state.path = '/finance/invoices'
    const user = userEvent.setup()
    const dialog = await openWithKeys()
    expect(within(dialog).getByText('In invoices')).toBeInTheDocument()
    await user.click(combobox())
    await user.keyboard('{Backspace}')
    expect(within(dialog).queryByText('In invoices')).toBeNull()
  })

  it('a page can publish the person it shows, with what you can do for them', async () => {
    act(() => useSearchStore.setState({ published: { kind: 'record', label: 'For Aarav Sharma', jobs: [{ id: 'pay', label: 'Take a payment', href: '/finance/payments/record?studentId=s1', icon: (() => null) as never, detail: 'Owes NPR 4,500' }] } }))
    const dialog = await openWithKeys()
    expect(within(dialog).getByText('For Aarav Sharma')).toBeInTheDocument()
    expect(within(dialog).getByRole('option', { name: 'Take a payment Owes NPR 4,500' })).toBeInTheDocument()
    await userEvent.setup().click(within(dialog).getByRole('button', { name: 'Search everything' }))
    expect(within(dialog).queryByText('For Aarav Sharma')).toBeNull()
  })
})

describe('permissions', () => {
  it('a parent searches only the portal: no jobs, no staff pages', async () => {
    state.user = PARENT
    const dialog = await openWithKeys()
    expect(within(dialog).queryByRole('group', { name: 'Your usual jobs' })).toBeNull()
    await typeIn('student')
    expect(screen.queryByRole('option', { name: /^Students/ })).toBeNull()
  })

  it.each([
    ['a parent', PARENT],
    ['a student', STUDENT],
  ])('%s never asks for records, sees no record rows, Recently opened or record hints', async (_who, user) => {
    state.user = user
    // Even if a records group came back, a family member never sees it.
    state.records = records([{ source: 'student', hits: [student('s1', 'Aarav Sharma')], more: false }])
    localStorage.setItem('edforge-search-recent:school-1', JSON.stringify([student('s2', 'Aarati Tamang')]))
    const dialog = await openWithKeys()
    expect(within(dialog).queryByRole('group', { name: 'Recently opened' })).toBeNull()
    await typeIn('aar')
    expect(recordsEnabled.at(-1)).toBe(false)
    expect(recordsEnabled).not.toContain(true)
    expect(within(dialog).queryByRole('group', { name: 'Students' })).toBeNull()
    expect(within(dialog).queryByText('Aarav Sharma')).toBeNull()
    expect(screen.getByText('Check the spelling, or try the name of a page or a setting.')).toBeInTheDocument()
  })

  it('staff search records', async () => {
    state.records = records([{ source: 'student', hits: [student('s1', 'Aarav Sharma')], more: false }])
    await openWithKeys()
    await typeIn('aar')
    expect(recordsEnabled.at(-1)).toBe(true)
    expect(screen.getByRole('group', { name: 'Students' })).toBeInTheDocument()
  })
})

describe('copy', () => {
  it('has every search string in English and Nepali', () => {
    const keys = (o: object, p = ''): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${p}${k}.`) : [`${p}${k}`]))
    expect(keys((ne as { search: object }).search).sort()).toEqual(keys((en as { search: object }).search).sort())
  })

  it('speaks Nepali in Nepali', async () => {
    await initI18n().changeLanguage('ne')
    try {
      await openWithKeys('खोज')
      expect(screen.getByRole('combobox', { name: 'नाम खोज्नुहोस्' })).toBeInTheDocument()
      expect(screen.getByRole('group', { name: 'तपाईंका सधैंका काम' })).toBeInTheDocument()
    } finally {
      cleanup()
      await initI18n().changeLanguage('en')
    }
  })
})

describe('Reduce Motion', () => {
  it('shows one still hint line', async () => {
    const mm = window.matchMedia
    window.matchMedia = ((q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as typeof window.matchMedia
    try {
      const dialog = await openWithKeys()
      expect(within(dialog).getByText('Try a name')).toBeInTheDocument()
      await act(() => new Promise((r) => setTimeout(r, 50)))
      expect(within(dialog).getByText('Try a name')).toBeInTheDocument()
    } finally {
      window.matchMedia = mm
    }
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
