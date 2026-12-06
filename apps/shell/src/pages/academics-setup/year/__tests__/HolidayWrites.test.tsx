/**
 * S5-02: holidays and breaks are written from the planner with POST and
 * DELETE only (MSW logs every request). An edit is DELETE then POST in one
 * action; when the POST fails the original is POSTed back. Nepal's public
 * holidays come from `GET /holiday-seeds?archetype=PABSON&year=<BS year>`,
 * show the list's provisional status, skip dates the year already has and
 * keep the seed's `source` on each POST.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { useReducer } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { bsToGregorian } from '@aibrains/shared-types'
import { resetViewport, setDesktop, setPhone } from '../../../../../../../test-utils/phone'
import { holidays2083, SCHOOL, TODAY, YEAR_ID } from './fixtures'
import { servePlanner } from './planner-server'

const perms = vi.hoisted(() => ({ calendar: true }))
const nav = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn(), rerender: null as null | (() => void) }))

vi.mock('@edforge/abac', () => ({
  usePermission: (action: string, resource: string) => (resource === 'calendar' ? perms.calendar : true),
}))
vi.mock('@tanstack/react-router', () => ({
  useSearch: () => nav.search,
  useNavigate: () => nav.navigate,
}))
vi.mock('@/lib/shell-context', () => ({ useActiveSchool: () => ({ activeSchoolId: 'school-hill' }), useTenant: () => ({ archetype: 'PABSON', country: 'NP' }) }))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (s: (x: unknown) => unknown) => s({ user: { globalRole: 'StandardUser' } }) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))

import SchoolYearPlannerPage from '../index'

const PATH = `/schools/${SCHOOL}/academic-years/${YEAR_ID}/holidays`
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
  totals: { blocks: 1, singleDay: 3, blockDays: 18 },
  singleDay: [
    { date: bs(1, 1), name: 'New Year', category: 'national', source: 'gov', eventType: 'holiday' },
    { date: bs(1, 11), name: 'Loktantra Diwas', category: 'national', source: 'gov', eventType: 'holiday' },
    { date: bs(1, 18), name: 'Buddha Jayanti', category: 'religious', source: 'gov', eventType: 'holiday' },
  ],
  blocks: [{ startDate: bs(6, 15), endDate: bs(7, 2), name: 'Dashain break', category: 'religious', source: 'gov', eventType: 'break' }],
}

function Harness() {
  const [, force] = useReducer((x: number) => x + 1, 0)
  nav.rerender = force
  return <SchoolYearPlannerPage />
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  nav.navigate.mockImplementation((opts: { search?: (prev: object) => object }) => {
    if (typeof opts.search === 'function') nav.search = opts.search(nav.search) as Record<string, unknown>
    nav.rerender?.()
  })
  return render(
    <QueryClientProvider client={qc}>
      <Harness />
    </QueryClientProvider>,
  )
}

const holidaysList = () => screen.findByRole('region', { name: 'Holidays and breaks' })

async function openHoliday(name: string) {
  fireEvent.click(await within(await holidaysList()).findByRole('button', { name: new RegExp(`^${name}`) }))
  return screen.findByRole('dialog', { name: `Edit ${name}` })
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${TODAY}T06:00:00Z`))
  broadcastSchoolChange(SCHOOL, 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' })
  perms.calendar = true
  nav.search = {}
  setDesktop({ width: 1280, height: 800 })
})

afterEach(async () => {
  vi.useRealTimers()
  resetViewport()
  resetSchoolContext()
  await initI18n().changeLanguage('en')
})

describe('create and delete (POST, DELETE)', () => {
  it('adds a staff day with one POST that closes it to students only', async () => {
    const api = servePlanner({ holidays: holidays2083() })
    renderPage()
    fireEvent.click(await within(await holidaysList()).findByRole('button', { name: 'Add' }))
    const panel = await screen.findByRole('dialog', { name: 'Add a holiday or break' })
    fireEvent.change(within(panel).getByLabelText(/^Name/), { target: { value: "Teachers' day" } })
    fireEvent.click(within(panel).getByRole('radio', { name: 'Staff day' }))
    fireEvent.change(within(panel).getByLabelText('From'), { target: { value: bs(5, 10) } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(api.writes).toHaveLength(1))
    expect(api.writes[0]).toEqual({
      method: 'POST',
      path: PATH,
      body: { name: "Teachers' day", date: bs(5, 10), holidayType: 'professional_development', affectsStudents: true, affectsStaff: false },
    })
    await waitFor(() => expect(api.reads.filter((r) => r === 'holidays')).toHaveLength(2))
  })

  it('deletes a holiday with one DELETE, after a confirm', async () => {
    const api = servePlanner({ holidays: holidays2083() })
    renderPage()
    const panel = await openHoliday('Tihar')
    fireEvent.click(within(panel).getByRole('button', { name: 'Delete' }))
    fireEvent.click(within(panel).getByRole('button', { name: 'Delete holiday' }))
    await waitFor(() => expect(api.writes).toEqual([{ method: 'DELETE', path: `${PATH}/hol-tihar`, body: undefined }]))
  })
})

describe('edit = delete then create', () => {
  it('moves Dashain’s last day with DELETE then POST, in that order', async () => {
    const api = servePlanner({ holidays: holidays2083() })
    renderPage()
    const panel = await openHoliday('Dashain')
    fireEvent.change(within(panel).getByLabelText('To'), { target: { value: bs(7, 8) } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(api.writes).toHaveLength(2))
    expect(api.writes).toEqual([
      { method: 'DELETE', path: `${PATH}/hol-dashain`, body: undefined },
      { method: 'POST', path: PATH, body: { name: 'Dashain', date: bs(7, 1), endDate: bs(7, 8), holidayType: 'federal', affectsStudents: true, affectsStaff: true } },
    ])
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('puts the original back when the create fails, and says so', async () => {
    const api = servePlanner({ holidays: holidays2083() })
    api.answer('POST', PATH, { status: 500, body: { message: 'down' } })
    api.answer('POST', PATH, { status: 201, body: { holidayId: 'hol-dashain-2' } })
    renderPage()
    const panel = await openHoliday('Dashain')
    fireEvent.change(within(panel).getByLabelText(/^Name/), { target: { value: 'Dashain break' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }))
    expect(await within(panel).findByText('Dashain was put back as it was.')).toBeInTheDocument()
    expect(api.writes.map((w) => `${w.method} ${w.path}`)).toEqual([`DELETE ${PATH}/hol-dashain`, `POST ${PATH}`, `POST ${PATH}`])
    expect((api.writes[1].body as { name: string }).name).toBe('Dashain break')
    expect(api.writes[2].body).toEqual({ name: 'Dashain', date: bs(7, 1), endDate: bs(7, 10), holidayType: 'federal', affectsStudents: true, affectsStaff: true })
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('saves nothing when nothing changed', async () => {
    const api = servePlanner({ holidays: holidays2083() })
    renderPage()
    const panel = await openHoliday('Tihar')
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(api.writes).toHaveLength(0)
  })
})

describe('Nepal’s public holidays (holiday-seeds)', () => {
  it('reads the PABSON list for BS 2083, shows it is provisional, and adds what the year lacks', async () => {
    broadcastSchoolChange(SCHOOL, 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' })
    const api = servePlanner({ holidays: holidays2083(), seed: SEED })
    renderPage()
    fireEvent.click(await within(await holidaysList()).findByRole('button', { name: "Add Nepal's public holidays" }))
    const panel = await screen.findByRole('dialog', { name: "Nepal's public holidays for 2083" })
    expect(await within(panel).findByText('Provisional dates')).toBeInTheDocument()
    expect(api.reads).toContain('holiday-seeds?archetype=PABSON&year=2083')
    // Buddha Jayanti is already in the year.
    expect(within(panel).queryByText('Buddha Jayanti')).not.toBeInTheDocument()
    expect(within(panel).getByText('Dashain break')).toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: 'Add 3 holidays' }))
    await waitFor(() => expect(api.writes).toHaveLength(3))
    expect(api.writes).toEqual([
      { method: 'POST', path: PATH, body: { name: 'New Year', date: bs(1, 1), holidayType: 'federal', source: SOURCE } },
      { method: 'POST', path: PATH, body: { name: 'Loktantra Diwas', date: bs(1, 11), holidayType: 'federal', source: SOURCE } },
      { method: 'POST', path: PATH, body: { name: 'Dashain break', date: bs(6, 15), endDate: bs(7, 2), holidayType: 'break', source: SOURCE } },
    ])
  })

  it('does not read the seed list until it is opened', async () => {
    broadcastSchoolChange(SCHOOL, 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' })
    const api = servePlanner({ holidays: holidays2083(), seed: SEED })
    renderPage()
    await within(await holidaysList()).findByRole('button', { name: /^Dashain/ })
    expect(api.reads.some((r) => r.startsWith('holiday-seeds'))).toBe(false)
  })
})

describe('who can write', () => {
  it('without calendar:edit the holidays are listed with no Add and no editor', async () => {
    perms.calendar = false
    servePlanner({ holidays: holidays2083() })
    renderPage()
    const list = await holidaysList()
    expect(await within(list).findByText('Dashain')).toBeInTheDocument()
    expect(within(list).queryByRole('button', { name: 'Add' })).not.toBeInTheDocument()
    expect(within(list).queryByRole('button', { name: /^Dashain/ })).not.toBeInTheDocument()
  })

  it('opens a holiday as a sheet from the phone’s list', async () => {
    setPhone()
    servePlanner({ holidays: holidays2083() })
    renderPage()
    const heading = await screen.findByRole('heading', { name: 'Holidays and breaks' })
    const group = heading.closest('section') as HTMLElement
    fireEvent.click(await within(group).findByRole('button', { name: /^Summer vacation/ }))
    expect(await screen.findByRole('dialog', { name: 'Edit Summer vacation' })).toBeInTheDocument()
  })
})
