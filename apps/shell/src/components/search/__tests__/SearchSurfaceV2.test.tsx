/**
 * The v2 search on the approved screen's words (search__search): before
 * typing, typed and picked, a list's scope, near misses, the one looser read,
 * and the failed, offline and nothing-found lines. Places and jobs come from
 * the real index and permission matrix; the school's records are made up.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { CalendarX } from 'lucide-react'
import { initI18n } from '@edforge/i18n'
import type { UserIdentity } from '@edforge/types'
import type * as Abac from '@edforge/abac'
import type { SchoolRecords } from '../useSchoolRecords'
import type { SearchHit } from '../entries/types'

const state = vi.hoisted(() => ({
  user: null as unknown,
  path: '/home',
  online: true,
  records: null as unknown as SchoolRecords,
  asked: [] as (string | null)[],
  needs: [] as unknown[],
  jobs: [] as unknown[],
}))
const navigate = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { pathname: state.path } }),
}))
vi.mock('../../../stores/auth.store', () => ({ useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: state.user }) }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-1' }) }))
vi.mock('@edforge/abac', async (importOriginal) => {
  const real = await importOriginal<typeof Abac>()
  return { ...real, usePermissionCheck: () => (ctx: Parameters<typeof real.can>[1]) => real.can(state.user as UserIdentity, ctx) }
})
vi.mock('@edforge/ui', async (importOriginal) => ({ ...(await importOriginal<object>()), useIsPhone: () => false, useOnlineStatus: () => state.online }))
vi.mock('../useNeedsYou', () => ({ useNeedsYou: () => ({ needs: state.needs, jobs: state.jobs }) }))
vi.mock('../useSchoolRecords', () => ({
  useSchoolRecords: (_about: unknown, _on: boolean, again: string | null) => {
    state.asked.push(again)
    return state.records
  },
}))

import { SearchSurfaceV2 } from '../SearchSurfaceV2'
import { closeSearch, showSearch, useSearchStore } from '../search-store'

const ETHAN: SearchHit = { key: 'student:ec', kind: 'student', title: 'Ethan Carter', detail: 'Grade 8 B', href: '/academics/students/ec', person: {} }
const SULLIVAN: SearchHit = { key: 'student:es', kind: 'student', title: 'Ethan Sullivan', detail: 'Grade 11 B', href: '/academics/students/es', person: {} }
const SHAW: SearchHit = { key: 'staff:bs', kind: 'staff', title: 'Bethany Shaw', detail: 'Kindergarten teacher', href: '/people/staff/bs', person: {} }
const INVOICE: SearchHit = { key: 'invoice:412', kind: 'invoice', title: 'Ethan Carter, January tuition', detail: '$4,500 · 11 days late · INV-2026-0412', tone: 'warning', href: '/finance/invoices/412' }

const records = (over: Partial<SchoolRecords> = {}): SchoolRecords => ({
  searched: ['students', 'contacts', 'staff', 'invoices'], matched: [], loose: [], more: new Set(), loading: false, failed: false, off: false, retry: vi.fn(), ...over,
})
const signIn = (role: string) => {
  state.user = { userId: 'u-1', tenantId: 't-1', globalRole: role === 'TenantAdmin' ? role : 'StandardUser', assignments: role === 'TenantAdmin' ? {} : { 'school-1': role } }
}
const mount = () => {
  const client = new QueryClient()
  render(<QueryClientProvider client={client}><SearchSurfaceV2 /></QueryClientProvider>)
  act(() => showSearch())
}
const type = async (text: string) => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).type(screen.getByRole('combobox', { name: 'Search for a student, parent, teacher, class or invoice' }), text)
  await act(async () => void vi.advanceTimersByTime(200))
  vi.useRealTimers()
}
const results = () => screen.getByRole('listbox')

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  state.path = '/home'
  state.online = true
  state.records = records()
  state.asked = []
  state.needs = []
  navigate.mockReset()
  localStorage.clear()
  signIn('TenantAdmin')
})
afterEach(() => {
  act(() => closeSearch())
  useSearchStore.setState({ published: null })
  cleanup()
})

describe('before typing', () => {
  it('shows the place that gave way, the usual jobs and Needs you, never an empty box', () => {
    state.needs = [{ key: 'need:leave', kind: 'page', title: '8 leave requests are waiting', detail: '3 staff and 5 students', href: '/people/leave', icon: CalendarX }]
    mount()
    expect(screen.getByText('Try a name')).toBeTruthy()
    expect(screen.getByText('Go to')).toBeTruthy()
    expect(screen.getByRole('option', { name: /Calendar/ })).toBeTruthy()
    const jobs = screen.getByRole('group', { name: 'Your usual jobs' })
    expect(within(jobs).getAllByRole('link').map((a) => a.textContent)).toEqual(['Admit a student', 'Bill students', 'Approve leave'])
    expect(screen.getByText('Needs you')).toBeTruthy()
    expect(screen.getByRole('option', { name: /8 leave requests are waiting/ })).toBeTruthy()
  })
  it('on a record page it starts "For" the record, with its things to do', () => {
    useSearchStore.setState({ published: { kind: 'record', label: 'Ethan Carter', jobs: [{ id: 'msg', label: 'Message his mother', href: '/messages', icon: CalendarX }] } })
    mount()
    expect(screen.getByText('For Ethan Carter')).toBeTruthy()
    expect(screen.getByRole('option', { name: /Message his mother/ })).toBeTruthy()
    expect(screen.queryByText('Needs you')).toBeNull()
  })
})

describe('typed', () => {
  it('groups rows in everyday words with a count, and "Show all" when a group has more', async () => {
    state.records = records({ matched: [ETHAN, SULLIVAN, SHAW, INVOICE], more: new Set(['student']) })
    mount()
    await type('eth')
    expect(screen.getAllByRole('presentation').map((s) => s.textContent)).toEqual(expect.arrayContaining(['Students', 'Staff', 'Invoices']))
    expect(screen.getByRole('status').textContent).toContain('4 results')
    expect(screen.getByRole('link', { name: 'Show all students' }).getAttribute('href')).toBe('/academics/students?q=eth')
  })
  it('says how many there are when the read found more than the group shows', async () => {
    const cooper: SearchHit = { ...SULLIVAN, key: 'student:bc', title: 'Bethany Cooper', detail: 'Grade 8 A' }
    const chavez: SearchHit = { ...SULLIVAN, key: 'student:sc', title: 'Seth Chavez', detail: 'Grade 10 A' }
    state.records = records({ matched: [ETHAN, SULLIVAN, cooper, chavez] })
    mount()
    await type('eth')
    expect(screen.queryByText('Seth Chavez')).toBeNull()
    expect(screen.getByRole('link', { name: 'Show all 4 students' }).getAttribute('href')).toBe('/academics/students?q=eth')
  })
  it('a row without a sentence opens its record and is remembered', async () => {
    state.records = records({ matched: [SHAW] })
    mount()
    await type('beth')
    await userEvent.click(screen.getByRole('option', { name: /Bethany Shaw/ }))
    expect(navigate).toHaveBeenCalledWith({ to: '/people/staff/bs' })
    expect(useSearchStore.getState().open).toBe(false)
  })
  it('"pay ethan" says what it understood in the heading', async () => {
    state.records = records({ matched: [ETHAN] })
    mount()
    await type('pay ethan')
    expect(screen.getByText('Take a payment from…')).toBeTruthy()
  })
  it('nothing matched: asks once more with the looser text, and says "Did you mean"', async () => {
    mount()
    await type('clair grene')
    expect(state.asked.filter(Boolean).length).toBeGreaterThan(0)
    expect(new Set(state.asked.filter(Boolean)).size).toBe(1)
    state.records = records({ loose: [{ key: 'staff:cg', kind: 'staff', title: 'Claire Greene', href: '/people/staff/cg', person: {} }] })
    await type(' ')
    expect(screen.getByText('Did you mean “Claire Greene”?')).toBeTruthy()
  })
  it('nothing at all: the approved line and what to try', async () => {
    mount()
    await type('zzzq')
    expect(screen.getByText('Nothing called “zzzq”.')).toBeTruthy()
    expect(screen.getByText('Check the spelling, or try a phone number or a class like 8B.')).toBeTruthy()
  })
})

describe('a setting this person can’t open', () => {
  it('says there is nothing they can open, and where their own sign-in is', async () => {
    signIn('Principal')
    mount()
    await type('two step')
    expect(screen.getByText('Nothing called “two step” that you can open.')).toBeTruthy()
    expect(screen.getByText('School settings are for the organization admin. Your own sign-in is under Your account.')).toBeTruthy()
  })
})

describe('states', () => {
  it('a failed read says so, keeps things to do, and tries again', async () => {
    const retry = vi.fn()
    state.records = records({ failed: true, retry })
    mount()
    await type('admit')
    expect(screen.getByRole('alert').textContent).toContain('Couldn’t search people just now.')
    expect(screen.getByRole('option', { name: /Admit a student/ })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retry).toHaveBeenCalled()
  })
  it('with the records switch off, shows no records and never says nothing was found', async () => {
    state.records = records({ off: true })
    mount()
    await type('zzzq')
    expect(screen.queryByText(/Nothing called/)).toBeNull()
    expect(screen.queryByText(/Check the spelling/)).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByText('Students')).toBeNull()
  })
  it('with the records switch off, things to do still answer', async () => {
    state.records = records({ off: true })
    mount()
    await type('admit')
    expect(screen.getByRole('option', { name: /Admit a student/ })).toBeTruthy()
  })
  it('with the records switch off, says nothing about a setting being missing', async () => {
    signIn('Principal')
    state.records = records({ off: true })
    mount()
    await type('two step')
    expect(screen.queryByText(/Nothing called/)).toBeNull()
  })
  it('offline searches what is on this device', async () => {
    state.online = false
    state.records = records({ searched: [] })
    mount()
    await type('ethan')
    expect(screen.getByText('No internet, so this searches only what is on this device.')).toBeTruthy()
  })
})

describe('in a list', () => {
  it('starts "In invoices", answers from that list and ends with Search everywhere', async () => {
    state.path = '/finance/invoices'
    state.records = records({ matched: [INVOICE, ETHAN] })
    mount()
    expect(screen.getByText('In invoices')).toBeTruthy()
    await type('ethan')
    expect(within(results()).queryByRole('option', { name: /^Ethan Carter Grade 8 B/ })).toBeNull()
    expect(screen.getByRole('status').textContent).toContain('1 result in invoices')
    await userEvent.click(screen.getByRole('link', { name: 'Search everywhere for “ethan”' }))
    expect(screen.queryByText('In invoices')).toBeNull()
  })
})
