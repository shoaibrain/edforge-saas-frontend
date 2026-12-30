/**
 * `/calendar` (#717 CA-01–CA-06, CA-10): the URL state, Schedule and its
 * search, Month, Week, Day, Year, the layers and their permissions, the
 * keyboard, and the layout by width (§10.4), at 360 px, 900 px and on desktop.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within, cleanup } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { i18n, initI18n } from '@edforge/i18n'
import { can } from '@edforge/abac'
import { bsRange } from '@edforge/date-utils'
import type { SchoolRole, UserIdentity } from '@edforge/types'
import type * as Abac from '@edforge/abac'
import { resetViewport, setDesktop, setPhone } from '../../../../../../test-utils/phone'
import type { CalendarSearch } from '../../../lib/calendar/search'

const SCHOOL = 'school-sm'
const state = vi.hoisted(() => ({
  search: {} as Record<string, unknown>,
  user: null as unknown,
  schoolId: 'school-sm' as string | null,
  /** Grading periods to serve instead of the one Term 3. */
  terms: null as Record<string, string>[] | null,
  /** The current school year the read serves, in place of one with no name or dates. */
  currentYear: null as Record<string, string> | null,
  /** The school's calendar setting. */
  calendar: 'bikram_sambat' as 'bikram_sambat' | 'gregorian',
}))
const navigate = vi.hoisted(() => vi.fn())
const apiGet = vi.hoisted(() => vi.fn())

vi.mock('../DayClasses', () => ({ DayClasses: () => null, useDayClasses: () => ({ none: true }) }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useSearch: () => state.search,
}))
vi.mock('../../../stores/auth.store', () => ({ useAuthStore: (select: (s: { user: unknown }) => unknown) => select({ user: state.user }) }))
vi.mock('../../../stores/app.store', () => ({
  useAppStore: (select: (s: { activeSchoolId: string | null }) => unknown) => select({ activeSchoolId: state.schoolId }),
}))
vi.mock('@edforge/abac', async (importOriginal) => {
  const real = await importOriginal<typeof Abac>()
  return {
    ...real,
    usePermissionCheck: () => (ctx: Parameters<typeof real.can>[1]) => real.can(state.user as UserIdentity, ctx),
  }
})
vi.mock('@edforge/date-utils', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useSchoolToday: () => '2026-12-01',
  useSchoolSettings: () => ({ calendarSystem: state.calendar }),
}))
vi.mock('../../../lib/api', () => ({ apiGet }))

import CalendarPage from '../index'

function person(role: SchoolRole | null, globalRole: UserIdentity['globalRole'] = 'StandardUser'): UserIdentity {
  return { id: `u-${role ?? 'admin'}`, name: 'Asha Karki', email: 'a@example.edu', tenantId: 't', globalRole, assignments: role ? { [SCHOOL]: role } : {} } as UserIdentity
}

const addDay = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)

/** Mangsir 2083 is 2026-11-17 to 2026-12-15; Bibah Panchami is closed on 27 Mangsir (2026-12-13). */
function respond(url: string, params?: Record<string, string>) {
  if (url === '/academics/attendance/school-calendar') {
    const days = []
    for (let d = params!.from; d <= params!.to; d = addDay(d)) {
      const weekday = new Date(`${d}T00:00:00Z`).getUTCDay()
      const reason = d === '2026-12-13' ? 'holiday' : d === '2027-01-01' ? 'holiday' : weekday === 6 ? 'weekend' : undefined
      days.push({ date: d, weekday, calendarDate: d, isInstructionalDay: !reason, ...(reason && { reason }), source: 'calendar' })
    }
    const ledger = { days, schoolWeek: [0, 1, 2, 3, 4, 5], instructionalDays: days.filter((d) => d.isInstructionalDay).length }
    // With include=blocks the ledger carries the range's blocks (#873).
    return String(params!.include).split(',').includes('blocks') ? { ...ledger, blocks: (respond('/calendar-blocks', params) as { items: unknown[] }).items } : ledger
  }
  if (url === '/calendar-blocks') {
    const all = [
      { blockId: 'b1', blockName: 'Bibah Panchami', blockDescriptor: 'religious_festival', startDate: '2026-12-13', endDate: '2026-12-13', childEventType: 'holiday' },
      { blockId: 'b2', blockName: 'Parent–teacher meeting', blockDescriptor: 'other', startDate: '2026-12-04', endDate: '2026-12-04', childEventType: 'conference_day' },
      { blockId: 'b3', blockName: 'Staff training', blockDescriptor: 'other', startDate: '2026-12-09', endDate: '2026-12-09', childEventType: 'teacher_only' },
      { blockId: 'b4', blockName: 'Sports week', blockDescriptor: 'other', startDate: '2026-12-22', endDate: '2026-12-25', childEventType: 'school_program' },
    ]
    return { items: all.filter((b) => b.startDate <= params!.to && b.endDate >= params!.from), hasMore: false }
  }
  if (url.endsWith('/academic-years/current')) return state.currentYear ?? { yearId: 'y1' }
  if (url.endsWith('/grading-periods')) {
    return {
      items: state.terms ?? [{ termId: 't3', name: 'Term 3', startDate: '2026-11-01', endDate: '2027-01-31', examStartDate: '2026-11-17', examEndDate: '2026-11-21', gradesDueDate: '2026-12-02' }],
    }
  }
  throw new Error(`unexpected ${url}`)
}

function show(search: CalendarSearch = {}) {
  state.search = search as Record<string, unknown>
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <CalendarPage />
    </QueryClientProvider>,
  )
}

const lastSearch = () => navigate.mock.calls.at(-1)?.[0] as { search: CalendarSearch; replace: boolean }

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  window.localStorage.clear()
  apiGet.mockImplementation(async (url: string, params?: Record<string, string>) => respond(url, params))
  state.user = person('Principal')
  state.schoolId = SCHOOL
  state.terms = null
  state.currentYear = null
})

afterEach(() => resetViewport())

describe('on a phone at 360', () => {
  beforeEach(() => setPhone({ width: 360 }))

  it('opens in Schedule: days with something on, under BS month headers, today with its status', async () => {
    show()
    expect(screen.getByRole('radio', { name: 'Term' })).toHaveAttribute('aria-checked', 'true')
    const mangsir = await screen.findByRole('region', { name: 'Mangsir 2083' })
    await waitFor(() => expect(within(mangsir).getByRole('button', { name: /Parent–teacher meeting/ })).toBeInTheDocument())
    const today = mangsir.querySelector('[data-day="2026-12-01"]') as HTMLElement
    expect(within(today).getByText('School day · nothing else today')).toBeInTheDocument()
    expect(within(today).getByText('15')).toHaveAttribute('aria-current', 'date')
    expect(within(mangsir).getByRole('button', { name: /Bibah Panchami · closed/ })).toBeInTheDocument()
    expect(within(mangsir).getByRole('button', { name: /Staff day · Staff training/ })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Poush 2083' })).toHaveTextContent('Sports week')
    expect(screen.getByRole('region', { name: 'Poush 2083' })).toHaveTextContent('7 to 10 Poush')
    // The ledger names closed days nobody named by their reason.
    expect(screen.getByRole('region', { name: 'Poush 2083' })).toHaveTextContent('Holiday · closed')
  })

  it('reads each layer once per month, at most four at a time', async () => {
    let inFlight = 0
    let max = 0
    apiGet.mockImplementation(async (url: string, params?: Record<string, string>) => {
      inFlight++
      max = Math.max(max, inFlight)
      await new Promise((r) => setTimeout(r, 2))
      inFlight--
      return respond(url, params)
    })
    show()
    await screen.findByRole('region', { name: 'Poush 2083' })
    await waitFor(() => expect(apiGet.mock.calls.filter(([u]) => u === '/academics/attendance/school-calendar').length).toBeGreaterThanOrEqual(3))
    expect(max).toBeLessThanOrEqual(4)
    const ledgerRanges = apiGet.mock.calls.filter(([u]) => u === '/academics/attendance/school-calendar').map(([, p]) => `${p.from}..${p.to}`)
    expect(new Set(ledgerRanges).size).toBe(ledgerRanges.length)
    expect(apiGet.mock.calls.some(([u]) => String(u).startsWith('/calendar-dates'))).toBe(false)
  })

  it('searches what is loaded', async () => {
    show()
    await screen.findByRole('region', { name: 'Poush 2083' })
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'sports' } })
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Mangsir 2083' })).toBeNull())
    expect(screen.getByRole('region', { name: 'Poush 2083' })).toHaveTextContent('Sports week')
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz' } })
    await waitFor(() => expect(screen.getByText('Nothing loaded matches “zzz”')).toBeInTheDocument())
  })

  it('switches to Month through the URL and fits the BS month in seven columns', async () => {
    const first = show()
    fireEvent.click(screen.getByRole('radio', { name: 'Month' }))
    expect(lastSearch().search.view).toBe('month')
    first.unmount()
    show({ view: 'month', date: '2083-08-27' })
    const grid = await screen.findAllByRole('grid')
    expect(grid[grid.length - 1]).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Sunday 27 Mangsir/ })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText('Bibah Panchami')).toBeInTheDocument())
    expect(document.querySelector('[class*="min-w-[4"]')).toBeNull()
  })

  it('steps Month back and forward with the arrows, across the BS year', async () => {
    show({ view: 'month', date: '2083-12-10' })
    await screen.findAllByRole('grid')
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
    expect(lastSearch().search).toMatchObject({ view: 'month', date: '2084-01-10' })
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }))
    expect(lastSearch().search).toMatchObject({ view: 'month', date: '2083-11-10' })
  })

  it('shows the Calendars sheet, saves the choice per person and school, and keeps it in the URL', async () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Calendars' }))
    const sheet = await screen.findByRole('dialog', { name: 'Calendars' })
    expect(within(sheet).getAllByRole('switch').map((s) => s.getAttribute('aria-label'))).toEqual([
      'School events',
      'Closures and holidays',
      'Terms and exam weeks',
      'Staff days',
      'Fee due dates',
      'Staff leave',
    ])
    fireEvent.click(within(sheet).getByRole('switch', { name: 'Terms and exam weeks' }))
    expect(lastSearch()).toMatchObject({ search: { layers: 'events,closures,staff,fees,leave' }, replace: true })
    expect(JSON.parse(window.localStorage.getItem(`edforge.calendar.layers.u-Principal.${SCHOOL}`)!)).toEqual(['events', 'closures', 'staff', 'fees', 'leave'])
  })

  it('hides the closures layer from an accountant and never reads the ledger for them', async () => {
    state.user = person('Accountant')
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Calendars' }))
    const sheet = await screen.findByRole('dialog', { name: 'Calendars' })
    expect(within(sheet).queryByRole('switch', { name: 'Closures and holidays' })).toBeNull()
    await screen.findByRole('region', { name: 'Mangsir 2083' })
    expect(apiGet.mock.calls.some(([u]) => u === '/academics/attendance/school-calendar')).toBe(false)
  })
})

describe('on desktop', () => {
  beforeEach(() => setDesktop({ width: 1440 }))

  it('names the terms covering the month shown, not today’s term: Bhadra, Poush across two, Magh, and none in Chaitra (#976 QA P1-6)', async () => {
    const month = (m: number) => bsRange(2083, m)!
    // Today (15 Mangsir) is in Term 2.
    state.terms = [
      { termId: 't1', name: 'Term 1', startDate: month(1).start, endDate: month(4).end },
      { termId: 't2', name: 'Term 2', startDate: month(5).start, endDate: '2026-12-30' },
      { termId: 't3', name: 'Term 3', startDate: '2026-12-31', endDate: month(11).end },
    ]
    const cases: [string, string, string | null, RegExp | null][] = [
      ['2083-05-10', 'Bhadra 2083', 'Term 2 · ', /Term [13]/],
      ['2083-09-10', 'Poush 2083', 'Term 2 and Term 3 · ', /Term 1/],
      ['2083-10-10', 'Magh 2083', 'Term 3 · ', /Term [12]/],
      ['2083-12-10', 'Chaitra 2083', null, /Term \d/],
    ]
    for (const [date, title, line, absent] of cases) {
      const { unmount } = show({ view: 'month', date })
      expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument()
      await waitFor(() => expect(screen.getAllByText(/\d+ school days/).length).toBeGreaterThan(0))
      // The terms read lands with the ledger's; wait for the month's own line.
      if (line) await waitFor(() => expect(screen.getAllByText(new RegExp(`(^| · )${line}\\d+ school days`)).length).toBeGreaterThan(0))
      else await waitFor(() => expect(apiGet.mock.calls.some(([u]) => String(u).endsWith('/grading-periods'))).toBe(true))
      expect(screen.queryByText(absent!)).toBeNull()
      unmount()
    }
  })

  it('shows Month (N1): the toolbar title and term, closed days named, and the layers behind Calendars', async () => {
    show({ view: 'month' })
    expect(screen.getByRole('heading', { level: 1, name: 'Mangsir 2083' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText(/Term 3 · \d+ school days/)).toBeInTheDocument())
    expect(screen.getByText('Bibah Panchami · closed')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Calendars' }))
    const sidebar = screen.getByRole('dialog', { name: 'Month and calendars' })
    expect(within(sidebar).getAllByRole('checkbox').map((c) => c.textContent)).toEqual([
      'School events',
      'Closures and holidays',
      'Terms and exam weeks',
      'Staff days',
      'Fee due dates',
      'Staff leave',
    ])
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(lastSearch().search).toMatchObject({ date: '2083-09-15' })
    expect(lastSearch().replace).toBe(false)
  })

  it('restores view, date, layers and the open event from the URL', async () => {
    show({ view: 'month', date: '2083-08-05', layers: 'events,staff', event: 'block:b3' })
    expect(screen.getByRole('heading', { level: 1, name: 'Mangsir 2083' })).toBeInTheDocument()
    const sheet = await screen.findByRole('dialog', { name: 'Staff training' })
    expect(within(sheet).getByText('23 Mangsir 2083')).toBeInTheDocument()
    expect(screen.queryByText('Bibah Panchami · closed')).toBeNull()
    expect(apiGet.mock.calls.some(([u]) => u === '/academics/attendance/school-calendar')).toBe(false)
  })

  it('opens a shared link on the named school when the viewer can see it, else on their own', async () => {
    state.user = person(null, 'TenantAdmin')
    const first = show({ school: 'school-gg' })
    await waitFor(() => expect(apiGet).toHaveBeenCalledWith('/academics/attendance/school-calendar', expect.objectContaining({ schoolId: 'school-gg' }), expect.anything()))
    first.unmount()
    apiGet.mockClear()
    state.user = person('Principal')
    show({ school: 'school-gg' })
    await waitFor(() => expect(apiGet).toHaveBeenCalledWith('/academics/attendance/school-calendar', expect.objectContaining({ schoolId: SCHOOL }), expect.anything()))
    expect(apiGet.mock.calls.some(([, p]) => p?.schoolId === 'school-gg')).toBe(false)
  })
})

describe('the permission matrix reaches the page', () => {
  it.each([
    ['Teacher', 3],
    ['Accountant', 3],
  ] as const)('%s gets %i layers', async (role, count) => {
    setDesktop({ width: 1440 })
    state.user = person(role)
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Calendars' }))
    const sidebar = screen.getByRole('dialog', { name: 'Month and calendars' })
    expect(within(sidebar).getAllByRole('checkbox')).toHaveLength(count)
    expect(can(state.user as UserIdentity, { action: 'view', resource: 'calendar', schoolId: SCHOOL })).toBe(true)
  })

  it('starts a teacher on the classes lens and offers every layer under Whole school (SET-B12a)', async () => {
    setDesktop({ width: 1440 })
    state.user = person('Teacher')
    const page = mount()
    fireEvent.click(screen.getByRole('button', { name: 'Calendars' }))
    expect(within(screen.getByRole('dialog', { name: 'Month and calendars' })).getAllByRole('checkbox')).toHaveLength(3)
    fireEvent.click(screen.getByRole('radio', { name: 'Whole school' }))
    expect(lastSearch().search.lens).toBe('school')
    page.to(lastSearch().search)
    expect(within(screen.getByRole('dialog', { name: 'Month and calendars' })).getAllByRole('checkbox')).toHaveLength(5)
  })
})

/** Mounts the page and returns a way to move to a new URL state, as the router would. */
function mount(search: CalendarSearch = {}) {
  state.search = search as Record<string, unknown>
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const tree = () => (
    <QueryClientProvider client={qc}>
      <CalendarPage />
    </QueryClientProvider>
  )
  const result = render(tree())
  return {
    ...result,
    to: (next: CalendarSearch) => {
      state.search = next as Record<string, unknown>
      result.rerender(tree())
    },
  }
}

const ledgerCalls = () => apiGet.mock.calls.filter(([u]) => u === '/academics/attendance/school-calendar').map(([, p]) => `${p.from}..${p.to}`)
const press = (key: string, init: KeyboardEventInit = {}) => fireEvent.keyDown(document.body, { key, ...init })

/** School days the fixture's ledger counts from 1 Baishakh 2083 to `day`: every day but Saturdays and the two holidays. */
function schoolDayOf(day: string) {
  let n = 0
  let total = 0
  for (let d = '2026-04-14'; d <= '2027-04-13'; d = addDay(d)) {
    const open = new Date(`${d}T00:00:00Z`).getUTCDay() !== 6 && d !== '2026-12-13' && d !== '2027-01-01'
    if (!open) continue
    total++
    if (d <= day) n++
  }
  return { n, total }
}

describe('Week, Day and Year on desktop (CA-03, CA-04)', () => {
  beforeEach(() => setDesktop({ width: 1440 }))

  it('shows Week in agenda style: the title, the all-day lane, and each day with its status', async () => {
    show({ view: 'week', date: '2083-08-15' })
    expect(screen.getByRole('heading', { level: 1, name: '13 – 19 Mangsir 2083' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText('Nov 29 – Dec 5, 2026 · Term 3 · 6 school days')).toBeInTheDocument())
    const lane = await screen.findByRole('group', { name: 'All day' })
    await waitFor(() => expect(within(lane).getByRole('button', { name: /Marks due · Term 3/ })).toBeInTheDocument())
    expect(within(lane).getByRole('button', { name: /Parent–teacher meeting/ })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('listitem', { name: 'Tuesday 15 Mangsir 2083' })).toHaveTextContent('School day'))
    expect(screen.getByRole('listitem', { name: 'Saturday 19 Mangsir 2083' })).toHaveTextContent('Day off')
    // The week reads its month, as Month does: no year-wide read.
    expect(ledgerCalls()).toContain('2026-11-17..2026-12-15')
    expect(ledgerCalls()).not.toContain('2026-04-14..2027-04-13')
  })

  it('switches among all five views through the URL, and ‹ › step a week, a day or a year', async () => {
    const page = mount({ view: 'week', date: '2083-08-16' })
    const views = screen.getByRole('radiogroup', { name: 'View' })
    expect(within(views).getAllByRole('radio').map((b) => b.textContent)).toEqual(['Day', 'Week', 'Month', 'Term', 'Year'])
    fireEvent.click(within(views).getByRole('radio', { name: 'Day' }))
    expect(lastSearch().search.view).toBe('day')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(lastSearch().search.date).toBe('2083-08-23')
    page.to({ view: 'day', date: '2083-08-16' })
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }))
    expect(lastSearch().search.date).toBe('2083-08-15')
    page.to({ view: 'year', date: '2083-08-16' })
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(lastSearch().search.date).toBe('2084-08-16')
  })

  it('shows Term as the term list: its name and span, and the count only when the loaded months cover it (SET-B12c)', async () => {
    show({ view: 'schedule', date: '2083-08-15' })
    expect(await screen.findByRole('heading', { level: 1, name: 'Term 3' })).toBeInTheDocument()
    // The list loads three months from the chosen day; this term starts before them, so no figure is guessed.
    await waitFor(() => expect(screen.getByText(/^Nov 1, 2026 – Jan 31, 2027$/)).toBeInTheDocument())
    expect(screen.queryByText(/school days/)).not.toBeInTheDocument()
  })

  it('writes the Gregorian date under each day of a Bikram Sambat list on a phone', async () => {
    setPhone({ width: 360 })
    const page = mount({ view: 'week', date: '2083-08-15' })
    const row = () => document.querySelector('[data-day="2026-12-01"]') as HTMLElement
    await waitFor(() => expect(row()).not.toBeNull())
    expect(within(row()).getByText('Dec 1')).toBeInTheDocument()
    page.to({ view: 'schedule', date: '2083-08-15' })
    await screen.findByRole('region', { name: 'Mangsir 2083' })
    await waitFor(() => expect(within(row()).getByText('Dec 1')).toBeInTheDocument())
  })

  it('opens teachers on their day (SET-B12a)', async () => {
    state.user = person('Teacher')
    show({ date: '2083-08-15' })
    expect(within(screen.getByRole('radiogroup', { name: 'View' })).getByRole('radio', { name: 'Day' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('heading', { level: 1, name: '15 Mangsir 2083' })).toBeInTheDocument()
  })

  it('shows Day with "School day N of M" from the year ledger, and names a closure', async () => {
    const page = mount({ view: 'day', date: '2083-08-15' })
    expect(screen.getByRole('heading', { level: 1, name: '15 Mangsir 2083' })).toBeInTheDocument()
    const { n, total } = schoolDayOf('2026-12-01')
    expect(await screen.findByText(`School day ${n} of ${total}`)).toBeInTheDocument()
    expect(ledgerCalls()).toContain('2026-04-14..2027-04-13')
    expect(apiGet.mock.calls.filter(([u, p]) => u === '/calendar-blocks' && p.from === '2026-04-14')).toHaveLength(0)
    page.to({ view: 'day', date: '2083-08-27' })
    expect(await screen.findByText('Closed: Bibah Panchami')).toBeInTheDocument()
  })

  it('says only "School day" when the ledger for the year is not read', async () => {
    state.user = person('Accountant')
    show({ view: 'day', date: '2083-08-15', layers: 'events' })
    await screen.findByRole('region', { name: 'Tuesday 15 Mangsir 2083' })
    expect(screen.queryByText(/School day \d+ of/)).toBeNull()
    expect(ledgerCalls()).toHaveLength(0)
  })

  it('shows Year from one ledger read: lengths, terms, school days, closed and exam days (N3)', async () => {
    show({ view: 'year', date: '2083-08-15' })
    expect(screen.getByRole('heading', { level: 1, name: 'School year 2083' })).toBeInTheDocument()
    expect(screen.getByText('Apr 14, 2026 – Apr 13, 2027')).toBeInTheDocument()
    const mangsir = await within(screen.getByRole('main')).findByRole('region', { name: 'Mangsir 2083' })
    await waitFor(() => expect(within(mangsir).getByText('Term 3')).toBeInTheDocument())
    await waitFor(() => expect(mangsir.querySelector('[data-day="2026-12-13"]')).toHaveAttribute('data-closed'))
    expect(mangsir.querySelector('[data-day="2026-11-17"]')).toHaveAttribute('data-exam')
    expect(mangsir.querySelector('[data-day="2026-12-02"]')).not.toHaveAttribute('data-exam')
    expect(within(screen.getByRole('region', { name: 'Ashadh 2083' })).getByText(/^32 days/)).toHaveClass('font-bold')
    const { total } = schoolDayOf('2026-04-14')
    expect(screen.getByText(`${total} school days`)).toBeInTheDocument()
    expect(ledgerCalls()).toEqual(['2026-04-14..2027-04-13'])
    fireEvent.click(within(mangsir).getByRole('button', { name: 'Mangsir 2083' }))
    expect(lastSearch().search).toMatchObject({ view: 'month', date: '2083-08-15' })
  })

  it('crosses Chaitra 2083 into Baishakh 2084 and keeps the view', () => {
    const page = mount({ view: 'month', date: '2083-12-20' })
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(lastSearch().search).toMatchObject({ view: 'month', date: '2084-01-20' })
    page.to({ view: 'month', date: '2084-01-20' })
    expect(screen.getByRole('heading', { level: 1, name: 'Baishakh 2084' })).toBeInTheDocument()
    page.to({ view: 'week', date: '2084-01-01' })
    expect(screen.getByRole('heading', { level: 1, name: /Chaitra 2083 – \d+ Baishakh 2084$/ })).toBeInTheDocument()
  })

  it('titles Year with the school year when it holds the day, not the civil BS year', async () => {
    state.currentYear = { yearId: 'y1', name: '2083', startDate: '2026-04-28', endDate: '2027-04-14' }
    show({ view: 'year', date: '2083-08-15' })
    expect(await screen.findByText('15 Baishakh 2083 – 1 Baishakh 2084')).toBeInTheDocument()
    expect(screen.queryByText('Apr 14, 2026 – Apr 13, 2027')).toBeNull()
  })

  it('keeps the civil BS span in Year when the school year does not hold the day', async () => {
    state.currentYear = { yearId: 'y1', name: '2082', startDate: '2025-04-14', endDate: '2026-04-13' }
    show({ view: 'year', date: '2083-08-15' })
    await screen.findByRole('region', { name: 'Mangsir 2083' })
    expect(screen.getByText('Apr 14, 2026 – Apr 13, 2027')).toBeInTheDocument()
  })

  it('titles Poush 2084 with its AD span and its 29 days (§10.2)', () => {
    show({ view: 'month', date: '2084-09-14' })
    expect(screen.getByText(/^Dec 16, 2027 – Jan 13, 2028 · 29 days/)).toBeInTheDocument()
  })

  it('speaks Nepali in Year', async () => {
    await i18n.changeLanguage('ne')
    try {
      show({ view: 'year', date: '2083-08-15' })
      expect(screen.getByRole('heading', { level: 1, name: 'शैक्षिक वर्ष २०८३' })).toBeInTheDocument()
      expect(await screen.findByRole('region', { name: 'असार २०८३' })).toBeInTheDocument()
    } finally {
      cleanup()
      await i18n.changeLanguage('en')
    }
  })
})

describe('the keyboard (CA-10)', () => {
  beforeEach(() => setDesktop({ width: 1440 }))

  it('moves with t, d w m y a and j k, and leaves letters alone while typing', () => {
    const page = mount({ view: 'month', date: '2083-08-05' })
    navigate.mockClear()
    press('m')
    expect(navigate).not.toHaveBeenCalled()
    press('w')
    expect(lastSearch().search.view).toBe('week')
    press('a')
    expect(lastSearch().search.view).toBe('schedule')
    press('y')
    expect(lastSearch().search.view).toBe('year')
    press('d')
    expect(lastSearch().search.view).toBe('day')
    page.to({ view: 'day', date: '2083-08-05' })
    press('m')
    expect(lastSearch().search.view).toBe('month')
    page.to({ view: 'month', date: '2083-08-05' })
    press('j')
    expect(lastSearch().search.date).toBe('2083-09-05')
    press('k')
    expect(lastSearch().search.date).toBe('2083-07-05')
    press('t')
    expect(lastSearch().search.date).toBe('2083-08-15')
    navigate.mockClear()
    press('M', { shiftKey: true })
    fireEvent.keyDown(screen.getByRole('searchbox', { name: 'Search events' }), { key: 'w' })
    expect(navigate).not.toHaveBeenCalled()
  })

  it('focuses search with /, opens the help with ? and closes it with Esc', () => {
    show({ view: 'month', date: '2083-08-05' })
    press('/')
    expect(screen.getByRole('searchbox', { name: 'Search events' })).toHaveFocus()
    act(() => screen.getByRole('searchbox', { name: 'Search events' }).blur())
    press('?', { shiftKey: true })
    expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toHaveFocus()
    press('Escape')
    expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).toBeNull()
  })

  it('shows the panel while ⌘ is held', () => {
    vi.useFakeTimers()
    try {
      show({ view: 'month', date: '2083-08-05' })
      fireEvent.keyDown(document.body, { key: 'Meta', metaKey: true })
      act(() => vi.advanceTimersByTime(600))
      expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument()
      fireEvent.keyUp(document.body, { key: 'Meta' })
      expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('announces the change through aria-live and moves focus to the view', () => {
    const page = mount({ view: 'month', date: '2083-08-15' })
    const live = document.querySelector('[data-calendar-live]') as HTMLElement
    expect(live).toHaveAttribute('aria-live', 'polite')
    expect(live).toBeEmptyDOMElement()
    press('w')
    page.to({ view: 'week', date: '2083-08-15' })
    expect(live).toHaveTextContent('Week · 13 – 19 Mangsir 2083')
    expect(document.querySelector('[data-calendar-view="week"]')).toHaveFocus()
  })
})

describe('layout by width (§10.4)', () => {
  it('768–1023: the calendars sit behind the Calendars button and Week shows as the agenda (N12)', async () => {
    setDesktop({ width: 900 })
    show({ view: 'week', date: '2083-08-15' })
    expect(screen.queryByRole('dialog', { name: 'Month and calendars' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Calendars' }))
    const popover = screen.getByRole('dialog', { name: 'Month and calendars' })
    expect(within(popover).getAllByRole('checkbox').length).toBeGreaterThan(0)
    expect(screen.queryByRole('group', { name: 'All day' })).toBeNull()
    expect(screen.getByRole('listitem', { name: 'Friday 18 Mangsir 2083' })).toBeInTheDocument()
  })

  it('a resize keeps the date, the view and the open event', async () => {
    setDesktop({ width: 1440 })
    show({ view: 'week', date: '2083-08-23', event: 'block:b3' })
    await screen.findByRole('dialog', { name: 'Staff training' })
    expect(screen.getByRole('group', { name: 'All day' })).toBeInTheDocument()
    act(() => setDesktop({ width: 900 }))
    expect(screen.queryByRole('group', { name: 'All day' })).toBeNull()
    expect(screen.getByRole('listitem', { name: 'Wednesday 23 Mangsir 2083' })).toBeInTheDocument()
    act(() => setPhone({ width: 600 }))
    expect(screen.getByRole('listitem', { name: 'Wednesday 23 Mangsir 2083' })).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Staff training' })).toBeInTheDocument()
    await act(async () => {})
  })

  it('without a view in the URL, a resize keeps the view on screen', () => {
    setDesktop({ width: 1440 })
    show({ date: '2083-08-15' })
    expect(screen.getByRole('heading', { level: 1, name: '13 – 19 Mangsir 2083' })).toBeInTheDocument()
    act(() => setPhone({ width: 390 }))
    expect(screen.getByRole('radio', { name: 'Week' })).toHaveAttribute('aria-checked', 'true')
  })
})

describe('Day and Year on a phone', () => {
  beforeEach(() => setPhone({ width: 360 }))

  it('offers Term | Day | Week | Month, and Year from the month title', async () => {
    const page = mount({ view: 'month', date: '2083-08-15' })
    const views = screen.getByRole('radiogroup', { name: 'View' })
    expect(within(views).getAllByRole('radio').map((b) => b.textContent)).toEqual(['Term', 'Day', 'Week', 'Month'])
    fireEvent.click(screen.getByRole('button', { name: 'Mangsir 2083, show the year' }))
    expect(lastSearch().search.view).toBe('year')
    fireEvent.click(within(views).getByRole('radio', { name: 'Day' }))
    expect(lastSearch().search.view).toBe('day')
    page.to({ view: 'day', date: '2083-08-15' })
    expect(await screen.findByRole('region', { name: 'Tuesday 15 Mangsir 2083' })).toBeInTheDocument()
    page.to({ view: 'year', date: '2083-08-15' })
    expect(await screen.findByRole('region', { name: 'Poush 2083' })).toBeInTheDocument()
  })

  it('titles Poush 2084 with its span and 29 days, and trails the grid into "1 Magh" (N10)', async () => {
    show({ view: 'month', date: '2084-09-14' })
    expect(screen.getByText(/^Dec 16, 2027 – Jan 13, 2028 · 29 days/)).toBeInTheDocument()
    const grid = screen.getAllByRole('grid').at(-1)!
    const cells = within(grid).getAllByRole('gridcell')
    // 29 Poush 2084 is a Thursday: the last row ends on 1 and 2 Magh.
    expect(cells.at(-2)).toHaveTextContent('1Magh')
  })
})

describe('a Gregorian school counts in its own months, with no Bikram Sambat date', () => {
  beforeEach(() => {
    state.calendar = 'gregorian'
    setDesktop({ width: 1440 })
  })
  afterEach(() => {
    state.calendar = 'bikram_sambat'
  })

  // Bikram Sambat month names and years, none of which may reach the page.
  const BS = /Baishakh|Jestha|Ashadh|Shrawan|Bhadra|Ashwin|Kartik|Mangsir|Poush|Magh\b|Falgun|Chaitra|208\d/

  it.each([
    ['month', 'December 2026'],
    ['week', 'November 29 – December 5, 2026'],
    ['day', 'December 1, 2026'],
    ['year', '2026'],
  ])('%s is headed "%s"', async (view, title) => {
    show({ view: view as CalendarSearch['view'] })
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText('Loading…')).toBeNull())
    expect(document.body.textContent).not.toMatch(BS)
    expect(document.body.innerHTML).not.toMatch(/aria-label="[^"]*(Mangsir|Poush|208\d)/)
  })

  it('reads the Gregorian month, and ‹ › step it while the address keeps its own form', async () => {
    show({ view: 'month' })
    await waitFor(() => expect(apiGet.mock.calls.some(([, p]) => p?.from === '2026-12-01' && p?.to === '2026-12-31')).toBe(true))
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    // 1 January 2027 is 17 Poush 2083.
    expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ search: expect.objectContaining({ date: '2083-09-17' }) }))
  })

  it('lists the schedule under Gregorian months on a phone', async () => {
    setPhone({ width: 360 })
    show()
    const december = await screen.findByRole('region', { name: 'December 2026' })
    await waitFor(() => expect(within(december).getByRole('button', { name: /Parent–teacher meeting/ })).toBeInTheDocument())
    expect(within(december.querySelector('[data-day="2026-12-01"]') as HTMLElement).getByText('1')).toHaveAttribute('aria-current', 'date')
    expect(document.body.textContent).not.toMatch(BS)
  })
})
