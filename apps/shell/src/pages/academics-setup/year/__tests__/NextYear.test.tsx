/**
 * S5-08: the next year is started from the planner with the server's
 * rollover (MSW logs every request): a dry run previews 2084 (dates, terms
 * carried over, the school week, bell schedules), Start sends the same call
 * without dryRun, then Nepal's public holidays for 2084 go to the new year
 * one POST each and the planner shows 2084. The BS year edge: 2027-04-13 is
 * the last day of 2083 and 2027-04-14 is 1 Baishakh 2084.
 */
import type { ReactNode } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { bsToGregorian } from '@aibrains/shared-types'
import { toast } from 'sonner'
import { resetViewport, setDesktop, setPhone } from '../../../../../../../test-utils/phone'
import { NEXT_YEAR_ID, SCHOOL, TODAY, YEAR_ID, YEARS } from './fixtures'
import { servePlanner } from './planner-server'
import { bsYearDates, bsYearOn, holidaysWithin, laterPlanningYear, nextYearAfter, rolloverBody, weekDays } from '../nextYear'
import type { PlanYear } from '../plan'

const perms = vi.hoisted(() => ({ calendar: true }))
const nav = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))

vi.mock('@edforge/abac', () => {
  const allowed = (action: string, resource: string) => (resource === 'calendar' ? perms.calendar : true)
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
vi.mock('@/lib/shell-context', () => ({ useActiveSchool: () => ({ activeSchoolId: 'school-hill' }), useTenant: () => ({ archetype: 'PABSON', country: 'NPL' }) }))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (s: (x: unknown) => unknown) => s({ user: { globalRole: 'Principal' } }) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))

import SchoolYearPlannerPage from '../index'

const ROLLOVER = `/schools/${SCHOOL}/academic-years/${YEAR_ID}/rollover`
const NEW_ID = 'year-2084-new'
const bs = (m: number, d: number) => bsToGregorian(2084, m, d)
const Y2084 = bsYearDates(2084)
const ONLY_2083 = [YEARS[0]]

const SOURCE = { seedId: 'pabson-np-2084', version: '2084.1', status: 'provisional' as const }
const SEED = {
  archetype: 'PABSON',
  region: 'NP',
  academicYearLabel: '2084/85',
  bsYear: 2084,
  source: SOURCE,
  generatedFrom: 'test',
  notes: '',
  totals: { blocks: 1, singleDay: 2, blockDays: 10 },
  singleDay: [
    { date: bs(1, 1), name: 'New Year', category: 'national', source: 'gov', eventType: 'holiday' },
    { date: bs(1, 11), name: 'Loktantra Diwas', category: 'national', source: 'gov', eventType: 'holiday' },
  ],
  blocks: [{ startDate: bs(6, 20), endDate: bs(6, 29), name: 'Dashain break', category: 'religious', source: 'gov', eventType: 'break' }],
}

function plan(dryRun: boolean, alreadyExists = false) {
  const created = !dryRun || alreadyExists
  return {
    dryRun,
    alreadyExists,
    calendarSystem: 'bikram_sambat',
    sourceYearId: YEAR_ID,
    targetYear: {
      action: alreadyExists ? 'already_exists' : 'create',
      ...(created ? { yearId: NEW_ID } : {}),
      name: '2084',
      shortName: '2084',
      startDate: Y2084.start,
      endDate: Y2084.end,
      status: 'planning',
      isCurrent: false,
      calendarType: 'quarter',
      rolledOverFromYearId: YEAR_ID,
      clamped: false,
      monthEndPreserved: true,
    },
    terms: [
      { action: 'create', sourceTermId: 'gp-1', name: 'Term 1', termType: 'quarter', sequence: 1, sourceStartDate: '', sourceEndDate: '', startDate: bs(1, 1), endDate: bs(4, 31), clamped: false, monthEndPreserved: true },
      { action: 'create', sourceTermId: 'gp-2', name: 'Term 2', termType: 'quarter', sequence: 2, sourceStartDate: '', sourceEndDate: '', startDate: bs(5, 1), endDate: bs(7, 30), clamped: false, monthEndPreserved: true },
    ],
    schoolWeek: { schoolDays: ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday'], action: 'carry_forward' },
    bellSchedules: [{ action: 'carry_forward', sourceScheduleId: 'bell-1', name: 'Regular day' }],
    summary: { yearCreated: !dryRun, termsCreated: 2, termsExisting: 0, bellSchedulesCreated: 0, bellSchedulesCarriedForward: 1 },
  }
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <SchoolYearPlannerPage />
    </QueryClientProvider>,
  )
  return qc
}

async function openStart() {
  const row = await screen.findByRole('region', { name: "2084 isn't set up yet" })
  fireEvent.click(within(row).getByRole('button', { name: 'Start 2084' }))
  return screen.findByRole('dialog', { name: 'Start 2084' })
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${TODAY}T06:00:00Z`))
  broadcastSchoolChange(SCHOOL, 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' })
  perms.calendar = true
  nav.search = {}
  setDesktop({ width: 1280, height: 800 })
})

afterEach(async () => {
  cleanup()
  vi.useRealTimers()
  resetViewport()
  resetSchoolContext()
  await initI18n().changeLanguage('en')
})

describe('the BS year edge', () => {
  it('puts 2027-04-13 in 2083 and 2027-04-14 in 2084', () => {
    expect(bsYearOn('2027-04-13')).toBe(2083)
    expect(bsYearOn('2027-04-14')).toBe(2084)
    expect(bsYearOn('2027-04-14T00:00:00.000Z')).toBe(2084)
  })

  it('runs 2084 from 1 Baishakh to the last of Chaitra', () => {
    expect(bsYearDates(2084)).toEqual({ start: '2027-04-14', end: '2028-04-12' })
    expect(bsYearDates(2085).start).toBe('2028-04-13')
  })

  it('offers the year after the latest one only', () => {
    const years = YEARS as PlanYear[]
    expect(nextYearAfter(years, years[0], 'bikram_sambat')).toBeNull()
    expect(nextYearAfter(years, years[1], 'bikram_sambat')).toEqual({ source: years[1], bsYear: 2085 })
    expect(nextYearAfter([years[0]], years[0], 'bikram_sambat')).toEqual({ source: years[0], bsYear: 2084 })
    expect(nextYearAfter([years[0]], years[0], 'gregorian')).toEqual({ source: years[0], bsYear: null })
  })
})

describe('the rollover body', () => {
  it('previews with dryRun and creates with the same body without it', () => {
    expect(rolloverBody({ bsYear: 2084 }, true)).toEqual({ dryRun: true, name: '2084', shortName: '2084', calendarSystem: 'bikram_sambat', copyBellSchedules: true })
    expect(rolloverBody({ bsYear: 2084 }, false)).toEqual({ name: '2084', shortName: '2084', calendarSystem: 'bikram_sambat', copyBellSchedules: true })
  })

  it('leaves a Gregorian year for the server to name', () => {
    expect(rolloverBody({ bsYear: null }, false)).toEqual({ calendarSystem: 'gregorian', copyBellSchedules: true })
  })

  it("reads the preview's week and keeps holidays inside the new year", () => {
    expect(weekDays(['friday', 'sunday', 'monday'])).toEqual([0, 1, 5])
    const inside = { name: 'New Year', date: '2027-04-14', descriptor: 'national_observance' as const, eventType: 'holiday' as const }
    const before = { name: 'Old', date: '2027-04-13', descriptor: 'national_observance' as const, eventType: 'holiday' as const }
    expect(holidaysWithin([before, inside], Y2084.start, Y2084.end)).toEqual([inside])
  })
})

describe('starting 2084', () => {
  it('previews with a dry run, creates 2084, adds its public holidays and shows it', async () => {
    const api = servePlanner({ years: ONLY_2083, seed: SEED })
    api.answer('POST', ROLLOVER, (body) => ({ status: 200, body: plan(!!(body as { dryRun?: boolean }).dryRun) }))
    renderPage()
    const dialog = await openStart()
    expect(within(dialog).getByRole('button', { name: 'Start 2084' })).toBeDisabled()
    expect(await within(dialog).findByText('2 terms carried over')).toBeInTheDocument()
    expect(within(dialog).getByText('Term 1')).toBeInTheDocument()
    expect(within(dialog).getByText('Sun to Fri, Saturday off')).toBeInTheDocument()
    expect(api.writes).toEqual([{ method: 'POST', path: ROLLOVER, body: { dryRun: true, name: '2084', shortName: '2084', calendarSystem: 'bikram_sambat', copyBellSchedules: true } }])
    expect(api.reads).toContain('holiday-seeds?archetype=PABSON&region=NPL&year=2084')
    const holidays = await within(dialog).findByRole('checkbox', { name: "Add Nepal's 3 public holidays" })
    expect(holidays).toBeChecked()
    expect(within(dialog).getByText('Provisional dates')).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Start 2084' }))
    await waitFor(() => expect(api.writes).toHaveLength(5))
    // The new year's holidays are calendar blocks in that year (#976 QA P1-4).
    const block = { schoolId: SCHOOL, academicYearId: NEW_ID, source: SOURCE }
    expect(api.writes.slice(1)).toEqual([
      { method: 'POST', path: ROLLOVER, body: { name: '2084', shortName: '2084', calendarSystem: 'bikram_sambat', copyBellSchedules: true } },
      { method: 'POST', path: '/calendar-blocks', body: { ...block, blockName: 'New Year', blockDescriptor: 'national_observance', startDate: bs(1, 1), endDate: bs(1, 1), childEventType: 'holiday' } },
      {
        method: 'POST',
        path: '/calendar-blocks',
        body: { ...block, blockName: 'Loktantra Diwas', blockDescriptor: 'national_observance', startDate: bs(1, 11), endDate: bs(1, 11), childEventType: 'holiday' },
      },
      {
        method: 'POST',
        path: '/calendar-blocks',
        body: { ...block, blockName: 'Dashain break', blockDescriptor: 'religious_festival', startDate: bs(6, 20), endDate: bs(6, 29), childEventType: 'break' },
      },
    ])
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('2084 is set up.'))
    const call = nav.navigate.mock.calls.at(-1)?.[0] as { search: (prev: object) => object }
    expect(call.search({})).toEqual({ year: NEW_ID, select: undefined })
    await waitFor(() => expect(api.reads.filter((r) => r === 'academic-years')).toHaveLength(2))
  })

  it('creates 2084 without holidays when they are unticked', async () => {
    const api = servePlanner({ years: ONLY_2083, seed: SEED })
    api.answer('POST', ROLLOVER, (body) => ({ status: 200, body: plan(!!(body as { dryRun?: boolean }).dryRun) }))
    renderPage()
    const dialog = await openStart()
    fireEvent.click(await within(dialog).findByRole('checkbox', { name: "Add Nepal's 3 public holidays" }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Start 2084' }))
    await waitFor(() => expect(api.writes).toHaveLength(2))
    expect(api.writes[1].body).toEqual({ name: '2084', shortName: '2084', calendarSystem: 'bikram_sambat', copyBellSchedules: true })
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('2084 is set up.'))
    expect(api.writes.some((w) => w.path.startsWith('/calendar-blocks'))).toBe(false)
  })

  it('says when 2084 already exists and shows it instead', async () => {
    const api = servePlanner({ years: ONLY_2083, seed: SEED })
    api.answer('POST', ROLLOVER, { status: 200, body: plan(true, true) })
    renderPage()
    const dialog = await openStart()
    expect(await within(dialog).findByText('2084 already exists.')).toBeInTheDocument()
    expect(within(dialog).queryByRole('checkbox')).not.toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Show 2084' }))
    const call = nav.navigate.mock.calls.at(-1)?.[0] as { search: (prev: object) => object }
    expect(call.search({})).toEqual({ year: NEW_ID, select: undefined })
    expect(api.writes).toHaveLength(1)
  })

  it('shows a refused create in the dialog', async () => {
    const api = servePlanner({ years: ONLY_2083 })
    api.answer('POST', ROLLOVER, (body) => ((body as { dryRun?: boolean }).dryRun ? { status: 200, body: plan(true) } : { status: 409, body: { message: '2084 is being created.' } }))
    renderPage()
    const dialog = await openStart()
    await within(dialog).findByText('2 terms carried over')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Start 2084' }))
    expect(await within(dialog).findByText('2084 is being created.')).toBeInTheDocument()
    expect(api.writes).toHaveLength(2)
  })

  it('is offered on the latest year only, and not to a reader', async () => {
    servePlanner()
    const { unmount } = render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <SchoolYearPlannerPage />
      </QueryClientProvider>,
    )
    await screen.findByRole('region', { name: 'Terms' })
    expect(screen.queryByRole('region', { name: /isn't set up yet/ })).not.toBeInTheDocument()
    unmount()
    perms.calendar = false
    servePlanner({ years: ONLY_2083 })
    renderPage()
    await screen.findByRole('region', { name: 'Terms' })
    expect(screen.queryByRole('region', { name: /isn't set up yet/ })).not.toBeInTheDocument()
  })

  it('starts from the phone status row', async () => {
    setPhone()
    const api = servePlanner({ years: ONLY_2083 })
    api.answer('POST', ROLLOVER, (body) => ({ status: 200, body: plan(!!(body as { dryRun?: boolean }).dryRun) }))
    renderPage()
    const list = await screen.findByLabelText('Year status')
    fireEvent.click(within(list).getByRole('button', { name: /Start 2084/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Start 2084' })
    await within(dialog).findByText('2 terms carried over')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Start 2084' }))
    await waitFor(() => expect(api.writes.map((w) => (w.body as { dryRun?: boolean }).dryRun ?? false)).toEqual([true, false]))
  })
})

/**
 * Where "Start next year" shows (#976 QA item 10). It shows for people who
 * can change the calendar (`calendar:edit`), on a year that isn't closed,
 * when no later year exists. With a later year already in planning there is
 * no Start: the planner says that year is being set up and opens it.
 */
describe('where Start next year shows (#976 QA item 10)', () => {
  const startRow = () => screen.queryByRole('region', { name: /isn't set up yet/ })
  const planningRow = () => screen.queryByRole('region', { name: '2084 is being set up' })

  it('finds the first later year still in planning', () => {
    const years = YEARS as PlanYear[]
    expect(laterPlanningYear(years, years[0])?.id).toBe(NEXT_YEAR_ID)
    expect(laterPlanningYear(years, years[1])).toBeNull()
    expect(laterPlanningYear([years[0], { ...years[1], status: 'active' }], years[0])).toBeNull()
    expect(laterPlanningYear([years[0]], years[0])).toBeNull()
  })

  it('shows Start on the latest open year for calendar:edit, and no planning row', async () => {
    servePlanner({ years: ONLY_2083 })
    renderPage()
    expect(await screen.findByRole('region', { name: "2084 isn't set up yet" })).toBeInTheDocument()
    expect(planningRow()).not.toBeInTheDocument()
  })

  it('with 2084 already in planning, hides Start and opens 2084 instead', async () => {
    servePlanner()
    renderPage()
    const row = await screen.findByRole('region', { name: '2084 is being set up' })
    expect(startRow()).not.toBeInTheDocument()
    fireEvent.click(within(row).getByRole('button', { name: 'Show 2084' }))
    const call = nav.navigate.mock.calls.at(-1)?.[0] as { search: (prev: object) => object }
    expect(call.search({})).toEqual({ year: NEXT_YEAR_ID, select: undefined })
  })

  it('shows the planning row to a reader too, who never gets Start', async () => {
    perms.calendar = false
    servePlanner()
    renderPage()
    expect(await screen.findByRole('region', { name: '2084 is being set up' })).toBeInTheDocument()
    expect(startRow()).not.toBeInTheDocument()
  })

  it('shows neither when the later year is already open', async () => {
    servePlanner({ years: [YEARS[0], { ...YEARS[1], status: 'active' }] })
    renderPage()
    await screen.findByRole('region', { name: 'Terms' })
    expect(startRow()).not.toBeInTheDocument()
    expect(planningRow()).not.toBeInTheDocument()
  })

  it('shows neither on a closed year', async () => {
    servePlanner({ years: [{ ...YEARS[0], status: 'completed', isCurrent: false }] })
    renderPage()
    await screen.findByRole('region', { name: 'Terms' })
    expect(startRow()).not.toBeInTheDocument()
    expect(planningRow()).not.toBeInTheDocument()
  })

  it('opens 2084 from the phone status row', async () => {
    setPhone()
    servePlanner()
    renderPage()
    const list = await screen.findByLabelText('Year status')
    expect(within(list).queryByRole('button', { name: /Start 2084/ })).not.toBeInTheDocument()
    fireEvent.click(within(list).getByRole('button', { name: /Show 2084/ }))
    const call = nav.navigate.mock.calls.at(-1)?.[0] as { search: (prev: object) => object }
    expect(call.search({})).toEqual({ year: NEXT_YEAR_ID, select: undefined })
  })
})
