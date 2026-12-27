/**
 * The school year page (/academics/setup/year, SET-B2 on the S5 engine), mocked
 * at the service boundary with a BS 2083 year: the twelve mini months carry
 * the calendar marks and each month's school days from the ADR-04 ledger, the
 * terms show Done and Now, the ⋯ menu follows the person's permissions, Edit
 * year is one PUT, phones show the year list at 390 and 360 and the year at a
 * glance, Nepali labels, the school week and its lock, and only
 * `scheduling:edit` opens it. Opened from the phone account sheet, its back
 * reads "Account" (#760).
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { startAccountTrip } from '@edforge/config/account-sheet'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { getPhoneChrome } from '@edforge/config/phone-chrome'
import { bsMonthName, bsToGregorian, localDigits } from '@edforge/date-utils'
import { resetViewport, setDesktop, setPhone } from '../../../../../../../test-utils/phone'
import { calendarDates2083, ledger2083, PERIODS, PERIODS_WITH_SHORT, SCHOOL, TODAY, YEAR_ID, YEARS } from './fixtures'

const perms = vi.hoisted(() => ({ edit: true, calendar: false, grades: true, enrollment: true }))
const nav = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))
const auth = vi.hoisted(() => ({ admin: false }))

vi.mock('@edforge/abac', () => {
  const allowed = (action: string, resource: string) =>
    resource === 'scheduling' && action === 'edit'
      ? perms.edit
      : resource === 'calendar' || resource === 'grades' || resource === 'enrollment'
        ? perms[resource]
        : true
  return { useAcadFlag: () => false, usePermission: allowed, usePermissionCheck: () => (ctx: { action: string; resource: string }) => allowed(ctx.action, ctx.resource) }
})
vi.mock('@tanstack/react-router', () => ({
  useSearch: () => nav.search,
  useNavigate: () => nav.navigate,
  Link: ({ to, children, ...rest }: { to: string; children: ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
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
  updateAcademicYear: vi.fn(),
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
  perms.grades = true
  perms.enrollment = true
  auth.admin = false
  nav.search = {}
  setDesktop({ width: 1440, height: 900 })
})

afterEach(async () => {
  cleanup()
  vi.useRealTimers()
  resetViewport()
  sessionStorage.clear()
  delete (globalThis as Record<string, unknown>).__edforgeAccountSheet
  resetSchoolContext()
  await initI18n().changeLanguage('en')
})

const bs = (m: number, d: number) => bsToGregorian(2083, m, d)
/** A day of a month's grid; the grids also show their neighbours' days, turned off. */
const day = (month: string, iso: string) => within(screen.getByRole('region', { name: `${month} 2083` })).getAllByRole('button').find((b) => b.getAttribute('data-day') === iso && !b.hasAttribute('disabled'))!

describe('permission', () => {
  it('refuses people who cannot change the schedule, and reads nothing', () => {
    perms.edit = false
    renderPage()
    expect(screen.getByText(/can't change this school's year/)).toBeInTheDocument()
    expect(svc.getAcademicYears).not.toHaveBeenCalled()
    expect(api.apiGet).not.toHaveBeenCalled()
  })
})

describe('desktop year page (DeskYear)', () => {
  it('a year that does not load says so and offers Try again on the desktop too (S13-09)', async () => {
    serve()
    svc.getAcademicYears.mockRejectedValueOnce(new Error('down'))
    renderPage()
    const retry = await screen.findByRole('button', { name: 'Try again' })
    serve()
    fireEvent.click(retry)
    await waitFor(() => expect(svc.getAcademicYears.mock.calls.length).toBeGreaterThan(1))
  })

  it('shows the year, its status, the step bar and the ledger’s school days, with one read each', async () => {
    serve()
    renderPage()
    const title = await screen.findByRole('heading', { level: 1, name: 'School year 2083' })
    expect(within(title.parentElement!).getByText('Open')).toBeInTheDocument()
    // A compact h1, not a hero title (#1264).
    expect(title).toHaveClass('text-xl')
    expect(title).not.toHaveClass('text-3xl')
    const steps = screen.getByRole('navigation', { name: 'Setup steps' })
    expect(within(steps).getByRole('link', { name: 'School year, Ready' })).toHaveAttribute('aria-current', 'step')
    await waitFor(() => expect(screen.getByText(new RegExp(`· ${LEDGER.instructionalDays} school days$`))).toBeInTheDocument())
    expect(svc.getAcademicYears).toHaveBeenCalledTimes(1)
    expect(api.apiGet).toHaveBeenCalledTimes(1)
    expect(cal.getCalendarDates).toHaveBeenCalledTimes(1)
    expect(cal.listCalendarBlocks).toHaveBeenCalledTimes(1)
  })

  it('lays out Baishakh to Chaitra as mini months with each month’s school days from the ledger (Ashadh is 32 days)', async () => {
    serve()
    renderPage()
    const months = await screen.findByRole('region', { name: 'The year by month' })
    for (let i = 0; i < 12; i += 1) {
      const tile = within(months).getByRole('region', { name: `${bsMonthName(i + 1, 'en')} 2083` })
      await waitFor(() => expect(within(tile.closest('li')!).getByText(new RegExp(`^${LEDGER.months[i].instructionalDays} school days`))).toBeInTheDocument())
    }
    expect(within(months).getByRole('region', { name: 'Ashadh 2083' }).querySelectorAll('button[data-day]:not([disabled])')).toHaveLength(32)
    expect(screen.getByRole('list', { name: 'Calendar key' })).toBeInTheDocument()
    // Mangsir holds today: its tile is ringed and its day is today.
    expect(within(months).getByRole('region', { name: 'Mangsir 2083' }).closest('li')).toHaveAttribute('aria-current', 'date')
    expect(day('Mangsir', TODAY)).toHaveAttribute('aria-current', 'date')
  })

  it('marks holidays, vacations, exam days and the weekly day off on the mini months', async () => {
    serve()
    renderPage()
    await screen.findByRole('region', { name: 'Kartik 2083' })
    await waitFor(() => expect(day('Kartik', bs(7, 2))).toHaveAccessibleName(/Holiday, school closed: Dashain$/))
    expect(day('Shrawan', bs(4, 3))).toHaveAccessibleName(/Vacation, school closed: Summer vacation$/)
    const exam = [25, 26, 27, 28, 29, 30, 31].map((d) => bs(3, d)).find((iso) => new Date(`${iso}T00:00:00Z`).getUTCDay() !== 6)!
    expect(day('Ashadh', exam)).toHaveAccessibleName(/Exam day$/)
    const saturday = [1, 2, 3, 4, 5, 6, 7].map((d) => bs(9, d)).find((iso) => new Date(`${iso}T00:00:00Z`).getUTCDay() === 6)!
    expect(day('Poush', saturday)).toHaveAccessibleName(/No school$/)
    expect(day('Poush', bs(9, 10)).querySelector('[data-bs-day]')!.className).not.toContain('--cal-holiday-bg')
  })

  it('lists the terms with Done, Now and Next', async () => {
    serve()
    renderPage()
    const terms = await screen.findByRole('region', { name: 'Terms' })
    const row = (name: string) => within(terms).getByText(name).closest('div,button') as HTMLElement
    await waitFor(() => expect(within(row('Term 3')).getByText('Now')).toBeInTheDocument())
    expect(within(row('Term 1')).getByText('Done')).toBeInTheDocument()
    expect(within(row('Term 4')).getByText('Next')).toBeInTheDocument()
    expect(within(row('Term 4')).getByText(/exam week not set/)).toBeInTheDocument()
  })

  it('shows the year so far: planning done, open now', async () => {
    serve()
    renderPage()
    const card = await screen.findByRole('region', { name: 'The year so far' })
    expect(within(card).getByText('Open').closest('li')).toHaveAttribute('aria-current', 'step')
    expect(within(card).getByText(', done')).toBeInTheDocument()
  })

  it('opens a term’s own editor from the terms card, a short term between two others included (#976 QA P1-5)', async () => {
    perms.calendar = true
    serve({ periods: PERIODS_WITH_SHORT })
    renderPage()
    const terms = await screen.findByRole('region', { name: 'Terms' })
    fireEvent.click(await within(terms).findByRole('button', { name: /^Bridge term/ }))
    const call = nav.navigate.mock.calls[0][0] as { search: (p: object) => object }
    expect(call.search({})).toEqual({ select: 'term:gp-short' })
  })

  it('opens the short term’s own editor from the URL for people who can change the calendar (#976 QA P1-5)', async () => {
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
    await waitFor(() => expect(within(week).getByText('Sun to Fri, Saturday off')).toBeInTheDocument())
    expect(within(week).getByRole('note')).toHaveTextContent('Locked for 2083. Change it in 2084.')
    expect(within(week).queryByRole('button', { name: 'Change' })).not.toBeInTheDocument()
  })

  it('lets an organization admin change the week when no year is open, through the configuration write', async () => {
    serve({ years: [{ ...YEARS[0], status: 'planning' }] })
    auth.admin = true
    renderPage()
    const week = await screen.findByRole('region', { name: 'School week' })
    expect(within(week).queryByRole('note')).not.toBeInTheDocument()
    fireEvent.click(await within(week).findByRole('button', { name: 'Change' }))
    const sheet = await screen.findByRole('dialog', { name: 'School week' })
    fireEvent.click(within(sheet).getByRole('checkbox', { name: 'Friday' }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(svc.updateSchoolConfiguration).toHaveBeenCalledWith(SCHOOL, { schoolDays: [0, 1, 2, 3, 4] }))
  })

  it('offers no week change while the saved week could not be read', async () => {
    serve({ years: [{ ...YEARS[0], status: 'planning' }] })
    svc.getSchoolConfiguration.mockRejectedValue(new Error('down'))
    auth.admin = true
    renderPage()
    const week = await screen.findByRole('region', { name: 'School week' })
    expect(within(week).queryByRole('button', { name: 'Change' })).not.toBeInTheDocument()
    expect(svc.updateSchoolConfiguration).not.toHaveBeenCalled()
  })

  it('says when the ledger is down and still shows the terms', async () => {
    serve({ ledgerFails: true })
    renderPage()
    expect(await screen.findByText(/School days can't be read right now/)).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Terms' })).getByText('Term 1')).toBeInTheDocument()
  })

  it('shows the first-run entry when the school has no year', async () => {
    serve({ years: [] })
    renderPage()
    expect(await screen.findByText('Start your first school year')).toBeInTheDocument()
    expect(api.apiGet).not.toHaveBeenCalled()
  })

  it('has no old planner button now that it is deleted (S5-10)', async () => {
    serve()
    renderPage()
    expect(await screen.findByRole('heading', { level: 1, name: 'School year 2083' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /old planner/i })).not.toBeInTheDocument()
  })
})

describe('the ⋯ menu, by role', () => {
  const menuItems = async () => {
    await screen.findByRole('heading', { level: 1, name: 'School year 2083' })
    const more = screen.queryByRole('button', { name: 'More for 2083' })
    if (!more) return []
    fireEvent.click(more)
    return screen.getAllByRole('menuitem').map((item) => item.textContent)
  }

  it('gives a person who can change the calendar and close the year Edit year and Close year…, as a keyboard menu', async () => {
    perms.calendar = true
    serve()
    renderPage()
    expect(await menuItems()).toEqual(['Edit year', 'Close year…'])
    const menu = screen.getByRole('menu')
    expect(screen.getByRole('button', { name: 'More for 2083' })).toHaveAttribute('aria-expanded', 'true')
    await waitFor(() => expect(within(menu).getByRole('menuitem', { name: 'Edit year' })).toHaveFocus())
    fireEvent.keyDown(menu, { key: 'ArrowDown' })
    expect(within(menu).getByRole('menuitem', { name: 'Close year…' })).toHaveFocus()
    fireEvent.keyDown(menu, { key: 'Escape' })
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('offers Start 2084 on the latest year', async () => {
    perms.calendar = true
    serve({ years: [YEARS[0]] })
    renderPage()
    expect(await menuItems()).toEqual(['Edit year', 'Start 2084', 'Close year…'])
  })

  it('gives a person who can only close the year Close year… alone', async () => {
    perms.calendar = false
    serve()
    renderPage()
    expect(await menuItems()).toEqual(['Close year…'])
  })

  it('has no menu for a person who can neither change the calendar nor close the year', async () => {
    perms.calendar = false
    perms.grades = false
    perms.enrollment = false
    serve()
    renderPage()
    expect(await menuItems()).toEqual([])
    expect(screen.queryByRole('button', { name: 'Add holiday' })).not.toBeInTheDocument()
  })

  it('Edit year renames the open year with one PUT, its dates locked', async () => {
    perms.calendar = true
    serve()
    svc.updateAcademicYear.mockResolvedValue({})
    renderPage()
    await menuItems()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit year' }))
    const panel = await screen.findByRole('dialog', { name: 'Edit 2083' })
    expect(within(panel).getByText("The year's dates lock once it opens.")).toBeInTheDocument()
    fireEvent.change(within(panel).getByLabelText(/^Name/), { target: { value: '2083 BS' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(svc.updateAcademicYear).toHaveBeenCalledWith(SCHOOL, YEAR_ID, { name: '2083 BS' }))
  })
})

describe('phone year (PhoneYear)', () => {
  for (const width of [390, 360]) {
    it(`lists the terms with Done and Now, the glance row and the locked week at ${width}`, async () => {
      setPhone({ width })
      auth.admin = true
      serve()
      renderPage()
      expect(await screen.findByRole('heading', { level: 1, name: 'School year 2083' })).toHaveClass('sr-only')
      await waitFor(() => expect(screen.getByText(new RegExp(`${LEDGER.instructionalDays} school days$`))).toBeInTheDocument())
      const terms = screen.getByRole('heading', { name: 'Terms' }).closest('section') as HTMLElement
      expect(within(terms).getAllByText('Done')).toHaveLength(2)
      expect(within(terms).getByText('Now')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'See the year as a calendar' })).toBeInTheDocument()
      const week = screen.getByRole('heading', { name: 'School week' }).closest('section') as HTMLElement
      expect(within(week).getByText('Locked')).toBeInTheDocument()
      expect(within(week).getByText(/Change it when you start 2084\.$/)).toBeInTheDocument()
      expect(document.querySelector('[class*="min-w-190"]')).toBeNull()
    })
  }

  it('puts Add holiday on the dock for people who can change the calendar', async () => {
    setPhone()
    perms.calendar = true
    serve()
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'School year 2083' })
    const chrome = getPhoneChrome()
    expect(chrome).toMatchObject({ chrome: 'pushed', primaryAction: { label: 'Add holiday' } })
    chrome!.primaryAction!.onPress()
    const call = nav.navigate.mock.calls[0][0] as { search: (p: object) => object }
    expect(call.search({})).toEqual({ select: 'holiday:new' })
  })

  it('opens the year at a glance: twelve mini months in two columns with the key', async () => {
    setPhone()
    serve()
    const { rerender } = renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'See the year as a calendar' }))
    const call = nav.navigate.mock.calls[0][0] as { search: (p: object) => object }
    expect(call.search({})).toEqual({ view: 'glance' })
    nav.search = { view: 'glance' }
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <SchoolYearPlannerPage />
      </QueryClientProvider>,
    )
    expect(await screen.findByRole('heading', { level: 1, name: '2083 at a glance' })).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Calendar key' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByRole('grid')).toHaveLength(12))
    expect(screen.getByRole('region', { name: 'Kartik 2083' }).closest('ul')!.className).toContain('grid-cols-2')
  })

  it('opens the actions sheet with the year switcher and no old planner row (S5-10)', async () => {
    setPhone()
    serve()
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'More actions' }))
    const sheet = await screen.findByRole('dialog', { name: 'School year' })
    expect(within(sheet).getByText('2084')).toBeInTheDocument()
    expect(within(sheet).queryByText(/old planner/i)).not.toBeInTheDocument()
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
    expect(screen.getByRole('heading', { name: 'सत्र' })).toBeInTheDocument()
    expect(await screen.findByText('अहिले')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText(new RegExp(`${localDigits(String(LEDGER.instructionalDays), 'ne')} विद्यालय दिन`))).toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'वर्षलाई पात्रोमा हेर्नुहोस्' })).toBeInTheDocument()
  })
})
