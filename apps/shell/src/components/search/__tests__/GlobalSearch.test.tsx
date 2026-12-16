/**
 * Global search (⌘K, Shell deep review P1 #1): opens from the keyboard and the
 * header button, offers actions and places before a word is typed, finds
 * pages, actions and records as one ranked list, and goes where the chosen
 * row points. A portal user never sees staff pages, and a hidden place stays
 * hidden.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'

const state = vi.hoisted(() => ({
  user: null as Record<string, unknown> | null,
  hidden: [] as string[],
  records: { students: [], staff: [], invoices: [], loading: false } as Record<string, unknown>,
}))
const navigate = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('../../../stores/auth.store', () => ({ useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: state.user }) }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../hooks/useSecureNavItems', () => ({
  useSecureNavItems: (items: Array<{ id: string }>) => items.filter((i) => !state.hidden.includes(i.id)),
}))
vi.mock('../../../lib/shell-context', () => ({ useShell: () => ({ activeSchool: { name: 'Scoggins Middle School' } }) }))
vi.mock('../../../hooks/useTextEntryFocused', () => ({ useTextEntryFocused: () => false }))
vi.mock('../useSearchRecords', () => ({ MIN_RECORD_QUERY: 2, useSearchRecords: () => state.records }))

import { GlobalSearch, SearchButton, useGlobalSearch } from '../GlobalSearch'

const ADMIN = { userId: 'u-1', globalRole: 'TenantAdmin', assignments: {} }
const PARENT = { userId: 'u-9', globalRole: 'StandardUser', assignments: { 'school-1': 'Parent' } }

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  Object.assign(state, { user: ADMIN, hidden: [], records: { students: [], staff: [], invoices: [], loading: false } })
  localStorage.clear()
  navigate.mockReset()
})
afterEach(() => {
  act(() => useGlobalSearch.getState().setOpen(false))
  cleanup()
})

function options() {
  return screen.getAllByRole('option').map((o) => o.textContent)
}

describe('GlobalSearch', () => {
  it('opens on Ctrl+K and offers actions and places before anything is typed', async () => {
    render(<GlobalSearch />)
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    const dialog = await screen.findByRole('dialog', { name: 'Search EdForge' })
    expect(within(dialog).getByRole('combobox', { name: 'Search EdForge' })).toHaveFocus()
    expect(within(dialog).getByText('Quick actions')).toBeInTheDocument()
    expect(within(dialog).getByText('Searching Scoggins Middle School')).toBeInTheDocument()
    expect(within(dialog).getByText('Go to')).toBeInTheDocument()
    expect(options()).toContain('Admit a student')
  })

  it('leaves "/" to a page that already answers it, such as Calendar\'s own search', async () => {
    render(<GlobalSearch />)
    const own = (e: KeyboardEvent) => e.key === '/' && e.preventDefault()
    document.addEventListener('keydown', own)
    fireEvent.keyDown(document.body, { key: '/' })
    document.removeEventListener('keydown', own)
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.keyDown(document.body, { key: '/' })
    expect(await screen.findByRole('dialog', { name: 'Search EdForge' })).toBeInTheDocument()
  })

  it('opens from the header button, which names its shortcut', async () => {
    render(
      <>
        <SearchButton />
        <GlobalSearch />
      </>,
    )
    const button = screen.getByRole('button', { name: /Search/ })
    expect(button).toHaveAttribute('aria-keyshortcuts', 'Meta+K Control+K')
    await userEvent.click(button)
    expect(await screen.findByRole('dialog', { name: 'Search EdForge' })).toBeInTheDocument()
  })

  it('ranks pages, then actions, then records, and says which module a page is in', async () => {
    state.records = {
      students: [{ key: 'student:s1', kind: 'student', title: 'Stuti Rai', detail: 'Grade 4 · No. 12', href: '/academics/students/s1' }],
      staff: [],
      invoices: [],
      loading: false,
    }
    render(<GlobalSearch />)
    act(() => useGlobalSearch.getState().setOpen(true))
    await userEvent.type(await screen.findByRole('combobox'), 'stu')
    await vi.waitFor(() => expect(screen.getByText('Stuti Rai')).toBeInTheDocument())
    const list = options()
    expect(list[0]).toBe('StudentsAcademics')
    expect(list).toContain('Student accountsFinance')
    expect(list).toContain('Admit a student')
    expect(list.indexOf('Admit a student')).toBeLessThan(list.indexOf('Stuti RaiGrade 4 · No. 12'))
  })

  it('goes to the chosen row with Enter and remembers a record for next time', async () => {
    state.records = { students: [{ key: 'student:s1', kind: 'student', title: 'Stuti Rai', href: '/academics/students/s1' }], staff: [], invoices: [], loading: false }
    render(<GlobalSearch />)
    act(() => useGlobalSearch.getState().setOpen(true))
    const input = await screen.findByRole('combobox')
    await userEvent.type(input, 'stuti')
    await vi.waitFor(() => expect(screen.getByText('Stuti Rai')).toBeInTheDocument())
    await userEvent.keyboard('{Enter}')
    expect(navigate).toHaveBeenCalledWith({ to: '/academics/students/s1' })
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    act(() => useGlobalSearch.getState().setOpen(true))
    expect(await screen.findByText('Recent')).toBeInTheDocument()
    expect(screen.getByText('Stuti Rai')).toBeInTheDocument()
  })

  it('teaches what it finds with one example at a time until a word is typed', async () => {
    render(<GlobalSearch />)
    act(() => useGlobalSearch.getState().setOpen(true))
    const input = await screen.findByRole('combobox')
    expect(screen.getByText('Try')).toBeInTheDocument()
    expect(screen.getByText('a student’s name')).toBeInTheDocument()
    await userEvent.type(input, 'a')
    expect(screen.queryByText('a student’s name')).toBeNull()
  })

  it('says plainly when nothing matches', async () => {
    render(<GlobalSearch />)
    act(() => useGlobalSearch.getState().setOpen(true))
    await userEvent.type(await screen.findByRole('combobox'), 'zzqx')
    await vi.waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Nothing called “zzqx” at Scoggins Middle School. Try a name, a student number or an invoice number.'))
  })

  it('never offers a place the sidebar hides', async () => {
    state.hidden = ['students']
    render(<GlobalSearch />)
    act(() => useGlobalSearch.getState().setOpen(true))
    await userEvent.type(await screen.findByRole('combobox'), 'students')
    expect(screen.queryByText('Academics')).toBeNull()
  })

  it('gives a parent the portal, not the school modules or staff actions', async () => {
    state.user = PARENT
    render(<GlobalSearch />)
    act(() => useGlobalSearch.getState().setOpen(true))
    await userEvent.type(await screen.findByRole('combobox'), 'fee')
    expect(options().some((o) => o?.startsWith('Fee'))).toBe(true)
    await userEvent.clear(screen.getByRole('combobox'))
    await userEvent.type(screen.getByRole('combobox'), 'admit')
    expect(screen.queryByText('Admit a student')).toBeNull()
  })
})
