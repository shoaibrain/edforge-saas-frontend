/**
 * `/calendar` (#717 CA-01, CA-02, CA-05, CA-06): the URL state, Schedule and
 * its search, Month, the layers and their permissions, at 360 px and on desktop.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { can } from '@edforge/abac'
import type { SchoolRole, UserIdentity } from '@edforge/types'
import type * as Abac from '@edforge/abac'
import { resetViewport, setDesktop, setPhone } from '../../../../../../test-utils/phone'
import type { CalendarSearch } from '../../../lib/calendar/search'

const SCHOOL = 'school-sm'
const state = vi.hoisted(() => ({
  search: {} as Record<string, unknown>,
  user: null as unknown,
  schoolId: 'school-sm' as string | null,
}))
const navigate = vi.hoisted(() => vi.fn())
const apiGet = vi.hoisted(() => vi.fn())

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
    useCalendarFlag: () => true,
  }
})
vi.mock('@edforge/date-utils', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useSchoolToday: () => '2026-12-01',
}))
vi.mock('../../../lib/api', () => ({ apiGet }))

import CalendarPage from '../index'

function person(role: SchoolRole | null, globalRole: UserIdentity['globalRole'] = 'StandardUser'): UserIdentity {
  return { id: `u-${role ?? 'admin'}`, name: 'Asha Karki', email: 'a@example.edu', tenantId: 't', globalRole, assignments: role ? { [SCHOOL]: role } : {} } as UserIdentity
}

const addDay = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)

/** Mangsir 2083 is 2026-11-16 to 2026-12-15; Bibah Panchami is closed on 28 Mangsir (2026-12-13). */
function respond(url: string, params?: Record<string, string>) {
  if (url === '/academics/attendance/school-calendar') {
    const days = []
    for (let d = params!.from; d <= params!.to; d = addDay(d)) {
      const weekday = new Date(`${d}T00:00:00Z`).getUTCDay()
      const reason = d === '2026-12-13' ? 'holiday' : d === '2027-01-01' ? 'holiday' : weekday === 6 ? 'weekend' : undefined
      days.push({ date: d, weekday, calendarDate: d, isInstructionalDay: !reason, ...(reason && { reason }), source: 'calendar' })
    }
    return { days, schoolWeek: [0, 1, 2, 3, 4, 5], instructionalDays: days.filter((d) => d.isInstructionalDay).length }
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
  if (url.endsWith('/academic-years/current')) return { yearId: 'y1' }
  if (url.endsWith('/grading-periods')) {
    return {
      items: [{ termId: 't3', name: 'Term 3', startDate: '2026-11-01', endDate: '2027-01-31', examStartDate: '2026-11-17', examEndDate: '2026-11-21', gradesDueDate: '2026-12-02' }],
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
})

afterEach(() => resetViewport())

describe('on a phone at 360', () => {
  beforeEach(() => setPhone({ width: 360 }))

  it('opens in Schedule: days with something on, under BS month headers, today with its status', async () => {
    show()
    expect(screen.getByRole('button', { name: 'Schedule' })).toHaveAttribute('aria-pressed', 'true')
    const mangsir = await screen.findByRole('region', { name: 'Mangsir 2083' })
    await waitFor(() => expect(within(mangsir).getByRole('button', { name: /Parent–teacher meeting/ })).toBeInTheDocument())
    const today = mangsir.querySelector('[data-day="2026-12-01"]') as HTMLElement
    expect(within(today).getByText('School day · nothing else today')).toBeInTheDocument()
    expect(within(today).getByText('16')).toHaveAttribute('aria-current', 'date')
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
    fireEvent.click(screen.getByRole('button', { name: 'Month' }))
    expect(lastSearch().search.view).toBe('month')
    first.unmount()
    show({ view: 'month', date: '2083-08-28' })
    const grid = await screen.findAllByRole('grid')
    expect(grid[grid.length - 1]).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Sunday 28 Mangsir/ })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText('Bibah Panchami')).toBeInTheDocument())
    expect(document.querySelector('[class*="min-w-[4"]')).toBeNull()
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
    ])
    fireEvent.click(within(sheet).getByRole('switch', { name: 'Terms and exam weeks' }))
    expect(lastSearch()).toMatchObject({ search: { layers: 'events,closures,staff' }, replace: true })
    expect(JSON.parse(window.localStorage.getItem(`edforge.calendar.layers.u-Principal.${SCHOOL}`)!)).toEqual(['events', 'closures', 'staff'])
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

  it('shows Month (N1): the toolbar title and term, closed days named, and the layers in the sidebar', async () => {
    show()
    expect(screen.getByRole('heading', { level: 1, name: 'Mangsir 2083' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText(/Term 3 · \d+ school days/)).toBeInTheDocument())
    expect(screen.getByText('Bibah Panchami · closed')).toBeInTheDocument()
    const sidebar = screen.getByRole('complementary', { name: 'Calendar sidebar' })
    expect(within(sidebar).getAllByRole('checkbox').map((c) => c.textContent)).toEqual([
      'School events',
      'Closures and holidays',
      'Terms and exam weeks',
      'Staff days',
    ])
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(lastSearch().search).toMatchObject({ date: '2083-09-16' })
    expect(lastSearch().replace).toBe(false)
  })

  it('restores view, date, layers and the open event from the URL', async () => {
    show({ view: 'month', date: '2083-08-05', layers: 'events,staff', event: 'block:b3' })
    expect(screen.getByRole('heading', { level: 1, name: 'Mangsir 2083' })).toBeInTheDocument()
    const sheet = await screen.findByRole('dialog', { name: 'Staff training' })
    expect(within(sheet).getByText('24 Mangsir 2083')).toBeInTheDocument()
    expect(screen.queryByText('Bibah Panchami · closed')).toBeNull()
    expect(apiGet.mock.calls.some(([u]) => u === '/academics/attendance/school-calendar')).toBe(false)
  })

  it('opens a shared link on the named school when the viewer can see it, else on their own', async () => {
    state.user = person(null, 'TenantAdmin')
    const first = show({ school: 'school-gg' })
    await waitFor(() => expect(apiGet).toHaveBeenCalledWith('/calendar-blocks', expect.objectContaining({ schoolId: 'school-gg' }), expect.anything()))
    first.unmount()
    apiGet.mockClear()
    state.user = person('Principal')
    show({ school: 'school-gg' })
    await waitFor(() => expect(apiGet).toHaveBeenCalledWith('/calendar-blocks', expect.objectContaining({ schoolId: SCHOOL }), expect.anything()))
    expect(apiGet.mock.calls.some(([, p]) => p?.schoolId === 'school-gg')).toBe(false)
  })
})

describe('the permission matrix reaches the page', () => {
  it.each([
    ['Teacher', 4],
    ['Accountant', 3],
  ] as const)('%s gets %i layers', async (role, count) => {
    setDesktop({ width: 1440 })
    state.user = person(role)
    show()
    const sidebar = screen.getByRole('complementary', { name: 'Calendar sidebar' })
    expect(within(sidebar).getAllByRole('checkbox')).toHaveLength(count)
    expect(can(state.user as UserIdentity, { action: 'view', resource: 'calendar', schoolId: SCHOOL })).toBe(true)
  })
})
