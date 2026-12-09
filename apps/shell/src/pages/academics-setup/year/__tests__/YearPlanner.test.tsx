/**
 * The school year planner (/academics/setup/year, SY-01/02a/05/08), mocked at
 * the service boundary with a BS 2083 year: the figures and every month equal
 * the ADR-04 ledger, the timeline runs Baishakh to Chaitra across two AD years,
 * phones show months by term at 390 and 360, Nepali labels, the school week
 * and its lock, and only `scheduling:edit` opens it. Opened from the phone
 * account sheet, its back reads "Account" (#760).
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { startAccountTrip } from '@edforge/config/account-sheet'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { bsMonthName, localDigits } from '@edforge/date-utils'
import { resetViewport, setDesktop, setPhone } from '../../../../../../../test-utils/phone'
import { calendarDates2083, ledger2083, PERIODS, PERIODS_WITH_SHORT, SCHOOL, TODAY, YEAR_ID, YEARS } from './fixtures'

const perms = vi.hoisted(() => ({ edit: true, calendar: false }))
const nav = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))
const auth = vi.hoisted(() => ({ admin: false }))

vi.mock('@edforge/abac', () => ({
  usePermission: (action: string, resource: string) =>
    resource === 'scheduling' && action === 'edit' ? perms.edit : resource === 'calendar' ? perms.calendar : true,
}))
vi.mock('@tanstack/react-router', () => ({
  useSearch: () => nav.search,
  useNavigate: () => nav.navigate,
}))
vi.mock('@/lib/shell-context', () => ({ useActiveSchool: () => ({ activeSchoolId: 'school-hill' }), useTenant: () => ({ archetype: 'PABSON', country: 'NP' }) }))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (s: (x: unknown) => unknown) => s({ user: { globalRole: auth.admin ? 'TenantAdmin' : 'StandardUser' } }) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const api = vi.hoisted(() => ({ apiGet: vi.fn() }))
vi.mock('@/lib/api', () => api)
const svc = vi.hoisted(() => ({
  getAcademicYears: vi.fn(),
  getGradingPeriods: vi.fn(),
  getSchoolConfiguration: vi.fn(),
  updateSchoolConfiguration: vi.fn(),
}))
vi.mock('@/services/tenant.service', () => ({ tenantService: svc }))
const cal = vi.hoisted(() => ({ getCalendarDates: vi.fn(), listCalendarBlocks: vi.fn() }))
vi.mock('@/services/calendar.service', () => cal)

import SchoolYearPlannerPage from '../index'

const LEDGER = ledger2083()

function serve({ ledgerFails = false, years = YEARS, periods = PERIODS }: { ledgerFails?: boolean; years?: typeof YEARS; periods?: readonly object[] } = {}) {
  svc.getAcademicYears.mockResolvedValue(years)
  svc.getGradingPeriods.mockResolvedValue(periods)
  svc.getSchoolConfiguration.mockResolvedValue({ schoolDays: [0, 1, 2, 3, 4, 5] })
  cal.listCalendarBlocks.mockResolvedValue([])
  svc.updateSchoolConfiguration.mockResolvedValue({})
  cal.getCalendarDates.mockResolvedValue(calendarDates2083())
  api.apiGet.mockImplementation((url: string, params: Record<string, string>) => {
    if (url !== '/academics/attendance/school-calendar') return Promise.reject(new Error(`unexpected GET ${url}`))
    if (ledgerFails) return Promise.reject(new Error('down'))
    expect(params).toMatchObject({ schoolId: SCHOOL, academicYearId: YEAR_ID, from: LEDGER.startDate, to: LEDGER.endDate })
    return Promise.resolve(LEDGER)
  })
}

function renderPage(children: ReactNode = <SchoolYearPlannerPage />) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(<QueryClientProvider client={qc}>{children}</QueryClientProvider>)
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${TODAY}T06:00:00Z`))
  broadcastSchoolChange(SCHOOL, 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' })
  perms.edit = true
  perms.calendar = false
  auth.admin = false
  nav.search = {}
  setDesktop({ width: 1440, height: 900 })
})

afterEach(async () => {
  vi.useRealTimers()
  resetViewport()
  sessionStorage.clear()
  delete (globalThis as Record<string, unknown>).__edforgeAccountSheet
  resetSchoolContext()
  await initI18n().changeLanguage('en')
})

const expected = (() => {
  const done = LEDGER.days.filter((d) => d.isInstructionalDay && d.date <= TODAY).length
  return { total: LEDGER.instructionalDays, done, left: LEDGER.instructionalDays - done }
})()

describe('permission', () => {
  it('refuses people who cannot change the schedule, and reads nothing', () => {
    perms.edit = false
    renderPage()
    expect(screen.getByText(/can't change this school's year/)).toBeInTheDocument()
    expect(svc.getAcademicYears).not.toHaveBeenCalled()
    expect(api.apiGet).not.toHaveBeenCalled()
  })
})

describe('desktop planner (N4)', () => {
  it('a year that does not load says so and offers Try again on the desktop too (S13-09)', async () => {
    serve()
    svc.getAcademicYears.mockRejectedValueOnce(new Error('down'))
    renderPage()
    const retry = await screen.findByRole('button', { name: 'Try again' })
    serve()
    fireEvent.click(retry)
    await waitFor(() => expect(svc.getAcademicYears.mock.calls.length).toBeGreaterThan(1))
  })

  it('shows the year, its status and figures equal to the ledger', async () => {
    serve()
    renderPage()
    expect(await screen.findByRole('heading', { level: 1, name: 'School year 2083' })).toBeInTheDocument()
    expect(screen.getByText('Open')).toBeInTheDocument()
    const list = screen.getByLabelText('The year in numbers')
    await waitFor(() => expect(within(list).getByText(String(expected.total))).toBeInTheDocument())
    expect(within(list).getByText(String(expected.left))).toBeInTheDocument()
    expect(within(list).getByText(String(expected.done))).toBeInTheDocument()
    expect(within(list).getByText('4')).toBeInTheDocument()
    expect(within(list).getByText(/3 of 4 with an exam week/)).toBeInTheDocument()
    expect(svc.getAcademicYears).toHaveBeenCalledTimes(1)
    expect(api.apiGet).toHaveBeenCalledTimes(1)
  })

  it('lays out Baishakh to Chaitra with each month’s school days from the ledger (Ashadh is 32 days)', async () => {
    serve()
    renderPage()
    const timeline = await screen.findByRole('region', { name: 'The year by month' })
    const headers = Array.from({ length: 12 }, (_, i) => bsMonthName(i + 1, 'en', 'short'))
    headers.forEach((h) => expect(within(timeline).getByText(h)).toBeInTheDocument())
    // The AD months under them run Apr 2026 … Mar 2027.
    expect(within(timeline).getAllByText('Dec')).toHaveLength(1)
    expect(within(timeline).getAllByText('Jan')).toHaveLength(1)
    for (let i = 0; i < 12; i += 1) {
      const month = bsMonthName(i + 1, 'en')
      expect(await within(timeline).findByRole('button', { name: `${month}: ${LEDGER.months[i].instructionalDays} school days` })).toBeInTheDocument()
    }
    expect(within(timeline).getByText('Dashain')).toBeInTheDocument()
    expect(within(timeline).getByText('Summer vacation')).toBeInTheDocument()
    // The whole name shows, wrapped in its month's column, never cut to "Sum…" (HQ QA).
    expect(within(timeline).getByText('Summer vacation')).not.toHaveClass('truncate')
    expect(within(timeline).getByText('25–31')).toBeInTheDocument()
    expect(within(timeline).getByText('Today')).toBeInTheDocument()
  })

  it('selects a term into the URL and reads its numbers', async () => {
    serve()
    const { rerender } = renderPage()
    const timeline = await screen.findByRole('region', { name: 'The year by month' })
    const term = await within(timeline).findByRole('button', { name: /^Term 3/ })
    fireEvent.click(term)
    expect(nav.navigate).toHaveBeenCalled()
    const call = nav.navigate.mock.calls[0][0] as { search: (p: object) => object }
    expect(call.search({})).toEqual({ select: 'term:gp-3' })
    nav.search = { select: 'term:gp-3' }
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <SchoolYearPlannerPage />
      </QueryClientProvider>,
    )
    const selected = await screen.findByRole('region', { name: 'Selected' })
    expect(within(selected).getByRole('heading', { name: 'Term 3' })).toBeInTheDocument()
  })

  it('opens the exact term whose band is clicked, a short term between two others included (#976 QA P1-5)', async () => {
    serve({ periods: PERIODS_WITH_SHORT })
    const { rerender } = renderPage()
    const timeline = await screen.findByRole('region', { name: 'The year by month' })
    const bands = {
      'gp-1': await within(timeline).findByRole('button', { name: /^Term 1/ }),
      'gp-short': within(timeline).getByRole('button', { name: /^Bridge term/ }),
      'gp-2': within(timeline).getByRole('button', { name: /^Term 2/ }),
      'gp-3': within(timeline).getByRole('button', { name: /^Term 3/ }),
    }
    // Bands sharing the Bhadra column never sit on one grid row, so none covers another.
    const rows = (['gp-1', 'gp-short', 'gp-2'] as const).map((id) => bands[id].style.gridRow)
    expect(new Set(rows).size).toBe(3)
    for (const [id, band] of Object.entries(bands)) {
      nav.navigate.mockClear()
      fireEvent.click(band)
      const call = nav.navigate.mock.calls[0][0] as { search: (p: object) => object }
      expect(call.search({})).toEqual({ select: `term:${id}` })
    }
    nav.search = { select: 'term:gp-short' }
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <SchoolYearPlannerPage />
      </QueryClientProvider>,
    )
    const selected = await screen.findByRole('region', { name: 'Selected' })
    expect(within(selected).getByRole('heading', { name: 'Bridge term' })).toBeInTheDocument()
  })

  it('opens the short term’s own editor from its band for people who can change the calendar (#976 QA P1-5)', async () => {
    perms.calendar = true
    serve({ periods: PERIODS_WITH_SHORT })
    nav.search = { select: 'term:gp-short' }
    renderPage()
    expect(await screen.findByRole('dialog', { name: /Bridge term/ })).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: /Term 2/ })).not.toBeInTheDocument()
  })

  it('shows the school week locked while the year is open, with no Change', async () => {
    serve()
    auth.admin = true
    renderPage()
    const week = await screen.findByRole('region', { name: 'School week' })
    await waitFor(() => expect(within(week).getByText('Sun to Fri, Saturday off · Locked while 2083 is open')).toBeInTheDocument())
    expect(within(week).queryByRole('button', { name: 'Change' })).not.toBeInTheDocument()
  })

  it('lets an organization admin change the week when no year is open, through the configuration write', async () => {
    serve({ years: [{ ...YEARS[0], status: 'planning' }] })
    auth.admin = true
    renderPage()
    const week = await screen.findByRole('region', { name: 'School week' })
    fireEvent.click(await within(week).findByRole('button', { name: 'Change' }))
    const sheet = await screen.findByRole('dialog', { name: 'School week' })
    fireEvent.click(within(sheet).getByRole('checkbox', { name: 'Friday' }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(svc.updateSchoolConfiguration).toHaveBeenCalledWith(SCHOOL, { schoolDays: [0, 1, 2, 3, 4] }))
  })

  it('says when the ledger is down and still shows the terms', async () => {
    serve({ ledgerFails: true })
    renderPage()
    expect(await screen.findByText(/School days can't be read right now/)).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'The year by month' })).getByRole('button', { name: /^Term 1/ })).toBeInTheDocument()
  })

  it('has no old planner button now that it is deleted (S5-10)', async () => {
    serve()
    renderPage()
    expect(await screen.findByRole('heading', { level: 1, name: 'School year 2083' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /old planner/i })).not.toBeInTheDocument()
  })
})

describe('phone planner (G5)', () => {
  for (const width of [390, 360]) {
    it(`groups the months by term with Today on Mangsir at ${width}`, async () => {
      setPhone({ width })
      serve()
      renderPage()
      expect(await screen.findByRole('heading', { level: 1, name: 'School year 2083' })).toBeInTheDocument()
      const mangsir = LEDGER.months[7].instructionalDays
      await waitFor(() => expect(screen.getByText(`${mangsir} school days · Bibah Panchami 10`)).toBeInTheDocument())
      const now = screen.getByRole('heading', { name: 'Term 3 · Now' })
      const group = now.closest('section') as HTMLElement
      expect(within(group).getByText('Mangsir')).toBeInTheDocument()
      expect(within(group).getByText('Today · 15')).toBeInTheDocument()
      expect(within(group).getByText(`${mangsir} school days · Bibah Panchami 10`)).toBeInTheDocument()
      expect(within(group).getByText('Exam week')).toBeInTheDocument()
      expect(within(group).getByText('Term 3 · 24 to 29 Magh')).toBeInTheDocument()
      // Kartik is in a done term: folded into one row with Terms 1 and 2.
      expect(screen.getByText('Term 1 and Term 2')).toBeInTheDocument()
      expect(screen.queryByText('Kartik')).not.toBeInTheDocument()
      expect(document.querySelector('[class*="min-w-190"]')).toBeNull()
    })
  }

  it('opens the actions sheet with the year switcher and no old planner row (S5-10)', async () => {
    setPhone()
    serve()
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'More actions' }))
    const sheet = await screen.findByRole('dialog', { name: 'School year' })
    expect(within(sheet).getByText('2084')).toBeInTheDocument()
    expect(within(sheet).queryByText(/old planner/i)).not.toBeInTheDocument()
    expect(within(sheet).queryByText('Terms, holidays and the year itself are still changed there.')).not.toBeInTheDocument()
  })

  it('goes back to Academics, or to Account when opened from the account sheet', async () => {
    setPhone()
    serve()
    window.history.replaceState({ __TSR_index: 0 }, '', '/academics/setup/year')
    const { unmount } = renderPage()
    expect(await screen.findByRole('link', { name: 'Academics' })).toHaveAttribute('href', '/academics')
    unmount()

    window.history.replaceState({ __TSR_index: 2 }, '', '/finance/payments')
    startAccountTrip({ from: '/finance/payments', to: '/academics/setup/year', replace: true })
    window.history.replaceState({ __TSR_index: 2 }, '', '/academics/setup/year')
    renderPage()
    expect(await screen.findByRole('link', { name: 'Account' })).toHaveAttribute('href', '/finance/payments')
  })

  it('reads in Nepali with Nepali digits', async () => {
    await initI18n().changeLanguage('ne')
    setPhone()
    serve()
    renderPage()
    expect(await screen.findByRole('heading', { level: 1, name: `शैक्षिक वर्ष ${localDigits('2083', 'ne')}` })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Term 3 · अहिले' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText(`आज · ${localDigits('15', 'ne')}`)).toBeInTheDocument())
    expect(screen.getByText(bsMonthName(8, 'ne'))).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'सत्र' })).toBeInTheDocument()
    expect(screen.getAllByText(/विद्यालय दिन/).length).toBeGreaterThan(0)
  })
})
