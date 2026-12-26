/**
 * SET-B3: a school with no year starts one from the year page (MSW logs every
 * write). The form writes the year, then its terms, then the holidays left on
 * from the archetype's seed list, then the school week when an admin changed
 * it; a block the server refuses over hand-edited days lists those days, and
 * a step that fails says what was saved. Never `generate-calendar`.
 */
import type { ReactNode } from 'react'
import { act } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { toast } from 'sonner'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from '../../../../../../../test-utils/mocks/server'
import { initI18n } from '@edforge/i18n'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { getPhoneChrome } from '@edforge/config/phone-chrome'
import { bsToGregorian, getBsMonthDays } from '@aibrains/shared-types'
import { formatSchoolDate } from '@edforge/date-utils'
import { termRange } from '@edforge/ui'
import { resetViewport, setDesktop, setPhone } from '../../../../../../../test-utils/phone'
import { SCHOOL, TODAY, YEARS } from './fixtures'
import { servePlanner } from './planner-server'
import { bsYearDates } from '../nextYear'
import { chosenHolidays, countSchoolDays, defaultDates, firstYearProblems, presetTerms, seedChoices, termDates, type FirstYearDraft } from '../firstYearPlan'
import type { PlanYear } from '../plan'

const perms = vi.hoisted(() => ({ calendar: true }))
const nav = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))
const auth = vi.hoisted(() => ({ admin: false }))

vi.mock('@edforge/abac', () => {
  const allowed = (_action: string, resource: string) => (resource === 'calendar' ? perms.calendar : true)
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
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (s: (x: unknown) => unknown) => s({ user: { globalRole: auth.admin ? 'TenantAdmin' : 'Principal' } }) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))

import SchoolYearPlannerPage from '../index'

const NEW_ID = 'year-new'
const YEARS_PATH = `/schools/${SCHOOL}/academic-years`
const TERMS_PATH = `${YEARS_PATH}/${NEW_ID}/grading-periods`
const Y2083 = bsYearDates(2083)
const bs = (m: number, d: number) => bsToGregorian(2083, m, d)
const SOURCE = { seedId: 'pabson-np-2083', version: '2083.1', status: 'provisional' as const }
const SEED = {
  archetype: 'PABSON',
  region: 'NP',
  academicYearLabel: '2083/84',
  bsYear: 2083,
  source: SOURCE,
  generatedFrom: 'test',
  notes: '',
  totals: { blocks: 2, singleDay: 2, blockDays: 60 },
  singleDay: [
    { date: bs(1, 1), name: 'New Year', category: 'national', source: 'gov', eventType: 'holiday' },
    { date: bs(1, 18), name: 'Buddha Jayanti', category: 'religious', source: 'gov', eventType: 'holiday' },
  ],
  blocks: [
    { startDate: bs(6, 20), endDate: bs(6, 29), name: 'Dashain', category: 'religious', source: 'gov', eventType: 'break' },
    { startDate: bs(9, 1), endDate: bs(10, 20), name: 'Long winter', category: 'school_specific', source: 'gov', eventType: 'break' },
  ],
}

const TERMS = presetTerms('four', { four: ['First term', 'Second term', 'Third term', 'Final term'], three: [], two: [] }).map((t) => termRange(2083, t))
const termBody = (i: number, name: string) => ({ name, termType: 'quarter', sequence: i + 1, startDate: TERMS[i]!.fromAD, endDate: TERMS[i]!.toAD })
const block = (name: string, descriptor: string, from: string, to: string, eventType: string) => ({
  schoolId: SCHOOL,
  academicYearId: NEW_ID,
  blockName: name,
  blockDescriptor: descriptor,
  startDate: from,
  endDate: to,
  childEventType: eventType,
  source: SOURCE,
})
const NEW_YEAR = block('New Year', 'national_observance', bs(1, 1), bs(1, 1), 'holiday')
const DASHAIN = block('Dashain', 'religious_festival', bs(6, 20), bs(6, 29), 'break')

function serve(options: Parameters<typeof servePlanner>[0] = {}) {
  const api = servePlanner({ years: [], seed: SEED, ...options })
  api.answer('POST', YEARS_PATH, { status: 201, body: { yearId: NEW_ID, name: '2083', startDate: Y2083.start, endDate: Y2083.end, status: 'planning', isCurrent: true } })
  return api
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <SchoolYearPlannerPage />
    </QueryClientProvider>,
  )
}

const start = () => fireEvent.click(screen.getByRole('button', { name: 'Start school year' }))

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${TODAY}T06:00:00Z`))
  broadcastSchoolChange(SCHOOL, 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' })
  perms.calendar = true
  auth.admin = false
  nav.search = { view: 'start' }
  setDesktop({ width: 1280, height: 800 })
})

afterEach(async () => {
  cleanup()
  vi.useRealTimers()
  resetViewport()
  resetSchoolContext()
  await initI18n().changeLanguage('en')
})

describe('the draft', () => {
  it('starts on the BS year today falls in, or the one after the latest year', () => {
    expect(defaultDates([], TODAY, 'bikram_sambat')).toEqual({ name: '2083', ...Y2083 })
    expect(defaultDates(YEARS as PlanYear[], TODAY, 'bikram_sambat')).toEqual({ name: '2085', ...bsYearDates(2085) })
    expect(defaultDates([], TODAY, 'gregorian')).toEqual({ name: '2026', start: '2026-01-01', end: '2026-12-31' })
  })

  it('splits the year into terms that touch end to end, as the month ribbon draws them', () => {
    const terms = termDates(presetTerms('four', { four: ['A', 'B', 'C', 'D'], three: [], two: [] }), Y2083, 'bikram_sambat')
    expect(terms.map((t) => [t.start, t.end])).toEqual(TERMS.map((t) => [t.fromAD, t.toAD]))
  })

  it('refuses a short name, dates that overlap a year and terms that do not fit', () => {
    const draft: FirstYearDraft = { name: '83', start: Y2083.start, end: Y2083.end, preset: 'three', terms: [], useSeed: true, off: [], week: [0] }
    expect(firstYearProblems(draft, YEARS as PlanYear[], []).map((p) => p.problem)).toEqual(['name', 'overlap'])
    const short = { ...draft, name: '2083', end: bs(2, 10) }
    expect(firstYearProblems(short, [], termDates(presetTerms('three', { four: [], three: ['A', 'B', 'C'], two: [] }), short, 'bikram_sambat')).map((p) => p.problem)).toEqual(['termsShort'])
  })

  it('leaves out holidays turned off and breaks longer than 45 days, and counts school days without them', () => {
    const choices = seedChoices(SEED, Y2083.start, Y2083.end)
    expect(choices.find((c) => c.body.name === 'Long winter')?.tooLong).toBe(true)
    const chosen = chosenHolidays(choices, { useSeed: true, off: [choices.find((c) => c.body.name === 'Buddha Jayanti')!.key] })
    expect(chosen.map((c) => c.body.name)).toEqual(['New Year', 'Dashain'])
    expect(chosenHolidays(choices, { useSeed: false, off: [] })).toEqual([])
    // 1–7 Baisakh 2083 is Tue 14 Apr to Mon 20 Apr 2026: six weekdays Sun–Fri, less New Year.
    expect(countSchoolDays(bs(1, 1), bs(1, 7), [0, 1, 2, 3, 4, 5], chosen.map((c) => c.body))).toBe(5)
  })
})

describe('the first-run entry', () => {
  it('opens the form from the empty year page', async () => {
    nav.search = {}
    serve()
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Start your first school year' })).toBeInTheDocument()
    start()
    const call = nav.navigate.mock.calls[0]![0] as { to: string; search: (prev: object) => object }
    expect(call.to).toBe('/academics/setup/year')
    expect(call.search({})).toEqual({ view: 'start', select: undefined })
  })

  it('has no entry for people who cannot change the calendar', async () => {
    nav.search = {}
    perms.calendar = false
    serve()
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Start your first school year' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Start school year' })).not.toBeInTheDocument()
  })

  it('puts Start school year in the phone dock', async () => {
    nav.search = {}
    setPhone()
    serve()
    renderPage()
    await screen.findByRole('heading', { name: 'Start your first school year' })
    expect(getPhoneChrome()).toMatchObject({ chrome: 'pushed', primaryAction: { label: 'Start school year' } })
  })
})

describe('starting the year', () => {
  it('writes the year, then its terms, then the holidays left on, and shows the year', async () => {
    const api = serve()
    renderPage()
    expect(await screen.findByRole('heading', { level: 1, name: /Start a school year/ })).toBeInTheDocument()
    const rail = screen.getByRole('complementary', { name: 'Summary' })
    expect(within(rail).getByText('School year 2083')).toBeInTheDocument()
    expect(within(rail).getByText('Becomes current')).toBeInTheDocument()
    expect(within(rail).getByText('SchoolYear')).toBeInTheDocument()
    const chips = await screen.findByRole('group', { name: 'Holidays and breaks from the list' })
    expect(api.reads).toContain('holiday-seeds?archetype=PABSON&region=NPL&year=2083')
    expect(within(chips).getByRole('button', { name: /Long winter/ })).toBeDisabled()
    fireEvent.click(within(chips).getByRole('button', { name: 'Buddha Jayanti' }))
    expect(within(chips).getByRole('button', { name: 'Buddha Jayanti' })).toHaveAttribute('aria-pressed', 'false')
    expect(within(rail).getByText('2 holidays and breaks')).toBeInTheDocument()

    start()
    await waitFor(() => expect(nav.navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/academics/setup/year', search: { year: NEW_ID } })))
    expect(api.writes).toEqual([
      { method: 'POST', path: YEARS_PATH, body: { name: '2083', startDate: Y2083.start, endDate: Y2083.end, startDateBS: '2083/01/01', endDateBS: `2083/12/${getBsMonthDays(2083, 12)}` } },
      { method: 'POST', path: TERMS_PATH, body: termBody(0, 'First term') },
      { method: 'POST', path: TERMS_PATH, body: termBody(1, 'Second term') },
      { method: 'POST', path: TERMS_PATH, body: termBody(2, 'Third term') },
      { method: 'POST', path: TERMS_PATH, body: termBody(3, 'Final term') },
      { method: 'POST', path: '/calendar-blocks', body: NEW_YEAR },
      { method: 'POST', path: '/calendar-blocks', body: DASHAIN },
    ])
    expect(api.writes.some((w) => w.path.includes('generate-calendar'))).toBe(false)
  })

  it('says which write it is on while the year starts', async () => {
    serve()
    let release = () => {}
    let held = false
    const created = () => HttpResponse.json({ blockId: 'b' }, { status: 201 })
    server.use(http.post('*/calendar-blocks', () => {
      if (held) return created()
      held = true
      return new Promise<Response>((resolve) => (release = () => resolve(created())))
    }))
    renderPage()
    await screen.findByRole('group', { name: 'Holidays and breaks from the list' })
    start()
    expect(await screen.findByText(/^Adding holidays and breaks: 1 of \d+…$/)).toBeInTheDocument()
    release()
    // Let the start finish here, so its later writes don't land in the next test's server.
    await waitFor(() => expect(nav.navigate).toHaveBeenCalled())
  })

  it('writes two terms, or none with Later', async () => {
    const api = serve({ seed: null })
    renderPage()
    fireEvent.click(await screen.findByRole('radio', { name: /Later/ }))
    expect(screen.getByText('Add the terms later from the year page.')).toBeInTheDocument()
    start()
    await waitFor(() => expect(nav.navigate).toHaveBeenCalled())
    expect(api.writes.map((w) => w.path)).toEqual([YEARS_PATH])
  })

  it('says when there is no public-holiday list for the year', async () => {
    const api = serve({ seed: null, fallback: 'none' })
    renderPage()
    expect(await screen.findByText('No public-holiday list for this year')).toBeInTheDocument()
    expect(screen.getByText('No holidays yet')).toBeInTheDocument()
    start()
    await waitFor(() => expect(nav.navigate).toHaveBeenCalled())
    expect(api.writes.filter((w) => w.path === '/calendar-blocks')).toEqual([])
  })

  it('writes the school week last when an admin changed it', async () => {
    auth.admin = true
    const api = serve({ seed: null })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Saturday' }))
    start()
    await waitFor(() => expect(nav.navigate).toHaveBeenCalled())
    expect(api.writes.at(-1)).toEqual({ method: 'PATCH', path: `/schools/${SCHOOL}/configuration`, body: { schoolDays: [0, 1, 2, 3, 4, 5, 6] } })
    expect(api.writes.map((w) => w.method)).toEqual(['POST', 'POST', 'POST', 'POST', 'POST', 'PATCH'])
  })

  it('shows the week locked for people who are not admins', async () => {
    serve({ seed: null })
    renderPage()
    expect(await screen.findByText('Only organization admins change the school week.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Saturday' })).not.toBeInTheDocument()
  })

  it('stops on a problem before writing anything', async () => {
    const api = serve({ seed: null })
    renderPage()
    const name = await screen.findByLabelText('Name')
    fireEvent.change(name, { target: { value: '83' } })
    start()
    expect(await screen.findByText('1 thing to fix before the year can start')).toBeInTheDocument()
    expect(api.writes).toEqual([])
  })
})

describe('what did not save', () => {
  it('lists the hand-edited days a holiday clashed with, without offering to revert them', async () => {
    const api = serve()
    const days = [bs(1, 1)]
    api.answer('POST', '/calendar-blocks', { status: 409, body: { statusCode: 409, errorCode: 'BLOCK_CONFLICTS_OPERATOR_DATES', message: 'overlaps', details: { conflictingDates: days, operatorTouchedCount: 1 } } })
    api.answer('POST', '/calendar-blocks', { status: 201, body: { blockId: 'blk-2' } })
    renderPage()
    await screen.findByRole('group', { name: 'Holidays and breaks from the list' })
    start()
    expect(await screen.findByText("New Year wasn't added")).toBeInTheDocument()
    expect(screen.getByText(new RegExp(formatSchoolDate(days[0]!, 'medium', { calendar: 'bikram_sambat', language: 'en' })))).toBeInTheDocument()
    expect(screen.getByText(/2 of 3 holidays and breaks added\. Not added: New Year\./)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /revert/i })).not.toBeInTheDocument()
    expect(nav.navigate).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Show 2083' }))
    expect(nav.navigate).toHaveBeenCalledWith(expect.objectContaining({ search: { year: NEW_ID } }))
  })

  it('counts a list of one holiday in the singular', async () => {
    const api = serve({ seed: { ...SEED, singleDay: [SEED.singleDay[0]], blocks: [] } })
    api.answer('POST', '/calendar-blocks', { status: 400, body: { statusCode: 400, message: 'Not this day' } })
    renderPage()
    await screen.findByRole('group', { name: 'Holidays and breaks from the list' })
    start()
    expect(await screen.findByText(/0 of 1 holiday or break added\. Not added: New Year\./)).toBeInTheDocument()
  })

  it('says which steps saved when a term fails, and adds no holidays after it', async () => {
    const api = serve()
    api.answer('POST', TERMS_PATH, { status: 201, body: { termId: 'gp-1' } })
    api.answer('POST', TERMS_PATH, { status: 400, body: { statusCode: 400, message: 'Terms cannot overlap' } })
    renderPage()
    await screen.findByRole('group', { name: 'Holidays and breaks from the list' })
    start()
    expect(await screen.findByText('2083 is saved, but not everything else is')).toBeInTheDocument()
    expect(screen.getByText('1 of 4 terms saved.')).toBeInTheDocument()
    expect(screen.getByText("Holidays and breaks weren't added, because a term didn't save.")).toBeInTheDocument()
    expect(screen.getByText('Terms cannot overlap')).toBeInTheDocument()
    expect(api.writes.map((w) => w.path)).toEqual([YEARS_PATH, TERMS_PATH, TERMS_PATH])
  })
})

describe('trying again (#1723)', () => {
  it('runs the same setup again, keeps what already saved and finishes the rest', async () => {
    const api = serve()
    api.answer('POST', YEARS_PATH, { status: 201, body: { yearId: NEW_ID, name: '2083', startDate: Y2083.start, endDate: Y2083.end, status: 'planning', isCurrent: true, alreadyExisted: true } })
    api.answer('POST', TERMS_PATH, { status: 201, body: { termId: 'gp-1' } })
    api.answer('POST', TERMS_PATH, { status: 400, body: { statusCode: 400, message: 'Terms cannot overlap' } })
    api.answer('POST', TERMS_PATH, { status: 201, body: { termId: 'gp-1', alreadyExisted: true } })
    api.answer('POST', TERMS_PATH, { status: 201, body: { termId: 'gp-n' } })
    renderPage()
    await screen.findByRole('group', { name: 'Holidays and breaks from the list' })
    start()
    expect(await screen.findByText('1 of 4 terms saved.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(nav.navigate).toHaveBeenCalledWith(expect.objectContaining({ search: { year: NEW_ID } })))
    expect(toast.success).toHaveBeenCalledWith('School year 2083 is set up.', { description: '2 parts were already saved by an earlier try and were kept as they are.' })
    expect(api.writes.filter((w) => w.path === YEARS_PATH)).toHaveLength(2)
    expect(api.writes.filter((w) => w.path === TERMS_PATH)).toHaveLength(6)
  })
})

describe('on a phone', () => {
  it('starts the year from the dock with four terms and the public holidays', async () => {
    setPhone()
    const api = serve()
    renderPage()
    expect(await screen.findByRole('switch', { name: 'PABSON public holidays' })).toBeChecked()
    expect(screen.getByRole('switch', { name: 'Four terms' })).toBeChecked()
    const chrome = getPhoneChrome()
    expect(chrome).toMatchObject({ chrome: 'pushed', title: 'New school year', primaryAction: { label: 'Start school year' } })
    act(() => chrome!.primaryAction!.onPress())
    await waitFor(() => expect(nav.navigate).toHaveBeenCalled())
    expect(api.writes.map((w) => w.path)).toEqual([YEARS_PATH, TERMS_PATH, TERMS_PATH, TERMS_PATH, TERMS_PATH, '/calendar-blocks', '/calendar-blocks', '/calendar-blocks'])
  })
})
