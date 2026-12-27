/**
 * S5-07: a year still being set up is opened from the planner header with
 * PUT …/academic-years/:yid/status { status: 'active' } (MSW logs it), then
 * made current with PUT …/set-current, after which the shared current-year
 * entry is read again. Open waits for the typed confirmation and for the
 * year's first day; a refusal of the transition can be overridden with a
 * reason; an open year that isn't current can be made current.
 */
import type { ReactNode } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { currentAcademicYearKey } from '@edforge/api-client/school-reads'
import { toast } from 'sonner'
import { resetViewport, setDesktop, setPhone } from '../../../../../../../test-utils/phone'
import { NEXT_YEAR_ID, SCHOOL, TODAY, YEAR_ID, YEARS } from './fixtures'
import { servePlanner } from './planner-server'
import { canOverride, confirmMatches, openYearBody } from '../status'

const perms = vi.hoisted(() => ({ calendar: true }))
const nav = vi.hoisted(() => ({ search: {} as Record<string, unknown> }))

vi.mock('@edforge/abac', () => {
  const allowed = (action: string, resource: string) => (resource === 'calendar' ? perms.calendar : true)
  return { useAcadFlag: () => false, usePermission: allowed, usePermissionCheck: () => (ctx: { action: string; resource: string }) => allowed(ctx.action, ctx.resource) }
})
vi.mock('@tanstack/react-router', () => ({
  useSearch: () => nav.search,
  useNavigate: () => vi.fn(),
  Link: ({ to, children, ...rest }: { to: string; children: ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('@/lib/shell-context', () => ({ useActiveSchool: () => ({ activeSchoolId: 'school-hill' }), useTenant: () => ({ archetype: 'PABSON', country: 'NP' }) }))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (s: (x: unknown) => unknown) => s({ user: { globalRole: 'Principal' } }) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))

import SchoolYearPlannerPage from '../index'

const STATUS = `/schools/${SCHOOL}/academic-years/${NEXT_YEAR_ID}/status`
const SET_CURRENT = `/schools/${SCHOOL}/academic-years/${NEXT_YEAR_ID}/set-current`
/** 1 Baishakh 2084. */
const FIRST_DAY = '2027-04-14'

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  qc.setQueryData(currentAcademicYearKey(SCHOOL), { yearId: YEAR_ID })
  render(
    <QueryClientProvider client={qc}>
      <SchoolYearPlannerPage />
    </QueryClientProvider>,
  )
  return qc
}

async function openDialog() {
  fireEvent.click(await screen.findByRole('button', { name: 'Open 2084…' }))
  return screen.findByRole('dialog', { name: 'Open 2084?' })
}

function confirm(dialog: HTMLElement, text = 'OPEN 2084') {
  fireEvent.change(within(dialog).getByLabelText(/^Type OPEN 2084 to confirm/), { target: { value: text } })
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${FIRST_DAY}T06:00:00Z`))
  broadcastSchoolChange(SCHOOL, 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' })
  perms.calendar = true
  nav.search = { year: NEXT_YEAR_ID }
  setDesktop({ width: 1280, height: 800 })
})

afterEach(async () => {
  cleanup()
  vi.useRealTimers()
  resetViewport()
  resetSchoolContext()
  await initI18n().changeLanguage('en')
})

describe('status bodies', () => {
  it('opens with status active, and with an override only when a reason is given', () => {
    expect(openYearBody()).toEqual({ status: 'active' })
    expect(openYearBody('   ')).toEqual({ status: 'active' })
    expect(openYearBody('  Board approved the early start. ')).toEqual({ status: 'active', override: true, overrideReason: 'Board approved the early start.' })
  })

  it('takes the phrase in any case and spacing', () => {
    expect(confirmMatches(' open   2084 ', 'OPEN 2084')).toBe(true)
    expect(confirmMatches('OPEN 2083', 'OPEN 2084')).toBe(false)
  })

  it('offers an override for a refused transition, never for a refused role', () => {
    expect(canOverride({ response: { status: 409, data: {} } })).toBe(true)
    expect(canOverride({ response: { status: 403, data: {} } })).toBe(false)
    expect(canOverride({ response: { status: 500, data: {} } })).toBe(false)
  })
})

describe('opening the year', () => {
  it('sends PUT status active, then PUT set-current, and reads the current year again', async () => {
    const api = servePlanner()
    const qc = renderPage()
    const dialog = await openDialog()
    expect(within(dialog).getByText('2084 becomes the open year')).toBeInTheDocument()
    expect(within(dialog).getByText('2083 closes')).toBeInTheDocument()
    const go = within(dialog).getByRole('button', { name: 'Open 2084' })
    expect(go).toBeDisabled()
    confirm(dialog, 'OPEN 208')
    expect(go).toBeDisabled()
    confirm(dialog)
    expect(go).toBeEnabled()
    fireEvent.click(go)
    await waitFor(() => expect(api.writes).toHaveLength(2))
    expect(api.writes).toEqual([
      { method: 'PUT', path: STATUS, body: { status: 'active' } },
      { method: 'PUT', path: SET_CURRENT, body: undefined },
    ])
    await waitFor(() => expect(qc.getQueryState(currentAcademicYearKey(SCHOOL))?.isInvalidated).toBe(true))
    expect(toast.success).toHaveBeenCalledWith('2084 is open.')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(api.reads.filter((r) => r === 'academic-years')).toHaveLength(2))
  })

  it("is turned off until the year's first day", async () => {
    vi.setSystemTime(new Date(`${TODAY}T06:00:00Z`))
    servePlanner()
    renderPage()
    expect(await screen.findByRole('button', { name: 'Open 2084…' })).toBeDisabled()
    expect(screen.getByText(/^Opens from /)).toBeInTheDocument()
  })

  it('shows a refusal and opens anyway with a reason', async () => {
    const api = servePlanner()
    api.answer('PUT', STATUS, { status: 409, body: { message: '2083 still has open terms.' } })
    api.answer('PUT', STATUS, { status: 200, body: {} })
    renderPage()
    const dialog = await openDialog()
    confirm(dialog)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Open 2084' }))
    expect(await within(dialog).findByText('2083 still has open terms.')).toBeInTheDocument()
    const anyway = within(dialog).getByRole('button', { name: 'Open anyway' })
    fireEvent.click(anyway)
    expect(await within(dialog).findByText('Say why in at least 10 characters.')).toBeInTheDocument()
    expect(api.writes).toHaveLength(1)
    fireEvent.change(within(dialog).getByLabelText(/^Why open it now\?/), { target: { value: 'Board approved the early start.' } })
    fireEvent.click(anyway)
    await waitFor(() => expect(api.writes).toHaveLength(3))
    expect(api.writes[1]).toEqual({ method: 'PUT', path: STATUS, body: { status: 'active', override: true, overrideReason: 'Board approved the early start.' } })
    expect(api.writes[2]).toEqual({ method: 'PUT', path: SET_CURRENT, body: undefined })
  })

  it('says so when the year opened but set-current failed, and tries set-current again', async () => {
    const api = servePlanner()
    api.answer('PUT', SET_CURRENT, { status: 500, body: { message: 'Down.' } })
    api.answer('PUT', SET_CURRENT, { status: 200, body: {} })
    renderPage()
    const dialog = await openDialog()
    confirm(dialog)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Open 2084' }))
    expect(await within(dialog).findByText("2084 is open, but it couldn't be made the current year.")).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Make it the current year' }))
    await waitFor(() => expect(api.writes.filter((w) => w.path === SET_CURRENT)).toHaveLength(2))
    expect(api.writes.filter((w) => w.path === STATUS)).toHaveLength(1)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('is not offered to a reader', async () => {
    perms.calendar = false
    servePlanner()
    renderPage()
    await screen.findByRole('region', { name: 'Terms' })
    expect(screen.queryByRole('button', { name: 'Open 2084…' })).not.toBeInTheDocument()
  })

  it('opens from the phone status row', async () => {
    setPhone()
    const api = servePlanner()
    renderPage()
    const list = await screen.findByLabelText('Year status')
    fireEvent.click(within(list).getByRole('button', { name: /Open 2084/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Open 2084?' })
    confirm(dialog)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Open 2084' }))
    await waitFor(() => expect(api.writes.map((w) => w.path)).toEqual([STATUS, SET_CURRENT]))
  })
})

describe('making an open year current', () => {
  it('sends PUT set-current for an open year that is not current', async () => {
    const api = servePlanner({ years: [{ ...YEARS[0], isCurrent: false }] })
    nav.search = {}
    const qc = renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Make it the current year' }))
    await waitFor(() => expect(api.writes).toEqual([{ method: 'PUT', path: `/schools/${SCHOOL}/academic-years/${YEAR_ID}/set-current`, body: undefined }]))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('2083 is the current year.'))
    expect(qc.getQueryState(currentAcademicYearKey(SCHOOL))?.isInvalidated).toBe(true)
    expect(screen.queryByRole('button', { name: 'Open 2083…' })).not.toBeInTheDocument()
  })
})
